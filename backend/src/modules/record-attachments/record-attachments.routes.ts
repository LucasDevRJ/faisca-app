import express, { Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { AppError } from '../../errors/app-error.js';
import type { ActionVideoProcessingStore } from '../../lib/action-video-processing.js';
import { externalLinkSensitiveReasonSchema } from '../../lib/external-video.js';
import { createPhotoUploadLimit, PHOTO_CONTENT_TYPES, PHOTO_MAX_BYTES, sendPhoto } from '../../lib/photos.js';
import { requireAuth, getAuthUser } from '../../middlewares/require-auth.js';
import { requirePatient } from '../../middlewares/require-patient.js';
import { requirePrivacy } from '../../middlewares/require-privacy.js';
import { requirePatientPrivacy, requireSharedArea } from '../../middlewares/require-patient-access.js';
import { createRateLimit, createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { createRecordAttachmentsService } from './record-attachments.service.js';

const idSchema = z.uuid();

export function createRecordAttachmentRoutes(storage: ActionVideoProcessingStore, professional = false) {
  const router = Router();
  const uploadLimit = createPhotoUploadLimit();
  const writeLimit = createRecordWriteLimit();
  const gifLimit = createRateLimit({ windowMinutes: 10, limit: 3, key: 'user' });
  let activeUploads = 0;
  const reserveUpload: RequestHandler = (_req, res, next) => {
    if (activeUploads >= 4) throw new AppError(503, 'IMAGE_QUEUE_FULL', 'Muitos anexos estão sendo enviados. Tente novamente daqui a pouco.');
    activeUploads++;
    let released = false;
    const release = () => {
      if (!released) { released = true; activeUploads--; }
    };
    res.locals.releaseAttachmentUpload = release;
    const abandoned = () => { if (!res.locals.processingAttachmentUpload) release(); };
    res.once('finish', abandoned);
    res.once('close', abandoned);
    next();
  };

  for (const target of ['thought', 'tension'] as const) {
    const service = createRecordAttachmentsService(storage, target);
    const thought = target === 'thought';
    const baseArea = thought ? 'thoughtRecords' : 'tensionEpisodes';
    const shareArea = thought ? 'THOUGHT_RECORDS' : 'TENSION_EPISODES';
    const shareAttachment = thought ? 'THOUGHT_ATTACHMENTS' : 'TENSION_ATTACHMENTS';
    const path = (professional ? '/therapist/patients/:patientId' : '') +
      (thought ? '/thought-records/:id/attachment' : '/tension-episodes/:id/attachment');

    const access = professional
      ? [requireSharedArea(shareArea, shareAttachment), requirePrivacy(baseArea),
          requirePrivacy('recordAttachments'), requirePatientPrivacy(baseArea), requirePatientPrivacy('recordAttachments')]
      : [requireAuth, requirePatient, requirePrivacy(baseArea), requirePrivacy('recordAttachments')];

    const getOwner: (req: Parameters<RequestHandler>[0]) => string = professional
      ? (req) => idSchema.parse(req.params.patientId)
      : (req) => getAuthUser(req).id;

    router.get(path, ...access, async (req, res) => {
      res.json(await service.status(getOwner(req), idSchema.parse(req.params.id), professional));
    });
    router.get(path + '/image', ...access, async (req, res) => {
      sendPhoto(res, await service.openImage(getOwner(req), idSchema.parse(req.params.id)));
    });
    router.get(path + '/play', ...access, async (req, res) => {
      let file: Awaited<ReturnType<typeof service.openGif>>;
      try {
        file = await service.openGif(getOwner(req), idSchema.parse(req.params.id), req.header('Range'));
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
    router.post(path, ...access, uploadLimit, (req, res, next) => {
      if (req.is('image/gif')) return gifLimit(req, res, next);
      next();
    }, async (req, _res, next) => {
      await service.assertEditable(getOwner(req), idSchema.parse(req.params.id));
      next();
    }, reserveUpload, express.raw({ type: [...PHOTO_CONTENT_TYPES, 'image/gif'], limit: PHOTO_MAX_BYTES, inflate: false }), async (req, res) => {
      res.locals.processingAttachmentUpload = true;
      try {
        if (!Buffer.isBuffer(req.body) || !req.body.length) {
          throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envie JPEG, PNG, WebP ou GIF.');
        }
        const contentType = req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase();
        const isGif = contentType === 'image/gif';
        let caption: string;
        try {
          caption = z.string().trim().max(120).refine((value) => !value.includes('\0')).parse(decodeURIComponent(req.header('X-Attachment-Caption') ?? ''));
        } catch {
          throw new AppError(400, 'INVALID_CAPTION', 'A legenda pode ter até 120 caracteres.');
        }
        const rawSensitive = req.header('X-Attachment-Sensitive')?.trim().toLowerCase();
        if (rawSensitive !== undefined && rawSensitive !== '' && rawSensitive !== 'true' && rawSensitive !== 'false') {
          throw new AppError(400, 'INVALID_SENSITIVE_WARNING', 'Diga se o anexo tem aviso de conteúdo sensível.');
        }
        const sensitive = rawSensitive === 'true';
        let sensitiveReason: string | null = null;
        const rawReason = req.header('X-Attachment-Sensitive-Reason');
        if (rawReason !== undefined && rawReason !== '') {
          try {
            const decoded = decodeURIComponent(rawReason);
            if (decoded.includes('\0')) throw new Error('null byte');
            sensitiveReason = externalLinkSensitiveReasonSchema.parse(decoded);
          } catch {
            throw new AppError(400, 'INVALID_SENSITIVE_REASON', 'O motivo pode ter até 100 caracteres.');
          }
        }
        if (sensitiveReason && !sensitive) {
          throw new AppError(400, 'INVALID_SENSITIVE_WARNING', 'Para explicar o motivo, marque o aviso de conteúdo sensível.');
        }
        res.status(isGif ? 202 : 201).json(await service.upload(getOwner(req), idSchema.parse(req.params.id), req.body, isGif, caption, sensitive, sensitiveReason));
      } finally {
        (res.locals.releaseAttachmentUpload as () => void)();
      }
    });
    router.delete(path, ...access, writeLimit, async (req, res) => {
      await service.remove(getOwner(req), idSchema.parse(req.params.id));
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
