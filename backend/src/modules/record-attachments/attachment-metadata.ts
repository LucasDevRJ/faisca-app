import { z } from 'zod';
import type { Request } from 'express';
import { AppError } from '../../errors/app-error.js';
import { externalLinkSensitiveReasonSchema } from '../../lib/external-video.js';

export function parseAttachmentMetadata(req: Request) {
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
  return { caption, sensitive, sensitiveReason };
}

export function parseAttachmentUploadId(req: Request) {
  const value = req.header('X-Attachment-Upload-Id');
  if (value === undefined) return undefined;
  const parsed = z.uuid().safeParse(value);
  if (!parsed.success) throw new AppError(400, 'INVALID_ATTACHMENT_UPLOAD_ID', 'Identificador de envio inválido.');
  return parsed.data;
}
