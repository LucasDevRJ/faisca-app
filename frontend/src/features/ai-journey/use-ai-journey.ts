import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  generateAiJourney,
  getAiJourney,
  getTherapistPatientJourney,
  setAiJourneyConsent,
  setAiJourneyShare,
} from './ai-journey-api';

export const AI_JOURNEY_QUERY_KEY = ['ai-journey'] as const;

export function useAiJourney(enabled: boolean) {
  return useQuery({
    queryKey: AI_JOURNEY_QUERY_KEY,
    queryFn: getAiJourney,
    enabled,
  });
}

export function useSetAiJourneyConsent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: setAiJourneyConsent,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AI_JOURNEY_QUERY_KEY });
    },
  });
}

export function useSetAiJourneyShare() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ linkId, shared }: { linkId: string; shared: boolean }) => setAiJourneyShare(linkId, shared),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AI_JOURNEY_QUERY_KEY });
    },
  });
}

export function useGenerateAiJourney() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: generateAiJourney,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AI_JOURNEY_QUERY_KEY });
    },
  });
}

export function useTherapistPatientJourney(patientId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['therapist-ai-journey', patientId] as const,
    queryFn: () => getTherapistPatientJourney(patientId),
    enabled,
  });
}
