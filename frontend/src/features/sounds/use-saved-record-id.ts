import { useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';

export type SavedRecordPageState = { notice?: string; savedId?: string; savedDetail?: string } | null;

// Uma confirmação vale só para a navegação que acabou de acontecer. Voltar, avançar ou
// recarregar pode restaurar o state do histórico, mas não deve repetir a confirmação.
export function useSavedRecordId() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const initialId = navigationType === 'PUSH' ? (location.state as SavedRecordPageState)?.savedId ?? null : null;
  const [feedback, setFeedback] = useState({ key: location.key, id: initialId });

  if (feedback.key !== location.key) {
    setFeedback({ key: location.key, id: initialId });
  }

  return [
    feedback.key === location.key ? feedback.id : initialId,
    (id: string | null) => setFeedback({ key: location.key, id }),
  ] as const;
}
