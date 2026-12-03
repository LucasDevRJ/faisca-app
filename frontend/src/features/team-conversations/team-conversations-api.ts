import { api } from '../../lib/api';
import { getApiError } from '../auth/auth-api';
import { formatDateTime } from '../links/link-format';

// Conversa dentro do app entre profissional e equipe do Faísca (DEC-156, #183/#410).

export const TEAM_MESSAGE_MAX = 2000;

export type TeamMessageTopic = 'SUGESTAO' | 'PROBLEMA' | 'DUVIDA' | 'REVISAO_TEXTOS';

export const TEAM_MESSAGE_TOPICS: Record<TeamMessageTopic, string> = {
  SUGESTAO: 'Sugestão',
  PROBLEMA: 'Problema',
  DUVIDA: 'Dúvida',
  REVISAO_TEXTOS: 'Revisão de textos',
};

export const TEAM_TOPIC_LIST: ReadonlyArray<{ topic: TeamMessageTopic; label: string }> = [
  { topic: 'SUGESTAO', label: TEAM_MESSAGE_TOPICS.SUGESTAO },
  { topic: 'PROBLEMA', label: TEAM_MESSAGE_TOPICS.PROBLEMA },
  { topic: 'DUVIDA', label: TEAM_MESSAGE_TOPICS.DUVIDA },
  { topic: 'REVISAO_TEXTOS', label: TEAM_MESSAGE_TOPICS.REVISAO_TEXTOS },
];

export type TeamMessage = {
  id: string;
  mine: boolean;
  senderRole: 'THERAPIST' | 'TEAM';
  topic: TeamMessageTopic;
  body: string;
  createdAt: string;
};

export type TherapistTeamConversationPage = {
  conversationId: string | null;
  messages: TeamMessage[];
  next: string | null;
  unread: boolean;
  lastTopic: TeamMessageTopic | null;
};

export type TeamConversationTherapist = {
  name: string;
  email: string;
  professionalKind: 'PSICOLOGIA' | 'PSIQUIATRIA' | null;
};

export type TeamConversationSummary = {
  id: string;
  therapist: TeamConversationTherapist;
  unread: boolean;
  lastTopic: TeamMessageTopic | null;
  lastMessage: {
    preview: string;
    mine: boolean;
    createdAt: string;
  } | null;
  updatedAt: string;
};

export type TeamConversationDetailPage = {
  conversation: {
    id: string;
    therapist: TeamConversationTherapist;
    unread: boolean;
    lastTopic: TeamMessageTopic | null;
  };
  messages: TeamMessage[];
  next: string | null;
};

// ——— Profissional ———

export async function fetchTherapistTeamConversation(
  before?: string,
  signal?: AbortSignal,
): Promise<TherapistTeamConversationPage> {
  const { data } = await api.get<TherapistTeamConversationPage>('/therapist/team-conversation', {
    params: before ? { before } : undefined,
    signal,
  });
  return data;
}

export async function fetchTherapistTeamConversationUnread(signal?: AbortSignal): Promise<boolean> {
  const { data } = await api.get<{ unread: boolean }>('/therapist/team-conversation/unread', { signal });
  return data.unread;
}

export async function sendTherapistTeamMessage(input: {
  topic: TeamMessageTopic;
  body: string;
}): Promise<{ conversationId: string; message: TeamMessage }> {
  const { data } = await api.post<{ conversationId: string; message: TeamMessage }>(
    '/therapist/team-conversation/messages',
    input,
  );
  return data;
}

export async function markTherapistTeamConversationSeen(lastMessageId: string): Promise<void> {
  await api.put('/therapist/team-conversation/seen', { lastMessageId });
}

export async function deleteTherapistTeamConversation(): Promise<void> {
  await api.delete('/therapist/team-conversation');
}

// ——— Equipe ———

export async function fetchTeamConversations(signal?: AbortSignal): Promise<TeamConversationSummary[]> {
  const { data } = await api.get<{ conversations: TeamConversationSummary[] }>('/team/conversations', { signal });
  return data.conversations;
}

export async function fetchTeamConversationDetail(
  conversationId: string,
  before?: string,
  signal?: AbortSignal,
): Promise<TeamConversationDetailPage> {
  const { data } = await api.get<TeamConversationDetailPage>(`/team/conversations/${conversationId}`, {
    params: before ? { before } : undefined,
    signal,
  });
  return data;
}

export async function replyTeamConversation(
  conversationId: string,
  input: { body: string; topic?: TeamMessageTopic },
): Promise<{ conversationId: string; message: TeamMessage }> {
  const { data } = await api.post<{ conversationId: string; message: TeamMessage }>(
    `/team/conversations/${conversationId}/messages`,
    input,
  );
  return data;
}

export async function markTeamConversationSeen(conversationId: string, lastMessageId: string): Promise<void> {
  await api.put(`/team/conversations/${conversationId}/seen`, { lastMessageId });
}

// ——— Auxiliares ———

export function teamMessageBodyError(body: string): string | undefined {
  const trimmed = body.trim();
  if (!trimmed) return 'Escreva sua mensagem antes de enviar.';
  if (trimmed.length > TEAM_MESSAGE_MAX) return `A mensagem pode ter até ${TEAM_MESSAGE_MAX} caracteres.`;
  return undefined;
}

export function teamConversationApiMessage(error: unknown): string {
  const info = getApiError(error);
  if (info.status === 429) return 'Você enviou várias mensagens seguidas. Tente de novo daqui a pouco.';
  return info.message;
}

export function professionalKindLabel(kind: 'PSICOLOGIA' | 'PSIQUIATRIA' | null): string {
  if (kind === 'PSIQUIATRIA') return 'Psiquiatra';
  if (kind === 'PSICOLOGIA') return 'Psicóloga';
  return 'Profissional';
}

// Formata a conversa em ordem cronológica para cópia em .txt no aparelho da profissional.
export function formatConversationTxt(messagesNewestFirst: TeamMessage[]): string {
  const chronological = [...messagesNewestFirst].reverse();
  const header = [
    'Faísca — Conversa com a equipe',
    '========================================',
    '',
  ];
  const entries = chronological.map((msg) => {
    const sender = msg.senderRole === 'THERAPIST' ? 'Você' : 'Equipe do Faísca';
    const topic = TEAM_MESSAGE_TOPICS[msg.topic];
    const when = formatDateTime(msg.createdAt);
    return `[${when}] ${sender} (${topic})\n${msg.body}\n`;
  });
  return [...header, ...entries].join('\n');
}
