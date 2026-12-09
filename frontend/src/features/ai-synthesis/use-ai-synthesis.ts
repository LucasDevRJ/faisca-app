import { skipToken, useQuery } from '@tanstack/react-query';
import { getApiError } from '../auth/auth-api';
import { THERAPIST_KEY } from '../therapist/use-therapist';
import { fetchOwnSyntheses, fetchSyntheses } from './ai-synthesis-api';

export const OWN_SYNTHESES_KEY = ['ai-synthesis', 'own'] as const;

// 403 é resposta definitiva (o paciente desligou ou o vínculo acabou): tentar de novo não adianta.
function retryUnlessForbidden(failureCount: number, error: unknown) {
  return getApiError(error).status !== 403 && failureCount < 1;
}

// Só pergunta com a síntese liberada na lista de pacientes (DEC-157): sem ela, a resposta seria um
// 403 que conta no alerta de segurança (DEC-141).
export function usePatientSyntheses(patientId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...THERAPIST_KEY, patientId, 'ai-synthesis'],
    queryFn: enabled ? () => fetchSyntheses(patientId) : skipToken,
    retry: retryUnlessForbidden,
  });
}

// Versão curta para o próprio paciente (Fase 2 da #108, DEC-169).
export function useOwnSyntheses(enabled: boolean) {
  return useQuery({
    queryKey: OWN_SYNTHESES_KEY,
    queryFn: enabled ? fetchOwnSyntheses : skipToken,
    retry: retryUnlessForbidden,
  });
}
