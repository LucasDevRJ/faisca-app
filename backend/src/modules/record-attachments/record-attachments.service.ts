import { Readable } from 'node:stream';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../errors/app-error.js';
import { todayInAppZone } from '../../lib/dates.js';
import { processGifPoster } from '../../lib/images.js';
import { accountPhotoLimit, countAccountPhotos, countActivityAttachments, MAX_PHOTOS_PER_ACCOUNT, processPhoto } from '../../lib/photos.js';
import { prisma } from '../../lib/prisma.js';
import type { ActionVideoProcessingStore } from '../../lib/action-video-processing.js';
import { actionVideoOutputKey, actionVideoSourceKey } from '../actions/action-video-worker.js';
import { ACTION_VIDEO_MAX_BYTES } from '../../lib/action-video.js';
import { assertActivityMediaOpen, findOwnedActivity } from '../activities/activities.service.js';
import { coversArea } from '../auth/privacy.js';

export type AttachmentTarget = 'thought' | 'tension' | 'activity';
export const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;
export const MAX_RECORD_ATTACHMENTS = 10;
const accountRecords = (userId: string) => ({
  OR: [{ thoughtRecord: { userId } }, { tensionEpisode: { userId } }, { activity: { userId } }],
});
const metadata = {
  id: true, isGif: true, caption: true, sensitive: true, sensitiveReason: true, posterAvailable: true,
  createdAt: true, video: { select: { state: true } },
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
  const key = (id: string) => target === 'thought' ? { thoughtRecordId: id }
    : target === 'tension' ? { tensionEpisodeId: id } : { activityId: id };

  async function findOwned(client: Prisma.TransactionClient, userId: string, id: string) {
    if (target === 'activity') return findOwnedActivity(userId, id, client);
    const where = { id, userId };
    const select = { createdAt: true };
    const record = target === 'thought'
      ? await client.thoughtRecord.findFirst({ where, select })
      : await client.tensionEpisode.findFirst({ where, select });
    if (!record) throw notFound();
    return record;
  }

  async function lockOwned(tx: Prisma.TransactionClient, userId: string, id: string): Promise<{ createdAt: Date; status?: string; photosDeadlineAt?: Date | null }> {
    const [owner] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "User" WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
    if (!owner) throw notFound();
    if (target === 'activity') {
      const rows = await tx.$queryRaw<{ createdAt: Date; status: string; photosDeadlineAt: Date | null }[]>`
        SELECT "createdAt", status, "photosDeadlineAt" FROM "Activity"
        WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`;
      if (!rows[0]) throw notFound();
      return rows[0];
    }
    // Impede que uma exclusão concorrente deixe uma reserva sem registro.
    const rows = target === 'thought'
      ? await tx.$queryRaw<{ createdAt: Date }[]>`SELECT "createdAt" FROM "ThoughtRecord" WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`
      : await tx.$queryRaw<{ createdAt: Date }[]>`SELECT "createdAt" FROM "TensionEpisode" WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`;
    if (!rows[0]) throw notFound();
    return rows[0];
  }

  async function lockEditable(tx: Prisma.TransactionClient, userId: string, id: string) {
    const record = await lockOwned(tx, userId, id);
    if (target === 'activity') {
      if (record.status === 'NAO_REALIZADA' || (record.status === 'CONCLUIDA' && record.photosDeadlineAt && record.photosDeadlineAt <= new Date())) throw locked();
    } else if (todayInAppZone(record.createdAt) !== todayInAppZone()) throw locked();
  }

  async function assertEditable(userId: string, id: string) {
    if (target === 'activity') {
      await assertActivityMediaOpen(userId, await findOwnedActivity(userId, id), 'video');
      return;
    }
    const record = await findOwned(prisma, userId, id);
    if (todayInAppZone(record.createdAt) !== todayInAppZone()) throw locked();
  }

  async function list(userId: string, id: string, professional = false) {
    await findOwned(prisma, userId, id);
    const patientConsent = !professional || target !== 'activity' ||
      coversArea((await prisma.user.findUnique({ where: { id: userId }, select: { privacyVersion: true } }))?.privacyVersion ?? null, 'activityAttachmentMetadata');
    const attachments = await prisma.recordAttachment.findMany({
      where: key(id), select: metadata, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const result = attachments.map(({ video, ...attachment }) => ({
      ...attachment, state: attachment.isGif ? video?.state ?? 'FAILED' : 'READY' as const,
    }));
    if (target === 'activity') {
      const legacy = await prisma.actionVideo.findFirst({
        where: { activityId: id, activity: { userId }, isGif: true },
        select: { id: true, state: true, createdAt: true },
      });
      if (legacy && !result.some((item) => item.id === legacy.id)) {
        result.push({ ...legacy, isGif: true, caption: '', sensitive: false, sensitiveReason: null, posterAvailable: false });
      }
    }
    return result.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
      .filter((attachment) => (!professional || attachment.state === 'READY') &&
        (patientConsent || (!attachment.sensitive && !attachment.caption)));
  }

  async function status(userId: string, id: string, professional = false) {
    const attachments = await list(userId, id);
    if (attachments.length !== 1 || (professional && attachments[0]?.state !== 'READY')) return null;
    return attachments[0] ?? null;
  }
  async function caption(userId: string, id: string, attachmentId: string, professional = false) {
    const attachment = (await list(userId, id, professional)).find((item) => item.id === attachmentId);
    if (!attachment || attachment.state !== 'READY') throw notFound();
    return { caption: attachment.caption };
  }

  async function upload(
    userId: string,
    id: string,
    input: Buffer,
    isGif: boolean,
    caption: string,
    sensitive = false,
    sensitiveReason: string | null = null,
    multiple = false,
    uploadId?: string,
  ) {
    if (sensitiveReason && !sensitive) {
      throw new AppError(400, 'INVALID_SENSITIVE_WARNING', 'Para explicar o motivo, marque o aviso de conteúdo sensível.');
    }
    await assertEditable(userId, id);
    if (target === 'activity' && !isGif) throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envie GIFs neste campo.');
    const maxBytes = target === 'activity' ? ACTION_VIDEO_MAX_BYTES : ATTACHMENT_MAX_BYTES;
    if (!input.length || input.length > maxBytes) {
      throw new AppError(413, 'ATTACHMENT_TOO_LARGE', target === 'activity' ? 'Envie um GIF de até 100 MB.' : 'Envie uma imagem ou GIF de até 20 MB.');
    }
    const image = isGif ? await processGifPoster(input) : (await processPhoto(input)).image;

    const reservation = await prisma.$transaction(async (tx) => {
      await lockEditable(tx, userId, id);
      let existing = await tx.recordAttachment.findMany({ where: key(id), select: metadata });
      if (multiple && uploadId) {
        const same = existing.find((attachment) => attachment.id === uploadId);
        if (same?.video?.state === 'UPLOADING') throw busy();
        if (same && same.video?.state !== 'FAILED') return { id: same.id, video: null };
        if (same) {
          await tx.recordAttachment.delete({ where: { id: same.id } });
          existing = existing.filter((attachment) => attachment.id !== same.id);
        } else if (await tx.recordAttachment.findUnique({ where: { id: uploadId }, select: { id: true } }) ||
          await tx.actionVideo.findUnique({ where: { id: uploadId }, select: { id: true } })) {
          throw new AppError(409, 'ATTACHMENT_UPLOAD_CONFLICT', 'Este envio já foi usado. Escolha o arquivo novamente.');
        }
      }
      if (!multiple) {
        if (existing.length > 1 || existing.some((attachment) => attachment.video?.state !== 'FAILED')) {
          throw new AppError(409, 'ATTACHMENT_EXISTS', 'Este registro já tem um anexo.');
        }
        await tx.recordAttachment.deleteMany({ where: { ...key(id), video: { state: 'FAILED' } } });
      } else if ((target === 'activity' ? await countActivityAttachments(tx, id) : existing.length) >= MAX_RECORD_ATTACHMENTS) {
        throw new AppError(409, 'ATTACHMENT_LIMIT', 'Cada registro pode ter até 10 imagens e GIFs.');
      }
      if (await countAccountPhotos(tx, userId) >= MAX_PHOTOS_PER_ACCOUNT) throw accountPhotoLimit();
      if (isGif) {
        const pending = await tx.actionVideo.findMany({
          where: {
            state: { in: ['UPLOADING', 'PENDING', 'PROCESSING'] },
            OR: [{ action: { userId } }, { activity: { userId } }, { attachment: accountRecords(userId) }],
          },
          select: { id: true, attachment: { select: { thoughtRecordId: true, tensionEpisodeId: true, activityId: true } } },
        });
        // Vários GIFs do mesmo registro entram na fila, um envio por vez. Outros registros
        // e vídeos continuam sujeitos à reserva exclusiva da conta.
        if (pending.some((job) => !multiple || !job.attachment ||
          (target === 'thought' ? job.attachment.thoughtRecordId : target === 'tension'
            ? job.attachment.tensionEpisodeId : job.attachment.activityId) !== id)
          || pending.length >= MAX_RECORD_ATTACHMENTS) throw busy();
      }
      const attachment = await tx.recordAttachment.create({
        data: {
          ...key(id),
          ...(uploadId && { id: uploadId }),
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
        if (error instanceof AppError || multiple) {
          // A reserva nunca virou um anexo publicado; libera a cota e deixa a fila limpar o objeto.
          await prisma.recordAttachment.deleteMany({ where: { id: reservation.id, video: { state: 'FAILED' } } });
          if (error instanceof AppError) throw error;
        }
        throw new AppError(503, 'VIDEO_STORAGE_UNAVAILABLE', 'Não foi possível guardar o GIF. Tente novamente.');
      } finally {
        body.destroy();
      }
    }
    return (await list(userId, id)).find((attachment) => attachment.id === reservation.id) ?? null;
  }

  async function remove(userId: string, id: string, attachmentId?: string) {
    if (target === 'activity') {
      const record = await findOwnedActivity(userId, id);
      const attachment = await prisma.recordAttachment.findFirst({ where: { ...key(id), ...(attachmentId && { id: attachmentId }) }, select: metadata });
      const legacy = !attachment && attachmentId ? await prisma.actionVideo.findFirst({
        where: { id: attachmentId, activityId: id, isGif: true }, select: { state: true },
      }) : null;
      if ((attachment?.video?.state ?? legacy?.state) !== 'FAILED' && record.status !== 'NAO_REALIZADA') await assertActivityMediaOpen(userId, record, 'video');
    }
    await prisma.$transaction(async (tx) => {
      const record = await lockOwned(tx, userId, id);
      const existing = await tx.recordAttachment.findFirst({
        where: { ...key(id), ...(attachmentId && { id: attachmentId }) },
        select: metadata, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      if (!existing) {
        if (target !== 'activity' || !attachmentId) throw notFound();
        const legacy = await tx.actionVideo.findFirst({ where: { id: attachmentId, activityId: id, isGif: true }, select: { state: true } });
        if (!legacy) throw notFound();
        if (legacy.state === 'UPLOADING') throw busy();
        if (legacy.state !== 'FAILED' && record.status === 'CONCLUIDA' && record.photosDeadlineAt && record.photosDeadlineAt <= new Date()) throw locked();
        await tx.actionVideo.updateMany({ where: { id: attachmentId, activityId: id, isGif: true }, data: { activityId: null } });
        return;
      }
      // Uma reserva que falhou nunca foi publicada e pode ser descartada depois do prazo.
      if (existing.video?.state !== 'FAILED') {
        if (target === 'activity') {
          if (record.status === 'CONCLUIDA' && record.photosDeadlineAt && record.photosDeadlineAt <= new Date()) throw locked();
        } else if (todayInAppZone(record.createdAt) !== todayInAppZone()) throw locked();
      }
      if (existing.video?.state === 'UPLOADING') throw busy();
      await tx.recordAttachment.delete({ where: { id: existing.id } });
    });
  }

  async function openImage(userId: string, id: string, attachmentId?: string) {
    const attachment = await prisma.recordAttachment.findFirst({
      where: { ...key(id), ...(attachmentId && { id: attachmentId }), AND: [accountRecords(userId), {
        OR: [{ isGif: false }, { video: { state: 'READY' } }],
      }] },
      select: { image: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (!attachment?.image) throw notFound();
    return attachment.image;
  }

  async function openGif(userId: string, id: string, range?: string, attachmentId?: string) {
    if (range !== undefined && !/^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/.test(range)) {
      throw new AppError(416, 'INVALID_VIDEO_RANGE', 'Intervalo de vídeo inválido.');
    }
    const attachment = await prisma.recordAttachment.findFirst({
      where: { ...key(id), ...(attachmentId && { id: attachmentId }), ...accountRecords(userId), isGif: true, video: { state: 'READY' } },
      select: { video: { select: { id: true, outputVersion: true } } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const video = attachment?.video ?? (target === 'activity' && attachmentId
      ? await prisma.actionVideo.findFirst({
          where: { id: attachmentId, activityId: id, activity: { userId }, isGif: true, state: 'READY' },
          select: { id: true, outputVersion: true },
        }) : null);
    if (!video?.outputVersion) throw notFound();
    return storage.get(actionVideoOutputKey(video.id, video.outputVersion), range);
  }

  return { status, list, caption, upload, remove, openImage, openGif, assertEditable };
}
