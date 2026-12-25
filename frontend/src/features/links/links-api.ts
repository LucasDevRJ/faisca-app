import { api } from '../../lib/api';

// Chamadas às rotas de vínculo (DEC-031). /link é o lado do paciente; /links, o da terapeuta.
// Quem é quem vem sempre da sessão, nunca do front.

// O tipo de quem acompanha o paciente (DEC-097).
export type ProfessionalKind = 'PSICOLOGIA' | 'PSIQUIATRIA';

// As áreas que o paciente libera para cada profissional (DEC-097), na ordem das telas.
export const SHARED_AREAS = [
  'ACTIVITIES',
  // Fotos das atividades (DEC-103, DEC-104): logo depois das atividades, como na API.
  'ACTIVITY_PHOTOS',
  'ACTIVITY_VIDEOS',
  'THOUGHT_RECORDS',
  'THOUGHT_ATTACHMENTS',
  'TENSION_EPISODES',
  'TENSION_ATTACHMENTS',
  'ACTIONS',
  'ACTION_PHOTOS',
  'ACTION_VIDEOS',
  'ABOUT_ME',
  'APPOINTMENTS',
  'PLANS',
  'TASKS',
  // Sono e humor e o Remédio do dia (DEC-107): caixas separadas, como na API.
  'SLEEP_MOOD',
  'MEDICATION',
  // Remédios e o que sinto (DEC-114, DEC-115): caixa própria, separada da adesão.
  'MEDICATIONS',
] as const;
export type SharedArea = (typeof SHARED_AREAS)[number];

export type PatientLink = {
  id: string;
  method: 'INVITE' | 'CODE';
  createdAt: string;
  // false = o paciente ainda não viu o aviso de novo vínculo.
  seen: boolean;
  kind: ProfessionalKind;
  // O que o paciente liberou para esta profissional; vínculo novo começa vazio (DEC-097).
  sharedAreas: SharedArea[];
  // O pedido para ver quando ela leu (DEC-117, DEC-118): desligado, pedido enviado ou ativo. A recusa
  // dela nunca chega aqui: "Agora não" continua como pedido enviado.
  readReceipts: PatientReadReceipts;
  // avatarVersion: quando a foto dela mudou, ou null sem foto (DEC-061). Conselho opcional.
  therapist: { name: string; email: string; avatarVersion: string | null; councilNumber: string | null };
  // Síntese com IA (DEC-152, DEC-169): o consentimento deste vínculo e se o paciente quer ver a
  // versão curta. Só vêm com a funcionalidade ligada e com psicóloga.
  aiSynthesis?: 'ON' | 'OFF';
  aiSynthesisPatientVisible?: boolean;
};

export type PatientReadReceipts = 'OFF' | 'REQUESTED' | 'ON';
// Do lado dela: sem pedido, pedido esperando resposta, "Agora não" ou ativo (DEC-117).
export type ProfessionalReadReceipts = 'OFF' | 'PENDING' | 'NOT_NOW' | 'ON';

export type LinkStatus = {
  // Todos os vínculos ativos, a psicóloga primeiro (DEC-097).
  links: PatientLink[];
  // O primeiro da lista (telas de antes da DEC-097).
  link: PatientLink | null;
  invite: { id: string; therapistEmail: string; createdAt: string } | null;
  // O código em si não volta: o banco só guarda o hash. Aparece só na resposta de quando é gerado.
  code: { expiresAt: string } | null;
};

export type GeneratedCode = { code: string; expiresAt: string };

export type LinkedPatient = { id: string; name: string; email: string; linkedAt: string; avatarVersion: string | null };
// Na lista de pacientes: quantos registros a terapeuta ainda tem para ler (DEC-057).
// readReceipts: se o paciente pediu para ver quando ela lê, e o que ela respondeu (DEC-117).
// aiSynthesis (DEC-157): 'ON' quando a síntese com IA está liberada para ela ler; só com a
// funcionalidade ligada e com psicóloga. A tela só pede a síntese com 'ON'.
export type ListedPatient = LinkedPatient & {
  unreadCount: number;
  readReceipts: ProfessionalReadReceipts;
  aiSynthesis?: 'ON' | 'OFF';
  aiJourneyShared?: 'ON' | 'OFF';
};

export async function fetchLinkStatus(): Promise<LinkStatus> {
  const { data } = await api.get<LinkStatus>('/link');
  return data;
}

export async function generateLinkCode(): Promise<GeneratedCode> {
  const { data } = await api.post<GeneratedCode>('/link/code');
  return data;
}

export async function createInvite(email: string): Promise<void> {
  await api.post('/link/invite', { email });
}

export async function cancelInvite(): Promise<void> {
  await api.delete('/link/invite');
}

export async function revokeLink(linkId: string): Promise<void> {
  await api.post('/link/revoke', { linkId });
}

// O que esta profissional pode ver (DEC-097). Vale na hora.
export async function setSharedAreas(linkId: string, areas: SharedArea[]): Promise<PatientLink> {
  const { data } = await api.put<{ link: PatientLink }>(`/link/${linkId}/areas`, { areas });
  return data.link;
}

// "Quero ver quando [nome] ler os meus registros" (DEC-117): o pedido, por profissional.
export async function setReadReceiptsRequested(linkId: string, requested: boolean): Promise<PatientReadReceipts> {
  const { data } = await api.put<{ readReceipts: PatientReadReceipts }>(`/link/${linkId}/read-receipts`, { requested });
  return data.readReceipts;
}

export async function markLinkSeen(): Promise<void> {
  await api.post('/link/seen');
}

export async function redeemLinkCode(code: string): Promise<LinkedPatient> {
  const { data } = await api.post<{ patient: LinkedPatient }>('/links/redeem-code', { code });
  return data.patient;
}

// professionalKind: o tipo de quem ainda não é profissional e vira ao aceitar (DEC-097).
export async function acceptInvite({
  token,
  professionalKind,
}: {
  token: string;
  professionalKind?: ProfessionalKind;
}): Promise<LinkedPatient> {
  const { data } = await api.post<{ patient: LinkedPatient }>('/links/accept-invite', { token, professionalKind });
  return data.patient;
}

export async function fetchLinkedPatients(): Promise<ListedPatient[]> {
  const { data } = await api.get<{ patients: ListedPatient[] }>('/links/patients');
  return data.patients;
}

// A resposta da profissional ao pedido (DEC-117): true ativa; false é o "Agora não" ou o desligar.
export async function setReadReceiptsShared(patientId: string, shared: boolean): Promise<ProfessionalReadReceipts> {
  const { data } = await api.put<{ readReceipts: ProfessionalReadReceipts }>(`/therapist/read-receipts/${patientId}`, {
    shared,
  });
  return data.readReceipts;
}
