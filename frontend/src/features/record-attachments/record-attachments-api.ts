import { api } from '../../lib/api';
import { getApiError } from '../auth/auth-api';
import { normalizeSensitiveReason } from '../external-videos/external-video';

export type AttachmentTarget = 'thought' | 'tension' | 'activity';
export type AttachmentDraft = {
  key: string;
  file: File;
  caption: string;
  sensitive: boolean;
  sensitiveReason: string;
};
export type AttachmentStatus = {
  id: string;
  isGif: boolean;
  caption: string;
  sensitive?: boolean;
  sensitiveReason?: string | null;
  createdAt?: string;
  posterAvailable?: boolean;
  state: 'UPLOADING' | 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
};

export const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;
export const MAX_RECORD_ATTACHMENTS = 10;
export const ACTIVITY_GIF_MAX_BYTES = 100 * 1024 * 1024;
export const ATTACHMENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export function attachmentPath(target: AttachmentTarget, id: string, patientId?: string) {
  return (patientId ? `/therapist/patients/${patientId}` : '') +
    `/${target === 'thought' ? 'thought-records' : target === 'tension' ? 'tension-episodes' : 'activities'}/${id}/attachments`;
}

export async function getAttachment(path: string, signal?: AbortSignal) {
  return (await api.get<AttachmentStatus[]>(path, { signal })).data;
}

export async function getActivityPhotoAttachments(path: string, signal?: AbortSignal): Promise<AttachmentStatus[]> {
  const { data } = await api.get<Omit<AttachmentStatus, 'state' | 'isGif'>[]>(path, { signal });
  return data.map((photo) => ({ ...photo, state: 'READY', isGif: false }));
}
export async function getAttachmentCaption(path: string, signal: AbortSignal) {
  return (await api.get<{ caption: string }>(path + '/caption', { signal })).data.caption;
}

export async function uploadAttachment(path: string, draft: AttachmentDraft) {
  const headers: Record<string, string> = {
    'Content-Type': draft.file.type,
    'X-Attachment-Caption': encodeURIComponent(draft.caption.trim()),
    'X-Attachment-Sensitive': draft.sensitive ? 'true' : 'false',
    'X-Attachment-Upload-Id': draft.key,
  };
  const reason = draft.sensitive ? normalizeSensitiveReason(draft.sensitiveReason) : '';
  if (reason) {
    headers['X-Attachment-Sensitive-Reason'] = encodeURIComponent(reason);
  }
  await api.post(path, draft.file, {
    headers,
    timeout: 120_000,
  });
}

export async function uploadAttachments(path: string, drafts: AttachmentDraft[], onProgress?: (done: number, total: number) => void) {
  const failed: { draft: AttachmentDraft; message: string }[] = [];
  for (const [index, draft] of drafts.entries()) {
    onProgress?.(index + 1, drafts.length);
    try {
      // Fotos de atividade mantêm a rota e a permissão independentes dos GIFs.
      const destination = path.startsWith('/activities/') && draft.file.type !== 'image/gif'
        ? path.replace(/\/attachments$/, '/photos') : path;
      await uploadAttachment(destination, draft);
    } catch (error) {
      failed.push({ draft, message: getApiError(error).message });
    }
  }
  return failed;
}

export async function removeAttachment(path: string) {
  await api.delete(path);
}

// O registro já está salvo. Uma falha no anexo não deve causar a repetição do registro.
export async function attachmentNotice(target: AttachmentTarget, id: string, drafts: AttachmentDraft[], notice: string) {
  if (!drafts.length) return { notice, complete: true, detail: undefined };
  const failed = await uploadAttachments(attachmentPath(target, id), drafts);
  if (failed.length) return {
    notice: `${notice} ${drafts.length - failed.length} de ${drafts.length} anexos recebidos. Você pode tentar novamente no cartão deste registro.`,
    complete: false, detail: undefined,
  };
  const detail = drafts.some((draft) => draft.file.type === 'image/gif')
    ? 'Estamos preparando os GIFs.' : 'Imagens anexadas.';
  return { notice: `${notice} ${detail}`, complete: true, detail };
}
