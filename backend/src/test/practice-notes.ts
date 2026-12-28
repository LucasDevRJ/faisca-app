import request from 'supertest';
import { afterEach, beforeEach, vi } from 'vitest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import type { ProfessionalKind } from '../generated/prisma/client.js';
import { createDetachedRunner } from '../lib/background.js';
import { dateOnlyToDate, todayInAppZone } from '../lib/dates.js';
import { parseKeyRing } from '../lib/encrypted-text.js';
import { prisma } from '../lib/prisma.js';
import { sealNote } from '../modules/practice/practice-notes-crypto.js';
import { createConfirmedUser, resetDatabase } from './db.js';
import { FakeMailer } from './fake-mailer.js';

// Contas, fichas e registros de sessão para os testes do Consultório. Só dados e chaves fictícios (regra 5).
export const PSYCHOLOGIST = 'psicologa-registros@faisca.test';
export const COLLEAGUE = 'colega-registros@faisca.test';
export const CLOSED = 'psicologa-sem-registros@faisca.test';
export const PSYCHIATRIST = 'psiquiatra-registros@faisca.test';
export const PATIENT = 'paciente-registros@faisca.test';
export const OUTSIDE = 'fora-do-piloto-registros@faisca.test';
export const KEY_A = 'a1'.repeat(32);
export const KEY_B = 'b2'.repeat(32);
export const DAY = 86_400_000;
export const TEXT = 'Relato fictício da sessão: ação, coração e respiração.\nSegunda linha.';
export const UNKNOWN_ID = '0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b';
export const PASSWORD = 'senha-ficticia-123';
export const WRONG_PASSWORD = 'senha-errada-456';
export const ACCESS = '/practice/notes-access';

const configured = {
  PRACTICE_ACCESS_EMAILS: env.PRACTICE_ACCESS_EMAILS,
  PRACTICE_NOTES_EMAILS: env.PRACTICE_NOTES_EMAILS,
  PRACTICE_NOTES_KEYS: env.PRACTICE_NOTES_KEYS,
};
export let app: ReturnType<typeof createApp>;
export let mailer: FakeMailer;
let runner: ReturnType<typeof createDetachedRunner>;
// Os e-mails saem depois da resposta, como em produção.
export const emailsDone = () => runner.idle(5000);

// Banco limpo, app novo e as listas de quem entra, antes de cada teste do arquivo.
export function usePracticeNotes() {
  beforeEach(async () => {
    await resetDatabase();
    env.PRACTICE_ACCESS_EMAILS = [PSYCHOLOGIST, COLLEAGUE, CLOSED, PSYCHIATRIST, PATIENT].join(',');
    // A psiquiatra, a paciente e quem está fora do piloto entram na lista de propósito: ela sozinha não abre nada.
    env.PRACTICE_NOTES_EMAILS = ` ${PSYCHOLOGIST.toUpperCase()} , ${[COLLEAGUE, PSYCHIATRIST, PATIENT, OUTSIDE].join(',')}`;
    env.PRACTICE_NOTES_KEYS = KEY_A;
    mailer = new FakeMailer();
    runner = createDetachedRunner();
    app = createApp({ mailer, runAfterResponse: runner.run });
  });

  afterEach(async () => {
    await emailsDone();
    Object.assign(env, configured);
    vi.restoreAllMocks();
  });
}

export async function newDevice(id: string, email: string, { twoFactor = true, password = PASSWORD } = {}) {
  // A verificação em duas etapas é testada no módulo de autenticação; aqui só o estado da conta.
  await prisma.user.update({ where: { id }, data: { twoFactorEmail: false } });
  const agent = request.agent(app);
  await agent.post('/auth/login').send({ email, password }).expect(200);
  if (twoFactor) await prisma.user.update({ where: { id }, data: { twoFactorEmail: true } });
  return { agent, id, email };
}
export type Account = Awaited<ReturnType<typeof newDevice>>;

export async function signIn(email: string, professionalKind?: ProfessionalKind, twoFactor = true) {
  const { id } = await createConfirmedUser({ email, patient: !professionalKind, therapist: !!professionalKind, professionalKind });
  return newDevice(id, email, { twoFactor });
}

export const unlock = ({ agent }: Account, password = PASSWORD) => agent.post(ACCESS).send({ password });

// Já no Consultório, mas sem ter digitado a senha de novo.
export async function invited(email = PSYCHOLOGIST, kind: ProfessionalKind = 'PSICOLOGIA') {
  const account = await signIn(email, kind);
  const { body } = await account.agent.get('/practice/privacy').expect(200);
  await account.agent.put('/practice/privacy').send({ version: body.version, accepted: true }).expect(204);
  return account;
}

