import { api } from '../../lib/api';
import { getApiError } from '../auth/auth-api';

// Mural da equipe do Faísca para psicólogas e psiquiatras (DEC-155, #183/#400).
// O backend confere a sessão, o e-mail autorizado e o 2FA: o front nunca manda id de usuário.

// Limite do texto, igual ao da API (DEC-155).
export const TEAM_NOTICE_MAX = 2000;

export type TeamNotice = {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

// Do lado da profissional: o "já vi" é individual e nunca é exposto à equipe.
export type TherapistTeamNotice = TeamNotice & { seen: boolean };
export type TherapistTeamNotices = { notices: TherapistTeamNotice[]; unseenCount: number };

// ——— Equipe: publicar, editar e apagar avisos ———

export async function fetchTeamNotices(): Promise<TeamNotice[]> {
  const { data } = await api.get<{ notices: TeamNotice[] }>('/team/notices');
  return data.notices;
}

export async function createTeamNotice(body: string): Promise<TeamNotice> {
  const { data } = await api.post<{ notice: TeamNotice }>('/team/notices', { body });
  return data.notice;
}

export async function updateTeamNotice(id: string, body: string): Promise<TeamNotice> {
  const { data } = await api.patch<{ notice: TeamNotice }>(`/team/notices/${id}`, { body });
  return data.notice;
}

export async function deleteTeamNotice(id: string): Promise<void> {
  await api.delete(`/team/notices/${id}`);
}

// ——— Profissional: ler avisos da equipe e marcar como vistos ———

export async function fetchTherapistTeamNotices(): Promise<TherapistTeamNotices> {
  const { data } = await api.get<TherapistTeamNotices>('/therapist/team-notices');
  return data;
}

export async function markTeamNoticesSeen(ids: string[]): Promise<TherapistTeamNotices> {
  const { data } = await api.put<TherapistTeamNotices>('/therapist/team-notices/seen', { ids });
  return data;
}

// Editado depois de publicado? Um segundo de folga cobre a gravação.
export function wasEdited(notice: TeamNotice): boolean {
  return new Date(notice.updatedAt).getTime() - new Date(notice.createdAt).getTime() > 1000;
}

// Mesma validação da API (DEC-155): texto de 1 a 2000 caracteres, sem contar espaços das pontas.
export function teamNoticeBodyError(body: string): string | undefined {
  const trimmed = body.trim();
  if (!trimmed) return 'Escreva o aviso.';
  if (trimmed.length > TEAM_NOTICE_MAX) return `O aviso pode ter até ${TEAM_NOTICE_MAX} caracteres.`;
  return undefined;
}

// Muitas publicações seguidas (limite por hora da API): mensagem própria, sem cara de bloqueio.
export function teamNoticeApiMessage(error: unknown): string {
  const info = getApiError(error);
  if (info.status === 429) return 'Você publicou vários avisos seguidos. Tente de novo daqui a pouco.';
  return info.message;
}
