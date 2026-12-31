import { isAxiosError } from 'axios';
import { SHOWN_PRIVACY_VERSION } from './privacy-version';
import { api } from '../../lib/api';
import type { AccessibilitySettings } from '../profile/accessibility';
import type { Palette } from '../profile/palettes';
import type { TwoFactorLoginStep } from './two-factor-api';

// Chamadas às rotas /auth da API (DEC-025). A sessão fica no cookie httpOnly:
// o front nunca vê nem guarda o token.

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  profiles: { patient: boolean; therapist: boolean };
  professionalKind?: 'PSICOLOGIA' | 'PSIQUIATRIA' | null;
  // Aceitou a versão atual do aviso de privacidade? Serve para a faixa "o aviso mudou".
  privacyUpToDate: boolean;
  // Áreas liberadas pela versão aceita (DEC-042). Sem a delas, o Registro de Pensamentos e os
  // Episódios de tensão ficam bloqueados; o resto do app funciona.
  privacyAreas: {
    thoughtRecords: boolean;
    tensionEpisodes: boolean;
    appointmentSchedule: boolean;
    actions: boolean;
    actionPhotos: boolean;
    actionVideos?: boolean;
    aboutMe: boolean;
    // Meus Planos (DEC-094, DEC-095).
    plans: boolean;
    // Fotos das atividades (DEC-103, DEC-104).
    activityPhotos: boolean;
    activityVideos?: boolean;
    recordAttachments?: boolean;
    activityAttachmentMetadata?: boolean;
    // Tarefas (DEC-106).
    tasks: boolean;
    // Sono e humor e o Remédio do dia (DEC-107, DEC-108).
    sleepMood: boolean;
    medication: boolean;
    community: boolean;
    // Remédios e o que sinto (DEC-114, DEC-115).
    medications: boolean;
    // Ver quando a profissional leu (DEC-117, DEC-118).
    readReceipts: boolean;
    messages: boolean;
    // Conversa dentro do app entre profissional e equipe do Faísca (DEC-156).
    teamSupport?: boolean;
    // Síntese do período com IA (DEC-152, DEC-158): só vem com a funcionalidade ligada.
    aiSynthesis?: boolean;
    // Minha jornada com IA (DEC-173) e compartilhamento opcional com a psicóloga (DEC-174).
    aiJourney?: boolean;
    aiJourneyShare?: boolean;
  };
  // Novidade que a pessoa ainda não viu, para o card de Novidades; null quando não há (DEC-054).
  pendingAnnouncement: string | null;
  // Paleta de cores da conta (DEC-063); sem escolha, a Sálvia.
  palette: Palette;
  // Ajustes de acessibilidade da conta (DEC-076); desligados por padrão.
  accessibility?: AccessibilitySettings;
  // Aviso de login novo por e-mail e push (DEC-091); ligado por padrão.
  loginAlert?: boolean;
  // Avisos de novidades importantes por e-mail (DEC-119); separado dos avisos de conta.
  announcementEmails?: boolean;
  // Dicas discretas de recursos do app desligadas em Conta (DEC-163, issue #153).
  tipsDisabled?: boolean;
  // Conta autorizada da equipe com 2FA ativo para o mural da equipe (DEC-155).
  isTeamSupport?: boolean;
  // Conta autorizada com 2FA ativo para a revisão da plataforma (DEC-113).
  isCommunityModerator?: boolean;
  isPracticeInvited?: boolean;
  // Em quantas fichas do Consultório ela tem registros de sessão, mesmo sem o convite (DEC-201).
  practiceNotePatients?: number;
};

export type SignupInput = {
  name: string;
  email: string;
  password: string;
  profiles: { patient: boolean; therapist: boolean };
  // Tipo de profissional, com o perfil de terapeuta (DEC-097); sem ele, psicóloga.
  professionalKind?: 'PSICOLOGIA' | 'PSIQUIATRIA';
  // Consentimento com o aviso de privacidade (DEC-036): a API recusa o cadastro sem ele.
  acceptPrivacy: true;
  // Cadastro aberto pelo link de convite: o vínculo nasce quando o e-mail for confirmado (DEC-031).
  inviteToken?: string;
};

export type ApiErrorInfo = {
  status: number | null;
  code: string;
  message: string;
  // Erros de validação por campo (VALIDATION_ERROR), no formato { email: 'mensagem' }.
  fields: Record<string, string>;
};

const GENERIC_MESSAGE = 'Não conseguimos falar com o Faísca agora. Confira sua conexão e tente de novo.';

// Traduz qualquer erro de chamada à API para um formato único, com texto pronto para a tela.
export function getApiError(error: unknown): ApiErrorInfo {
  if (isAxiosError(error) && error.response) {
    const body = error.response.data as
      | { error?: { code?: string; message?: string; issues?: { path: string; message: string }[] } }
      | undefined;
    const fields: Record<string, string> = {};
    for (const issue of body?.error?.issues ?? []) {
      fields[issue.path] ??= issue.message;
    }
    return {
      status: error.response.status,
      code: body?.error?.code ?? 'UNKNOWN',
      message: body?.error?.message ?? GENERIC_MESSAGE,
      fields,
    };
  }
  return { status: null, code: 'NETWORK_ERROR', message: GENERIC_MESSAGE, fields: {} };
}

