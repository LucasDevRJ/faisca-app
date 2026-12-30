import { Readable } from 'node:stream';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../errors/app-error.js';
import type { ActionVideoProcessingStore } from '../../lib/action-video-processing.js';
import { prisma } from '../../lib/prisma.js';
import { actionVideoOutputKey } from '../actions/action-video-worker.js';

export type ExportStores = {
  action?: ActionVideoProcessingStore;
  activity?: ActionVideoProcessingStore;
  attachment?: ActionVideoProcessingStore;
};
export type ExportFile = { path: string; open: () => Promise<Readable> };

function unavailable() {
  return new AppError(503, 'EXPORT_FILE_UNAVAILABLE', 'Um arquivo da sua cópia ficou indisponível. Tente novamente.');
}

function asStream(image: Uint8Array | undefined | null) {
  if (!image?.byteLength) throw unavailable();
  return Readable.from([Buffer.from(image)]);
}

export async function collectFiles(tx: Prisma.TransactionClient, userId: string, stores: ExportStores) {
  const files: ExportFile[] = [];
  const metadata: Record<string, unknown>[] = [];
  const avatar = await tx.userAvatar.findUnique({ where: { userId }, select: { updatedAt: true } });
  if (avatar) {
    const path = 'anexos/avatar.webp';
    metadata.push({ type: 'AVATAR', updatedAt: avatar.updatedAt, path });
    files.push({ path, open: async () => asStream((await prisma.userAvatar.findFirst({ where: { userId, updatedAt: avatar.updatedAt }, select: { image: true } }))?.image) });
  }
  const activities = await tx.activityPhoto.findMany({ where: { activity: { userId } }, select: { id: true, activityId: true, createdAt: true, caption: true, sensitive: true, sensitiveReason: true }, orderBy: { id: 'asc' } });
  for (const photo of activities) {
    const path = `anexos/atividades/${photo.id}.webp`;
    metadata.push({ type: 'ACTIVITY_PHOTO', ...photo, path });
    files.push({ path, open: async () => asStream((await prisma.activityPhoto.findFirst({ where: { id: photo.id, activityId: photo.activityId, activity: { userId } }, select: { image: true } }))?.image) });
  }
  const actions = await tx.actionPhoto.findMany({ where: { action: { userId } }, select: { id: true, actionId: true, createdAt: true }, orderBy: { id: 'asc' } });
  for (const photo of actions) {
    const path = `anexos/acao/${photo.id}.webp`;
    metadata.push({ type: 'ACTION_PHOTO', ...photo, path });
    files.push({ path, open: async () => asStream((await prisma.actionPhoto.findFirst({ where: { id: photo.id, actionId: photo.actionId, action: { userId } }, select: { image: true } }))?.image) });
  }
  const ownedAttachment = { OR: [{ thoughtRecord: { userId } }, { tensionEpisode: { userId } }, { activity: { userId } }] };
  const attachments = await tx.recordAttachment.findMany({ where: ownedAttachment, orderBy: { id: 'asc' }, select: {
    id: true, thoughtRecordId: true, tensionEpisodeId: true, activityId: true, caption: true, sensitive: true, sensitiveReason: true, isGif: true, createdAt: true, posterAvailable: true,
  } });
  for (const attachment of attachments) {
    const folder = attachment.activityId ? 'atividades' : attachment.thoughtRecordId ? 'pensamentos' : 'tensao';
    const path = attachment.posterAvailable ? `anexos/${folder}/${attachment.id}.webp` : null;
    metadata.push({ type: attachment.isGif ? 'GIF_POSTER' : 'RECORD_IMAGE', ...attachment, path });
    if (path) files.push({ path, open: async () => asStream((await prisma.recordAttachment.findFirst({ where: { id: attachment.id, ...ownedAttachment }, select: { image: true } }))?.image) });
  }
  const ownedVideo = { OR: [{ activity: { userId } }, { action: { userId } }, { attachment: ownedAttachment }] };
  const videos = await tx.actionVideo.findMany({ where: ownedVideo, orderBy: { id: 'asc' }, select: {
    id: true, actionId: true, activityId: true, attachmentId: true, state: true, keepAudio: true, isGif: true, createdAt: true, outputVersion: true,
    attachment: { select: { activityId: true } },
  } });
  for (const { outputVersion, attachment, ...video } of videos) {
    const type = video.activityId || attachment?.activityId ? 'activity' : video.actionId ? 'action' : 'attachment';
    const path = video.state === 'READY' ? `anexos/videos/${video.id}.mp4` : null;
    metadata.push({ type: video.isGif ? 'GIF_CONVERTIDO' : 'VIDEO', ...video, path });
    // O formato final disponível no app é MP4, inclusive para GIF. Original temporário não é publicado.
    if (path) {
      const store = stores[type];
      if (!store || !outputVersion) throw unavailable();
      files.push({ path, open: async () => {
        const current = await prisma.actionVideo.findFirst({ where: { id: video.id, state: 'READY', outputVersion, ...ownedVideo }, select: { id: true } });
        if (!current) throw unavailable();
        const { body, contentLength } = await store.get(actionVideoOutputKey(video.id, outputVersion));
        // O armazenamento pode falhar enquanto a autorização está sendo conferida novamente.
        // A iteração assíncrona propaga esse erro; o listener evita erro sem tratador antes dela.
        body.on('error', () => {});
        // Uma resposta truncada do armazenamento não pode receber o índice final de um ZIP válido.
        const stream = Readable.from((async function* () {
          let received = 0;
          try {
            for await (const chunk of body) {
              if (!(chunk instanceof Uint8Array)) throw unavailable();
              received += chunk.byteLength;
              if (contentLength !== undefined && received > contentLength) throw unavailable();
              yield chunk;
            }
            if (!received || (contentLength !== undefined && received !== contentLength)) throw unavailable();
          } finally { body.destroy(); }
        })());
        stream.once('close', () => body.destroy());
        return stream;
      } });
    }
  }
  return { files, metadata };
}
