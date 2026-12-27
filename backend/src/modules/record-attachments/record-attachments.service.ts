import { Readable } from 'node:stream';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../errors/app-error.js';
import { todayInAppZone } from '../../lib/dates.js';
import { processGifPoster } from '../../lib/images.js';
import { accountPhotoLimit, countAccountPhotos, MAX_PHOTOS_PER_ACCOUNT, processPhoto } from '../../lib/photos.js';
import { prisma } from '../../lib/prisma.js';
import type { ActionVideoProcessingStore } from '../../lib/action-video-processing.js';
import { actionVideoOutputKey, actionVideoSourceKey } from '../actions/action-video-worker.js';

export type AttachmentTarget = 'thought' | 'tension';
export const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;
const accountRecords = (userId: string) => ({
  OR: [{ thoughtRecord: { userId } }, { tensionEpisode: { userId } }],
});
const metadata = {
  id: true, isGif: true, caption: true, sensitive: true, sensitiveReason: true, video: { select: { state: true } },
} satisfies Prisma.RecordAttachmentSelect;

function notFound() {
  return new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Registro ou anexo não encontrado.');
}
function locked() {
  return new AppError(409, 'RECORD_LOCKED', 'Só é possível alterar o anexo no dia em que o registro foi criado.');
}
function busy() {
  return new AppError(409, 'ACTION_VIDEO_BUSY', 'Aguarde o processamento do outro GIF ou vídeo antes de enviar um novo.');
}

