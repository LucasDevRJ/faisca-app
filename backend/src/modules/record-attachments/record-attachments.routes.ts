import express, { Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { AppError } from '../../errors/app-error.js';
import type { ActionVideoProcessingStore } from '../../lib/action-video-processing.js';
import { parseAttachmentMetadata, parseAttachmentUploadId } from './attachment-metadata.js';
import { createPhotoUploadLimit, PHOTO_CONTENT_TYPES, PHOTO_MAX_BYTES, sendPhoto } from '../../lib/photos.js';
import { requireAuth, getAuthUser } from '../../middlewares/require-auth.js';
import { requirePatient } from '../../middlewares/require-patient.js';
import { requirePrivacy } from '../../middlewares/require-privacy.js';
import { requirePatientPrivacy, requireSharedArea } from '../../middlewares/require-patient-access.js';
import { createRateLimit, createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { createRecordAttachmentsService } from './record-attachments.service.js';

const idSchema = z.uuid();

export function createRecordAttachmentRoutes(storage: ActionVideoProcessingStore | undefined, professional = false, activityStorage?: ActionVideoProcessingStore) {
  const router = Router();
  const uploadLimit = createPhotoUploadLimit();
  const writeLimit = createRecordWriteLimit();
  const gifLimit = createRateLimit({ windowMinutes: 10, limit: 10, key: 'user' });
  let activeUploads = 0;
  const reserveUpload: RequestHandler = (req, res, next) => {
    // GIFs de atividade podem ter 100 MB; ocupam a fila inteira de recebimento em memória.
    const slots = req.path.toLowerCase().startsWith('/activities/') ? 4 : 1;
    if (activeUploads + slots > 4) throw new AppError(503, 'IMAGE_QUEUE_FULL', 'Muitos anexos estão sendo enviados. Tente novamente daqui a pouco.');
    activeUploads += slots;
    let released = false;
    const release = () => {
      if (!released) { released = true; activeUploads -= slots; }
    };
    res.locals.releaseAttachmentUpload = release;
    const abandoned = () => { if (!res.locals.processingAttachmentUpload) release(); };
    res.once('finish', abandoned);
    res.once('close', abandoned);
    next();
  };

  for (const target of ['thought', 'tension', 'activity'] as const) {
    const selectedStorage = target === 'activity' ? activityStorage : storage;
    if (!selectedStorage) continue;
    const service = createRecordAttachmentsService(selectedStorage, target);
    const thought = target === 'thought';
    const activity = target === 'activity';
    const baseArea = thought ? 'thoughtRecords' : 'tensionEpisodes';
    const shareArea = thought ? 'THOUGHT_RECORDS' : activity ? 'ACTIVITIES' : 'TENSION_EPISODES';
    const shareAttachment = thought ? 'THOUGHT_ATTACHMENTS' : activity ? 'ACTIVITY_VIDEOS' : 'TENSION_ATTACHMENTS';
    const privacy = activity ? [requirePrivacy('activityVideos'), requirePrivacy('activityAttachmentMetadata')] : [requirePrivacy(baseArea), requirePrivacy('recordAttachments')];
    const patientPrivacy = activity ? [requirePatientPrivacy('activityVideos')] : [requirePatientPrivacy(baseArea), requirePatientPrivacy('recordAttachments')];
    const path = (professional ? '/therapist/patients/:patientId' : '') +
      (thought ? '/thought-records/:id/attachment' : activity ? '/activities/:id/attachment' : '/tension-episodes/:id/attachment');
    const gallery = path + 's';

    const access = professional
      ? [requireSharedArea(shareArea, shareAttachment), ...privacy, ...patientPrivacy]
      : [requireAuth, requirePatient, ...privacy];

    const getOwner: (req: Parameters<RequestHandler>[0]) => string = professional
      ? (req) => idSchema.parse(req.params.patientId)
      : (req) => getAuthUser(req).id;

    if (!activity) router.get(path, ...access, async (req, res) => {
      res.json(await service.status(getOwner(req), idSchema.parse(req.params.id), professional));
    });
    router.get(gallery, ...access, async (req, res) => {
      const items = await service.list(getOwner(req), idSchema.parse(req.params.id), professional);
      res.json(items.map((item) => ({ ...item, caption: item.sensitive ? '' : item.caption })));
    });
    router.get(gallery + '/:attachmentId/caption', ...access, ...(activity && professional ? [requirePatientPrivacy('activityAttachmentMetadata')] : []), async (req, res) => {
      res.json(await service.caption(getOwner(req), idSchema.parse(req.params.id), idSchema.parse(req.params.attachmentId), professional));
    });
    const attachmentId = async (req: Parameters<RequestHandler>[0]) => {
      if (req.params.attachmentId) {
        const id = idSchema.parse(req.params.attachmentId);
        if (activity && professional) {
          const visible = await service.list(getOwner(req), idSchema.parse(req.params.id), true);
          if (!visible.some((item) => item.id === id)) throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Registro ou anexo não encontrado.');
        }
        return id;
      }
      const first = await service.status(getOwner(req), idSchema.parse(req.params.id), professional);
      if (!first) throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Registro ou anexo não encontrado.');
      return first.id;
    };
    router.get(activity ? gallery + '/:attachmentId/image' : [path + '/image', gallery + '/:attachmentId/image'], ...access, async (req, res) => {
      sendPhoto(res, await service.openImage(getOwner(req), idSchema.parse(req.params.id), await attachmentId(req)));
    });
    router.get(activity ? gallery + '/:attachmentId/play' : [path + '/play', gallery + '/:attachmentId/play'], ...access, async (req, res) => {
      let file: Awaited<ReturnType<typeof service.openGif>>;
      try {
        file = await service.openGif(getOwner(req), idSchema.parse(req.params.id), req.header('Range'), await attachmentId(req));
      } catch (error) {
        if (error instanceof AppError) throw error;
        const code = (error as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata?.httpStatusCode;
        if (code === 416) throw new AppError(416, 'INVALID_VIDEO_RANGE', 'Intervalo de vídeo inválido.');
        throw new AppError(503, 'VIDEO_STORAGE_UNAVAILABLE', 'Não foi possível abrir o GIF. Tente novamente.');
      }
      res.status(file.contentRange ? 206 : 200).set({
        'Cache-Control': 'private, no-store', 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes',
      });
      if (file.contentLength !== undefined) res.set('Content-Length', String(file.contentLength));
      if (file.contentRange) res.set('Content-Range', file.contentRange);
      if (req.method === 'HEAD') {
        file.body.destroy();
        res.end();
        return;
      }
      try { await pipeline(file.body, res); } catch { res.destroy(); }
    });

    if (professional) continue;
    router.post(activity ? gallery : [path, gallery], ...access, uploadLimit, (req, res, next) => {
      if (req.is('image/gif')) return gifLimit(req, res, next);
      next();
    }, async (req, _res, next) => {
      await service.assertEditable(getOwner(req), idSchema.parse(req.params.id));
      next();
    }, reserveUpload, express.raw({ type: activity ? 'image/gif' : [...PHOTO_CONTENT_TYPES, 'image/gif'], limit: activity ? '100mb' : PHOTO_MAX_BYTES, inflate: false }), async (req, res) => {
      res.locals.processingAttachmentUpload = true;
      try {
        if (!Buffer.isBuffer(req.body) || !req.body.length) {
          throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envie JPEG, PNG, WebP ou GIF.');
        }
        const contentType = req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase();
        const isGif = contentType === 'image/gif';
        const { caption, sensitive, sensitiveReason } = parseAttachmentMetadata(req);
        const multiple = activity || /\/attachments\/?$/i.test(req.path);
        res.status(isGif ? 202 : 201).json(await service.upload(getOwner(req), idSchema.parse(req.params.id), req.body, isGif, caption, sensitive, sensitiveReason, multiple, multiple ? parseAttachmentUploadId(req) : undefined));
      } finally {
        (res.locals.releaseAttachmentUpload as () => void)();
      }
    });
    router.delete(activity ? gallery + '/:attachmentId' : [path, gallery + '/:attachmentId'], ...access, writeLimit, async (req, res) => {
      await service.remove(getOwner(req), idSchema.parse(req.params.id), await attachmentId(req));
      res.sendStatus(204);
    });
  }
  const uploadError: ErrorRequestHandler = (error, _req, _res, next) => {
    const code = (error as { type?: string } | null)?.type;
    if (code === 'encoding.unsupported') return next(new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envie o arquivo sem compactação adicional.'));
    if (code === 'request.aborted' || code === 'request.size.invalid') return next(new AppError(400, 'UPLOAD_INCOMPLETE', 'O envio do arquivo ficou incompleto.'));
    next(error);
  };
  router.use(uploadError);
  return router;
}