// 401 aqui não é erro: só quer dizer que ninguém entrou ainda.
export async function fetchSession(
  config: { signal?: AbortSignal; timeout?: number } = {},
): Promise<SessionUser | null> {
  try {
    const { data } = await api.get<{ user: SessionUser }>('/auth/me', config);
    return data.user;
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) return null;
    throw error;
  }
}

// Com a verificação em duas etapas ligada, a senha certa não abre a sessão: a API devolve o passo
// do código (DEC-092).
export type LoginResult = { user: SessionUser } | { twoFactor: TwoFactorLoginStep };

export async function login(input: { email: string; password: string }): Promise<LoginResult> {
  const { data } = await api.post<LoginResult>('/auth/login', input);
  return data;
}

// Encerra a sessão deste aparelho e diz se ela terminou mesmo (DEC-198). Sem a confirmação da API, por
// falta de rede, demora ou erro, pergunta se ainda há sessão: a saída pode ter valido no servidor.
// Com a confirmação, pergunta também: um pedido que já estava a caminho pode renovar o cookie logo depois
// de ele ser apagado, e aí é preciso sair de novo.
export async function logout({
  signal,
  stillLeaving = () => true,
}: { signal?: AbortSignal; stillLeaving?: () => boolean } = {}): Promise<boolean> {
  // Outra aba pode ter resolvido a saída, e outra pessoa, entrado: aí não repete o pedido.
  for (let round = 0; round < 3 && (round === 0 || stillLeaving()); round += 1) {
    const confirmed = await api
      .post('/auth/logout', undefined, { signal, timeout: 8_000 })
      .then(({ status }) => status === 204, () => false);
    const session = await fetchSession({ signal, timeout: 4_000 }).catch(() => undefined);
    if (session === null) return true;
    // A API apagou o cookie, e a rede caiu antes da pergunta.
    if (confirmed && session === undefined) return true;
    if (!confirmed) return false;
  }
  return false;
}

// Pede a senha de novo (DEC-035). A conta apagada é sempre a da sessão.
// practiceNotesKept confirma que ela guardou os registros de sessão do Consultório (DEC-201).
export async function deleteAccount(input: { password: string; practiceNotesKept?: true }): Promise<void> {
  await api.post('/auth/delete-account', input);
}

// "Sair de todos os aparelhos" e "Trocar senha" (DEC-085).
export async function logoutAll(password: string): Promise<void> {
  await api.post('/auth/logout-all', { password });
}

export type ChangePasswordInput = { currentPassword: string; newPassword: string };

// Ligar ou desligar o aviso de login novo (DEC-091). Devolve a conta atualizada.
export async function setLoginAlert(enabled: boolean): Promise<SessionUser> {
  const { data } = await api.put<{ user: SessionUser }>('/auth/login-alert', { enabled });
  return data.user;
}

export async function changePassword(input: ChangePasswordInput): Promise<void> {
  await api.post('/auth/change-password', input);
}

// Com a versão do aviso que este app mostra (DEC-105).
export async function signup(input: SignupInput): Promise<void> {
  await api.post('/auth/signup', { ...input, privacyVersion: SHOWN_PRIVACY_VERSION });
}

// A senha do cadastro que gerou o link (DEC-072).
export async function confirmEmail(input: { token: string; password: string }): Promise<void> {
  await api.post('/auth/confirm-email', input);
}

export async function resendConfirmation(email: string): Promise<void> {
  await api.post('/auth/resend-confirmation', { email });
}

// Ativa o perfil que não foi escolhido no cadastro (SPEC, "Contas e perfis").
export async function addProfile(profile: 'patient' | 'therapist'): Promise<SessionUser> {
  const { data } = await api.post<{ user: SessionUser }>('/auth/profiles', { profile });
  return data.user;
}

// Novo aceite do aviso de privacidade (DEC-039), com o mesmo consentimento explícito do cadastro.
export async function acceptPrivacy(): Promise<SessionUser> {
  const { data } = await api.post<{ user: SessionUser }>('/auth/accept-privacy', {
    acceptPrivacy: true,
    // A versão que este app mostra (DEC-105): o servidor recusa outra.
    privacyVersion: SHOWN_PRIVACY_VERSION,
  });
  return data.user;
}

// Card de Novidades: a pessoa tocou em "Entendi" (DEC-054). A resposta traz a sessão atualizada.
export async function markAnnouncementSeen(announcement: string): Promise<SessionUser> {
  const { data } = await api.post<{ user: SessionUser }>('/auth/announcement-seen', { announcement });
  return data.user;
}

export async function setAnnouncementEmails(enabled: boolean): Promise<SessionUser> {
  const { data } = await api.put<{ user: SessionUser }>('/auth/announcement-emails', { enabled });
  return data.user;
}

export async function forgotPassword(email: string): Promise<void> {
  await api.post('/auth/forgot-password', { email });
}

export async function resetPassword(input: { token: string; password: string }): Promise<void> {
  await api.post('/auth/reset-password', input);
}
