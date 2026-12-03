import { skipToken, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApiError } from '../auth/auth-api';
import {
  deleteTherapistTeamConversation,
  fetchTeamConversationDetail,
  fetchTeamConversations,
  fetchTherapistTeamConversation,
  fetchTherapistTeamConversationUnread,
  replyTeamConversation,
  sendTherapistTeamMessage,
  type TeamMessageTopic,
} from './team-conversations-api';

export const THERAPIST_TEAM_CONVERSATION_KEY = ['team-conversation', 'therapist'] as const;
export const THERAPIST_TEAM_UNREAD_KEY = ['team-conversation', 'therapist', 'unread'] as const;
export const TEAM_CONVERSATIONS_KEY = ['team-conversations', 'inbox'] as const;
export const teamConversationDetailKey = (id: string) => ['team-conversations', 'detail', id] as const;

function retryUnlessForbidden(failureCount: number, error: unknown) {
  const status = getApiError(error).status;
  return status !== 403 && status !== 401 && status !== 404 && failureCount < 1;
}

// ——— Profissional ———

export function useTherapistTeamConversationUnread(enabled: boolean) {
  return useQuery({
    queryKey: THERAPIST_TEAM_UNREAD_KEY,
    queryFn: enabled ? ({ signal }) => fetchTherapistTeamConversationUnread(signal) : skipToken,
    retry: retryUnlessForbidden,
  });
}

export function useTherapistTeamConversation(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: THERAPIST_TEAM_CONVERSATION_KEY,
    initialPageParam: undefined as string | undefined,
    queryFn: enabled
      ? ({ pageParam, signal }) => fetchTherapistTeamConversation(pageParam, signal)
      : skipToken,
    getNextPageParam: (last) => last.next ?? undefined,
    retry: retryUnlessForbidden,
    gcTime: 0,
    refetchInterval: enabled ? 20_000 : false,
  });
}

export function useSendTherapistTeamMessage() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (input: { topic: TeamMessageTopic; body: string }) => sendTherapistTeamMessage(input),
    gcTime: 0,
    onSettled: () => {
      void cache.invalidateQueries({ queryKey: THERAPIST_TEAM_CONVERSATION_KEY });
      void cache.invalidateQueries({ queryKey: THERAPIST_TEAM_UNREAD_KEY });
    },
  });
}

export function useDeleteTherapistTeamConversation() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: deleteTherapistTeamConversation,
    gcTime: 0,
    onSettled: () => {
      void cache.invalidateQueries({ queryKey: THERAPIST_TEAM_CONVERSATION_KEY });
      void cache.invalidateQueries({ queryKey: THERAPIST_TEAM_UNREAD_KEY });
    },
  });
}

// ——— Equipe ———

export function useTeamConversations(enabled: boolean) {
  return useQuery({
    queryKey: TEAM_CONVERSATIONS_KEY,
    queryFn: enabled ? ({ signal }) => fetchTeamConversations(signal) : skipToken,
    retry: retryUnlessForbidden,
    gcTime: 0,
    refetchInterval: enabled ? 20_000 : false,
  });
}

export function useTeamConversationDetail(conversationId: string | undefined, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: conversationId ? teamConversationDetailKey(conversationId) : ['team-conversations', 'detail', 'none'],
    initialPageParam: undefined as string | undefined,
    queryFn:
      enabled && conversationId
        ? ({ pageParam, signal }) => fetchTeamConversationDetail(conversationId, pageParam, signal)
        : skipToken,
    getNextPageParam: (last) => last.next ?? undefined,
    retry: retryUnlessForbidden,
    gcTime: 0,
    refetchInterval: enabled && conversationId ? 20_000 : false,
  });
}

export function useReplyTeamConversation(conversationId: string) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (input: { body: string; topic?: TeamMessageTopic }) => replyTeamConversation(conversationId, input),
    gcTime: 0,
    onSettled: () => {
      void cache.invalidateQueries({ queryKey: teamConversationDetailKey(conversationId) });
      void cache.invalidateQueries({ queryKey: TEAM_CONVERSATIONS_KEY });
    },
  });
}
