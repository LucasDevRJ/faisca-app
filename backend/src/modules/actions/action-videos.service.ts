import { Readable } from 'node:stream';
import { AppError } from '../../errors/app-error.js';
import { ACTION_VIDEO_MAX_BYTES } from '../../lib/action-video.js';
import type { ActionVideoProcessingStore } from '../../lib/action-video-processing.js';
import { prisma } from '../../lib/prisma.js';
import { assertActionMediaOpen, findOwnedAction } from './actions.service.js';
import { assertActivityMediaOpen, findOwnedActivity } from '../activities/activities.service.js';
import { actionVideoOutputKey, actionVideoSourceKey } from './action-video-worker.js';
import { accountPhotoLimit, countAccountPhotos, countActivityAttachments, MAX_PHOTOS, MAX_PHOTOS_PER_ACCOUNT } from '../../lib/photos.js';

const videoContentTypes = new Set(['video/mp4', 'video/quicktime']);

type VideoUpload = Parameters<ActionVideoProcessingStore['put']>[1];

function validateUploadStream(file: VideoUpload) {
  return Readable.from((async function* () {
    let received = 0;
    for await (const chunk of file.body) {
      if (!(chunk instanceof Uint8Array)) {
        throw new AppError(400, 'VIDEO_UPLOAD_INCOMPLETE', 'Não foi possível receber o arquivo de vídeo.');
      }
      received += chunk.byteLength;
      if (received > file.contentLength) {
        throw new AppError(413, 'VIDEO_TOO_LARGE', 'O tamanho do vídeo excede o informado.');
      }
      yield chunk;
    }
    if (received !== file.contentLength) {
      throw new AppError(400, 'VIDEO_UPLOAD_INCOMPLETE', 'O envio do vídeo ficou incompleto.');
    }
  })(), { objectMode: false });
}