export function createRecordAttachmentsService(storage: ActionVideoProcessingStore, target: AttachmentTarget) {
  const key = (id: string) => target === 'thought' ? { thoughtRecordId: id } : { tensionEpisodeId: id };

  async function findOwned(client: Prisma.TransactionClient, userId: string, id: string) {
    const where = { id, userId };
    const select = { createdAt: true };
    const record = target === 'thought'
      ? await client.thoughtRecord.findFirst({ where, select })
      : await client.tensionEpisode.findFirst({ where, select });
    if (!record) throw notFound();
    return record;
  }

  async function lockOwned(tx: Prisma.TransactionClient, userId: string, id: string) {
    const [owner] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "User" WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
    if (!owner) throw notFound();
    // Impede que uma exclusão concorrente deixe uma reserva sem registro.
    const rows = target === 'thought'
      ? await tx.$queryRaw<{ createdAt: Date }[]>`SELECT "createdAt" FROM "ThoughtRecord" WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`
      : await tx.$queryRaw<{ createdAt: Date }[]>`SELECT "createdAt" FROM "TensionEpisode" WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`;
    if (!rows[0]) throw notFound();
    return rows[0];
  }

  async function lockEditable(tx: Prisma.TransactionClient, userId: string, id: string) {
    const record = await lockOwned(tx, userId, id);
    if (todayInAppZone(record.createdAt) !== todayInAppZone()) throw locked();
  }

  async function assertEditable(userId: string, id: string) {
    const record = await findOwned(prisma, userId, id);
    if (todayInAppZone(record.createdAt) !== todayInAppZone()) throw locked();
  }

  async function status(userId: string, id: string, professional = false) {
    await findOwned(prisma, userId, id);
    const attachment = await prisma.recordAttachment.findUnique({ where: key(id), select: metadata });
    if (!attachment) return null;
    const state = attachment.isGif ? attachment.video?.state ?? 'FAILED' : 'READY';
    if (professional && state !== 'READY') return null;
    return {
      id: attachment.id,
      isGif: attachment.isGif,
      caption: attachment.caption,
      sensitive: attachment.sensitive,
      sensitiveReason: attachment.sensitiveReason,
      state,
    };
  }

  async function upload(
    userId: string,
    id: string,
    input: Buffer,
    isGif: boolean,
    caption: string,
    sensitive = false,
    sensitiveReason: string | null = null,
  ) {
    if (sensitiveReason && !sensitive) {
      throw new AppError(400, 'INVALID_SENSITIVE_WARNING', 'Para explicar o motivo, marque o aviso de conteúdo sensível.');
    }
    await assertEditable(userId, id);
    if (!input.length || input.length > ATTACHMENT_MAX_BYTES) {
      throw new AppError(413, 'ATTACHMENT_TOO_LARGE', 'Envie uma imagem ou GIF de até 20 MB.');
    }
    const image = isGif ? await processGifPoster(input) : (await processPhoto(input)).image;

    const reservation = await prisma.$transaction(async (tx) => {
      await lockEditable(tx, userId, id);
      const existing = await tx.recordAttachment.findUnique({ where: key(id), select: metadata });
      if (existing && existing.video?.state !== 'FAILED') {
        throw new AppError(409, 'ATTACHMENT_EXISTS', 'Este registro já tem um anexo.');
      }
      if (existing) await tx.recordAttachment.delete({ where: { id: existing.id } });
      if (await countAccountPhotos(tx, userId) >= MAX_PHOTOS_PER_ACCOUNT) throw accountPhotoLimit();
      if (isGif) {
        const pending = await tx.actionVideo.findFirst({
          where: {
            state: { in: ['UPLOADING', 'PENDING', 'PROCESSING'] },
            OR: [{ action: { userId } }, { activity: { userId } }, { attachment: accountRecords(userId) }],
          },
          select: { id: true },
        });
        if (pending) throw busy();
      }
      const attachment = await tx.recordAttachment.create({
        data: {
          ...key(id),
          caption,
          sensitive,
          sensitiveReason: sensitive ? sensitiveReason : null,
          image,
          isGif,
          ...(isGif && { video: { create: { isGif: true, keepAudio: false } } }),
        },
        select: { id: true, video: { select: { id: true } } },
      });
      return attachment;
    });

    if (reservation.video) {
      const videoId = reservation.video.id;
      const body = Readable.from([input]);
      try {
        await storage.put(actionVideoSourceKey(videoId), { body, contentType: 'image/gif', contentLength: input.length });
        await prisma.$transaction(async (tx) => {
          await lockEditable(tx, userId, id);
          const result = await tx.actionVideo.updateMany({
            where: { id: videoId, attachmentId: reservation.id, state: 'UPLOADING' },
            data: { state: 'PENDING' },
          });
          if (result.count !== 1) throw notFound();
        });
      } catch (error) {
        await prisma.actionVideo.updateMany({
          where: { id: videoId, attachmentId: reservation.id, state: 'UPLOADING' },
          data: { state: 'FAILED' },
        });
        if (error instanceof AppError) {
          // A reserva nunca virou um anexo publicado; libera a cota e deixa a fila limpar o objeto.
          await prisma.recordAttachment.deleteMany({ where: { id: reservation.id, video: { state: 'FAILED' } } });
          throw error;
        }
        throw new AppError(503, 'VIDEO_STORAGE_UNAVAILABLE', 'Não foi possível guardar o GIF. Tente novamente.');
      } finally {
        body.destroy();
      }
    }
    return status(userId, id);
  }

  async function remove(userId: string, id: string) {
    await prisma.$transaction(async (tx) => {
      const record = await lockOwned(tx, userId, id);
      const existing = await tx.recordAttachment.findUnique({ where: key(id), select: metadata });
      if (!existing) throw notFound();
      // Uma reserva que falhou nunca foi publicada e pode ser descartada depois do prazo.
      if (existing.video?.state !== 'FAILED' && todayInAppZone(record.createdAt) !== todayInAppZone()) throw locked();
      if (existing.video?.state === 'UPLOADING') throw busy();
      await tx.recordAttachment.delete({ where: { id: existing.id } });
    });
  }

  async function openImage(userId: string, id: string) {
    const attachment = await prisma.recordAttachment.findFirst({
      where: { ...key(id), AND: [accountRecords(userId), {
        OR: [{ isGif: false }, { video: { state: 'READY' } }],
      }] },
      select: { image: true },
    });
    if (!attachment) throw notFound();
    return attachment.image;
  }

  async function openGif(userId: string, id: string, range?: string) {
    if (range !== undefined && !/^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/.test(range)) {
      throw new AppError(416, 'INVALID_VIDEO_RANGE', 'Intervalo de vídeo inválido.');
    }
    const attachment = await prisma.recordAttachment.findFirst({
      where: { ...key(id), ...accountRecords(userId), isGif: true, video: { state: 'READY' } },
      select: { video: { select: { id: true, outputVersion: true } } },
    });
    if (!attachment?.video?.outputVersion) throw notFound();
    return storage.get(actionVideoOutputKey(attachment.video.id, attachment.video.outputVersion), range);
  }

  return { status, upload, remove, openImage, openGif, assertEditable };
}
