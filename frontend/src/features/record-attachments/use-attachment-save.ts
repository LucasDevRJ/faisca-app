import { useEffect, useRef, useState } from 'react';
import { attachmentNotice, type AttachmentDraft, type AttachmentTarget } from './record-attachments-api';

// O registro está salvo ao enviar o anexo. Se a pessoa confirmar que quer sair durante o
// envio, a resposta não deve levá-la de volta à página que abandonou.
export function useAttachmentSave<T extends { id: string }>(target: AttachmentTarget, done: (record: T, notice: string, complete: boolean, detail?: string) => void) {
  const active = useRef(false);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  async function finish(record: T, draft: AttachmentDraft[], notice: string, recordComplete = true) {
    if (!active.current) return;
    if (!draft.length) {
      done(record, notice, recordComplete);
      return;
    }
    setUploading(true);
    const result = await attachmentNotice(target, record.id, draft, notice);
    if (active.current) {
      setUploading(false);
      done(record, result.notice, recordComplete && result.complete, result.detail);
    }
  }
  return { uploading, finish };
}