export function createActionVideosService(storage: ActionVideoProcessingStore, target: 'action' | 'activity' = 'action') {
  const belongsTo = target === 'action' ? 'actionId' : 'activityId';
  const key = (id: string) => belongsTo === 'actionId' ? { actionId: id } : { activityId: id };
  const findOwned = target === 'action' ? findOwnedAction : findOwnedActivity;
  const assertOpen = async (userId: string, id: string, removing = false) => {
    if (target === 'action') {
      await assertActionMediaOpen(userId, await findOwnedAction(userId, id), 'video');
    } else {
      const activity = await findOwnedActivity(userId, id);
      if (!(removing && activity.status === 'NAO_REALIZADA')) {
        await assertActivityMediaOpen(userId, activity, 'video');
      }
    }
  };

  async function findVideo(client: typeof prisma | import('../../generated/prisma/client.js').Prisma.TransactionClient, recordId: string, videoOnly: boolean) {
    const video = await client.actionVideo.findUnique({ where: key(recordId) });
    if (target !== 'activity') return video;
    if (videoOnly) return video?.isGif ? null : video;
    if (video) return video;
    // Compatibilidade com clientes que ainda usam o espaço único de vídeo/GIF.
    return client.actionVideo.findFirst({
      where: { attachment: { activityId: recordId, posterAvailable: false, sensitive: false } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  async function status(userId: string, recordId: string, videoOnly = false) {
    await findOwned(userId, recordId);
    const video = await findVideo(prisma, recordId, videoOnly);
    return video ? { state: video.state, keepAudio: video.keepAudio } : null;
  }

  async function upload(userId: string, recordId: string, file: VideoUpload, keepAudio = true, videoOnly = false) {
    await assertOpen(userId, recordId);
    const isGif = target === 'activity' && !videoOnly && file.contentType === 'image/gif';
    if (!isGif && !videoContentTypes.has(file.contentType)) {
      throw new AppError(415, 'INVALID_VIDEO_TYPE', target === 'activity' ? 'Envie um arquivo MP4, MOV ou GIF.' : 'Envie um arquivo MP4 ou MOV.');
    }
    if (!Number.isSafeInteger(file.contentLength) || file.contentLength < 1 || file.contentLength > ACTION_VIDEO_MAX_BYTES) {
      throw new AppError(413, 'VIDEO_TOO_LARGE', 'Envie um vídeo de até 100 MB.');
    }

    const job = await prisma.$transaction(async (tx) => {
      // Serializa as reservas da conta. Um envio em andamento não ocupa várias vagas.
      const [owner] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "User" WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
      if (!owner) throw new AppError(404, 'ACTION_NOT_FOUND', 'Ação não encontrada.');
      await findOwned(userId, recordId, tx);
      const existing = await findVideo(tx, recordId, videoOnly);
      if (existing && existing.state !== 'FAILED') {
        throw new AppError(409, 'ACTION_VIDEO_EXISTS', target === 'activity'
          ? 'Esta atividade já tem um vídeo, GIF ou envio em andamento.'
          : 'Esta ação já tem um vídeo ou envio em andamento.');
      }
      const busy = await tx.actionVideo.findFirst({
        where: { OR: [{ action: { userId } }, { activity: { userId } }, { attachment: { OR: [{ thoughtRecord: { userId } }, { tensionEpisode: { userId } }, { activity: { userId } }] } }], state: { in: ['UPLOADING', 'PENDING', 'PROCESSING'] } },
        select: { id: true },
      });
      if (busy) throw new AppError(409, 'ACTION_VIDEO_BUSY', 'Aguarde o processamento do outro vídeo antes de enviar um novo.');
      if (target === 'activity' && videoOnly) {
        // Um GIF antigo pode ocupar a coluna única de vídeo. Só o movemos quando o trabalho
        // terminou; o ID do job e os objetos privados permanecem os mesmos.
        const legacyGif = await tx.actionVideo.findFirst({ where: { activityId: recordId, isGif: true } });
        if (legacyGif) {
          const attachment = await tx.recordAttachment.create({
            data: { id: legacyGif.id, activityId: recordId, isGif: true, posterAvailable: false, createdAt: legacyGif.createdAt },
          });
          await tx.actionVideo.update({ where: { id: legacyGif.id }, data: { activityId: null, attachmentId: attachment.id } });
        }
      }
      if (existing?.attachmentId) await tx.recordAttachment.delete({ where: { id: existing.attachmentId } });
      else if (existing) await tx.actionVideo.update({ where: { id: existing.id }, data: { [belongsTo]: null } });
      if (isGif) {
        if (await countActivityAttachments(tx, recordId) >= MAX_PHOTOS) throw new AppError(409, 'PHOTO_LIMIT', 'Cada atividade pode ter até 10 imagens e GIFs.');
        if (await countAccountPhotos(tx, userId) >= MAX_PHOTOS_PER_ACCOUNT) throw accountPhotoLimit();
        const attachment = await tx.recordAttachment.create({ data: { activityId: recordId, isGif: true, posterAvailable: false } });
        return tx.actionVideo.create({ data: { attachmentId: attachment.id, keepAudio: false, isGif: true } });
      }
      return tx.actionVideo.create({ data: { ...key(recordId), keepAudio, isGif: false } });
    });

    const body = validateUploadStream(file);
    try {
      await storage.put(actionVideoSourceKey(job.id), { ...file, body });
      await assertOpen(userId, recordId);
      const jobOwner = job.attachmentId ? { attachmentId: job.attachmentId } : key(recordId);
      const queued = await prisma.actionVideo.updateMany({
        where: { id: job.id, ...jobOwner, state: 'UPLOADING' }, data: { state: 'PENDING' },
      });
      if (queued.count !== 1) throw new AppError(409, 'ACTION_VIDEO_CANCELLED', 'O envio do vídeo foi encerrado.');
      return { state: 'PENDING' as const, keepAudio: job.keepAudio };
    } catch (error) {
      // A fila remove o original, inclusive se o provedor aceitou o envio mas a resposta falhou.
      await prisma.actionVideo.updateMany({
        where: { id: job.id, state: 'UPLOADING' }, data: { state: 'FAILED' },
      });
      if (error instanceof AppError) throw error;
      throw new AppError(503, 'VIDEO_STORAGE_UNAVAILABLE', 'Não foi possível guardar o vídeo. Tente novamente.');
    } finally {
      body.destroy();
    }
  }

  async function remove(userId: string, recordId: string, videoOnly = false) {
    await assertOpen(userId, recordId, true);
    await prisma.$transaction(async (tx) => {
      // O espaço de vídeo e a galeria compartilham o lock da conta. A remoção não pode soltar
      // outro vídeo se um GIF legado for movido por uma inclusão concorrente.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
      await findOwned(userId, recordId, tx);
      const video = await findVideo(tx, recordId, videoOnly);
      if (!video) throw new AppError(404, 'ACTION_VIDEO_NOT_FOUND', 'Vídeo não encontrado.');
      if (video.state === 'UPLOADING') throw new AppError(409, 'ACTION_VIDEO_BUSY', 'Aguarde o envio terminar para remover o vídeo.');
      const removed = video.attachmentId
        ? await tx.recordAttachment.deleteMany({ where: { id: video.attachmentId, activityId: recordId, video: { state: { not: 'UPLOADING' } } } })
        : await tx.actionVideo.updateMany({
            where: { id: video.id, ...key(recordId), state: { not: 'UPLOADING' } }, data: { [belongsTo]: null },
          });
      if (!removed.count) throw new AppError(404, 'ACTION_VIDEO_NOT_FOUND', 'Vídeo não encontrado.');
    });
  }

  // A leitura da profissional deve chegar aqui só depois de conferir vínculo, área e aceites.
  async function openReady(ownerId: string, recordId: string, range?: string, videoOnly = false) {
    await findOwned(ownerId, recordId);
    if (range !== undefined && !/^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/.test(range)) {
      throw new AppError(416, 'INVALID_VIDEO_RANGE', 'Intervalo de vídeo inválido.');
    }
    const video = await findVideo(prisma, recordId, videoOnly);
    if (video?.state !== 'READY' || !video.outputVersion) throw new AppError(404, 'ACTION_VIDEO_NOT_FOUND', 'Vídeo não encontrado.');
    return storage.get(actionVideoOutputKey(video.id, video.outputVersion), range);
  }

  return { status, upload, remove, openReady };
}