export async function professional(email = PSYCHOLOGIST, kind: ProfessionalKind = 'PSICOLOGIA') {
  const account = await invited(email, kind);
  // Quem tem a área começa com os registros abertos (DEC-196). Para as outras, a senha certa não abre nada.
  const hasArea = kind === 'PSICOLOGIA' && env.PRACTICE_NOTES_EMAILS.toLowerCase().includes(email);
  await unlock(account).expect(hasArea ? 200 : 403);
  return account;
}

export async function ficha(owner: Account, name = 'Ficha Fictícia') {
  const { body } = await owner.agent.post('/practice/patients').send({ name }).expect(201);
  return body.id as string;
}

// A agenda só aceita horários futuros; as consultas já realizadas entram direto no banco.
export async function consultation(practicePatientId: string, daysAgo: number, extra: { cancelledAt?: Date } = {}) {
  const startsAt = new Date(Date.now() - daysAgo * DAY);
  const { id } = await prisma.practiceConsultation.create({
    data: { practicePatientId, startsAt, endsAt: new Date(startsAt.getTime() + 50 * 60_000), ...extra },
  });
  return { id, startsAt, date: todayInAppZone(startsAt) };
}

export type Note = {
  id: string; version: number; revision: number; status: string; kind: string; occurredOn: string; text: string | null;
  consultation: { id: string; startsAt: string } | null; createdAt: string; finalizedAt: string | null; voidedAt: string | null;
};
export const today = () => todayInAppZone();
export const input = (extra: object = {}) => ({ kind: 'EVOLUCAO', text: TEXT, occurredOn: today(), ...extra });

export async function draft(owner: Account, practicePatientId: string, extra: object = {}) {
  const { body } = await owner.agent.post(`/practice/patients/${practicePatientId}/notes`).send(input(extra)).expect(201);
  return body as Note;
}

export async function finalNote(owner: Account, practicePatientId: string, extra: object = {}) {
  const note = await draft(owner, practicePatientId);
  const { body } = await owner.agent.put(`/practice/notes/${note.id}`)
    .send(input({ revision: note.revision, finalize: true, ...extra })).expect(200);
  return body as Note;
}

export async function list(owner: Account, practicePatientId: string, before?: string) {
  const { body } = await owner.agent.get(`/practice/patients/${practicePatientId}/notes`).query(before ? { before } : {}).expect(200);
  return body as { notes: Note[]; next: string | null };
}

export const stored = () => prisma.practiceNote.findMany({ orderBy: [{ noteId: 'asc' }, { version: 'asc' }] });
export const keyId = (key: string) => parseKeyRing(key).active.id;

// Vários rascunhos de uma vez, direto no banco: pela API seriam dezenas de pedidos.
export async function bulkDrafts(owner: Account, practicePatientId: string, total: number, extra: (index: number) => object = () => ({})) {
  const ring = parseKeyRing(KEY_A);
  await prisma.practiceNote.createMany({
    data: Array.from({ length: total }, (_, index) => {
      const note = { noteId: crypto.randomUUID(), version: 1, practicePatientId, kind: 'EVOLUCAO' as const, finalizedAt: null };
      const content = sealNote(ring, { professionalId: owner.id, ...note }, `Registro ${index}`);
      return { ...note, content, occurredOn: dateOnlyToDate(today()), ...extra(index) };
    }),
  });
}

type Agent = Pick<request.Agent, 'get' | 'post' | 'put' | 'delete'>;

// Ler e baixar: também para quem perdeu o convite (DEC-201).
export function readRoutes(agent: Agent, practicePatientId: string, noteId: string) {
  return [
    agent.get(`/practice/patients/${practicePatientId}/notes`),
    agent.get(`/practice/patients/${practicePatientId}/notes/summary`),
    agent.post(`/practice/patients/${practicePatientId}/notes/pdf`).send({ type: 'COMPLETE', password: PASSWORD }),
    agent.get(`/practice/notes/${noteId}`),
  ];
}

export function writeRoutes(agent: Agent, practicePatientId: string, noteId: string) {
  return [
    agent.post(`/practice/patients/${practicePatientId}/notes`).send(input()),
    agent.put(`/practice/notes/${noteId}`).send(input({ revision: 1 })),
    agent.delete(`/practice/notes/${noteId}`).query({ revision: 1 }),
    agent.post(`/practice/notes/${noteId}/corrections`).send(input({ version: 1 })),
    agent.put(`/practice/notes/${noteId}/void`).send({ version: 1 }),
  ];
}

// Todas as rotas de uma ficha ou de um registro, para conferir a mesma recusa em cada uma.
export const everyRoute = (agent: Agent, practicePatientId: string, noteId: string) =>
  [...readRoutes(agent, practicePatientId, noteId), ...writeRoutes(agent, practicePatientId, noteId)];

// As fichas com registros da própria conta: sem ficha no endereço.
export const notePatients = (agent: Agent) => agent.get('/practice/notes/patients');
