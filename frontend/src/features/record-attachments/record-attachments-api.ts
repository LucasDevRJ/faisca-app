import { api } from '../../lib/api';
import { normalizeSensitiveReason } from '../external-videos/external-video';

export type AttachmentTarget = 'thought' | 'tension';
export type AttachmentDraft = {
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
  state: 'UPLOADING' | 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
};

export const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;
export const ATTACHMENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export function attachmentPath(target: AttachmentTarget, id: string, patientId?: string) {
  return (patientId ? `/therapist/patients/${patientId}` : '') +
    `/${target === 'thought' ? 'thought-records' : 'tension-episodes'}/${id}/attachment`;
}

export async function getAttachment(path: string, signal?: AbortSignal) {
  return (await api.get<AttachmentStatus | null>(path, { signal })).data;
}

export async function uploadAttachment(path: string, draft: AttachmentDraft) {
  const headers: Record<string, string> = {
    'Content-Type': draft.file.type,
    'X-Attachment-Caption': encodeURIComponent(draft.caption.trim()),
    'X-Attachment-Sensitive': draft.sensitive ? 'true' : 'false',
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

export async function removeAttachment(path: string) {
  await api.delete(path);
}

// O registro já está salvo. Uma falha no anexo não deve causar a repetição do registro.
export async function attachmentNotice(target: AttachmentTarget, id: string, draft: AttachmentDraft | null, notice: string) {
  if (!draft) return { notice, complete: true, detail: undefined };
  try {
    await uploadAttachment(attachmentPath(target, id), draft);
    const detail = draft.file.type === 'image/gif' ? 'Estamos preparando o GIF.' : 'Imagem anexada.';
    return { notice: `${notice} ${detail}`, complete: true, detail };
  } catch {
    return { notice: notice + ' Não foi possível anexar o arquivo. Você pode tentar novamente no cartão deste registro.', complete: false, detail: undefined };
  }
}
