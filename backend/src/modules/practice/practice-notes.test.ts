import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { env } from '../../config/env.js';
import type { ProfessionalKind } from '../../generated/prisma/client.js';
import { addDays, dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { parseKeyRing } from '../../lib/encrypted-text.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { hashToken } from '../../lib/secure-token.js';
import { NOTES_COOKIE, SESSION_COOKIE } from '../../lib/session.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { pruneNotesAccess } from './practice-notes-access.service.js';
import { sealNote } from './practice-notes-crypto.js';
import { checkPracticeNotes, reencryptPracticeNotes, reportPracticeNoteKeys } from './practice-notes-keys.js';
import { practiceNotesPrivacyNotice, practicePrivacyNotice, versionsCovering } from './practice-privacy.js';

// Registros de sessão do Consultório (DEC-193). Só dados e chaves fictícios (regra 5).
const PSYCHOLOGIST = 'psicologa-registros@faisca.test';
const COLLEAGUE = 'colega-registros@faisca.test';
const CLOSED = 'psicologa-sem-registros@faisca.test';
const PSYCHIATRIST = 'psiquiatra-registros@faisca.test';
const PATIENT = 'paciente-registros@faisca.test';
const OUTSIDE = 'fora-do-piloto-registros@faisca.test';
const KEY_A = 'a1'.repeat(32);
const KEY_B = 'b2'.repeat(32);
const DAY = 86_400_000;
const TEXT = 'Relato fictício da sessão: ação, coração e respiração.\nSegunda linha.';
const UNKNOWN_ID = '0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b';
const PASSWORD = 'senha-ficticia-123';
const WRONG_PASSWORD = 'senha-errada-456';
const ACCESS = '/practice/notes-access';

const configured = {
  PRACTICE_ACCESS_EMAILS: env.PRACTICE_ACCESS_EMAILS,
  PRACTICE_NOTES_EMAILS: env.PRACTICE_NOTES_EMAILS,
  PRACTICE_NOTES_KEYS: env.PRACTICE_NOTES_KEYS,
};
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  await resetDatabase();
  env.PRACTICE_ACCESS_EMAILS = [PSYCHOLOGIST, COLLEAGUE, CLOSED, PSYCHIATRIST, PATIENT].join(',');
  // A psiquiatra, a paciente e quem está fora do piloto entram na lista de propósito: ela sozinha não abre nada.
  env.PRACTICE_NOTES_EMAILS = ` ${PSYCHOLOGIST.toUpperCase()} , ${[COLLEAGUE, PSYCHIATRIST, PATIENT, OUTSIDE].join(',')}`;
  env.PRACTICE_NOTES_KEYS = KEY_A;
  app = createApp({ mailer: new FakeMailer() });
});

afterEach(() => {
  Object.assign(env, configured);
  vi.restoreAllMocks();
});

async function newDevice(id: string, email: string, { twoFactor = true, password = PASSWORD } = {}) {
  // A verificação em duas etapas é testada no módulo de autenticação; aqui só o estado da conta.
  await prisma.user.update({ where: { id }, data: { twoFactorEmail: false } });
  const agent = request.agent(app);
  await agent.post('/auth/login').send({ email, password }).expect(200);
  if (twoFactor) await prisma.user.update({ where: { id }, data: { twoFactorEmail: true } });
  return { agent, id, email };
}
type Account = Awaited<ReturnType<typeof newDevice>>;

async function signIn(email: string, professionalKind?: ProfessionalKind, twoFactor = true) {
  const { id } = await createConfirmedUser({ email, patient: !professionalKind, therapist: !!professionalKind, professionalKind });
  return newDevice(id, email, { twoFactor });
}

const unlock = ({ agent }: Account, password = PASSWORD) => agent.post(ACCESS).send({ password });

// Já no Consultório, mas sem ter digitado a senha de novo.
async function invited(email = PSYCHOLOGIST, kind: ProfessionalKind = 'PSICOLOGIA') {
  const account = await signIn(email, kind);
  const { body } = await account.agent.get('/practice/privacy').expect(200);
  await account.agent.put('/practice/privacy').send({ version: body.version, accepted: true }).expect(204);
  return account;
}

async function professional(email = PSYCHOLOGIST, kind: ProfessionalKind = 'PSICOLOGIA') {
  const account = await invited(email, kind);
  // Quem tem a área começa com os registros abertos (DEC-196). Para as outras, a senha certa não abre nada.
  const hasArea = kind === 'PSICOLOGIA' && env.PRACTICE_NOTES_EMAILS.toLowerCase().includes(email);
  await unlock(account).expect(hasArea ? 200 : 403);
  return account;
}

async function ficha(owner: Account, name = 'Ficha Fictícia') {
  const { body } = await owner.agent.post('/practice/patients').send({ name }).expect(201);
  return body.id as string;
}

// A agenda só aceita horários futuros; as consultas já realizadas entram direto no banco.
async function consultation(practicePatientId: string, daysAgo: number, extra: { cancelledAt?: Date } = {}) {
  const startsAt = new Date(Date.now() - daysAgo * DAY);
  const { id } = await prisma.practiceConsultation.create({
    data: { practicePatientId, startsAt, endsAt: new Date(startsAt.getTime() + 50 * 60_000), ...extra },
  });
  return { id, startsAt, date: todayInAppZone(startsAt) };
}

type Note = {
  id: string; version: number; revision: number; status: string; kind: string; occurredOn: string; text: string | null;
  consultation: { id: string; startsAt: string } | null; createdAt: string; finalizedAt: string | null; voidedAt: string | null;
};
const today = () => todayInAppZone();
const input = (extra: object = {}) => ({ kind: 'EVOLUCAO', text: TEXT, occurredOn: today(), ...extra });

async function draft(owner: Account, practicePatientId: string, extra: object = {}) {
  const { body } = await owner.agent.post(`/practice/patients/${practicePatientId}/notes`).send(input(extra)).expect(201);
  return body as Note;
}

async function finalNote(owner: Account, practicePatientId: string, extra: object = {}) {
  const note = await draft(owner, practicePatientId);
  const { body } = await owner.agent.put(`/practice/notes/${note.id}`)
    .send(input({ revision: note.revision, finalize: true, ...extra })).expect(200);
  return body as Note;
}

async function list(owner: Account, practicePatientId: string, before?: string) {
  const { body } = await owner.agent.get(`/practice/patients/${practicePatientId}/notes`).query(before ? { before } : {}).expect(200);
  return body as { notes: Note[]; next: string | null };
}

const stored = () => prisma.practiceNote.findMany({ orderBy: [{ noteId: 'asc' }, { version: 'asc' }] });
const keyId = (key: string) => parseKeyRing(key).active.id;

// Vários rascunhos de uma vez, direto no banco: pela API seriam dezenas de pedidos.
async function bulkDrafts(owner: Account, practicePatientId: string, total: number, extra: (index: number) => object = () => ({})) {
  const ring = parseKeyRing(KEY_A);
  await prisma.practiceNote.createMany({
    data: Array.from({ length: total }, (_, index) => {
      const note = { noteId: crypto.randomUUID(), version: 1, practicePatientId, kind: 'EVOLUCAO' as const, finalizedAt: null };
      const content = sealNote(ring, { professionalId: owner.id, ...note }, `Registro ${index}`);
      return { ...note, content, occurredOn: dateOnlyToDate(today()), ...extra(index) };
    }),
  });
}

// Todas as rotas da área, para conferir a mesma recusa em cada uma.
function everyRoute(agent: Pick<request.Agent, 'get' | 'post' | 'put' | 'delete'>, practicePatientId: string, noteId: string) {
  return [
    agent.get(`/practice/patients/${practicePatientId}/notes`),
    agent.post(`/practice/patients/${practicePatientId}/notes`).send(input()),
    agent.get(`/practice/notes/${noteId}`),
    agent.put(`/practice/notes/${noteId}`).send(input({ revision: 1 })),
    agent.delete(`/practice/notes/${noteId}`).query({ revision: 1 }),
    agent.post(`/practice/notes/${noteId}/corrections`).send(input({ version: 1 })),
    agent.put(`/practice/notes/${noteId}/void`).send({ version: 1 }),
  ];
}

describe('registros de sessão: autorização (regra 1, DEC-193)', () => {
  it('sem sessão: 401 em todas as rotas', async () => {
    for (const call of everyRoute(request(app), UNKNOWN_ID, UNKNOWN_ID)) await call.expect(401);
  });

  it('paciente vinculado, fora do piloto, sem 2FA, psiquiatra e área fechada: 403 em todas, sem gravar', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const note = await draft(owner, practicePatientId);
    const before = await stored();

    const patient = await signIn(PATIENT);
    const link = await createTestLink({ therapistId: owner.id, patientId: patient.id });
    await owner.agent.put(`/practice/patients/${practicePatientId}/link`).send({ linkId: link.id }).expect(204);
    const denied = [
      patient,
      await signIn(OUTSIDE, 'PSICOLOGIA'),
      await signIn(COLLEAGUE, 'PSICOLOGIA', false),
      await professional(PSYCHIATRIST, 'PSIQUIATRIA'),
      await professional(CLOSED),
    ];
    for (const { agent } of denied) {
      for (const call of everyRoute(agent, practicePatientId, note.id)) {
        // A recusa vem da conta, e não da senha que ela não digitou (DEC-196).
        expect((await call.expect(403)).body.error.code).not.toBe('PRACTICE_NOTES_LOCKED');
      }
    }
    // A psiquiatra e a área fechada também param na própria ficha: não é só a conferência de dona.
    for (const account of denied.slice(3)) {
      const own = await ficha(account);
      const path = `/practice/patients/${own}/notes`;
      for (const call of [account.agent.get(path), account.agent.post(path).send(input())]) {
        expect((await call.expect(403)).body.error.code).toBe('FORBIDDEN');
      }
    }
    expect(await stored()).toEqual(before);
  });

  it('quem aceitou só o aviso anterior precisa ler o novo antes', async () => {
    const owner = await signIn(PSYCHOLOGIST, 'PSICOLOGIA');
    await prisma.practicePrivacyAcceptance.create({ data: { professionalId: owner.id, version: practicePrivacyNotice.version } });
    for (const call of everyRoute(owner.agent, UNKNOWN_ID, UNKNOWN_ID)) {
      expect((await call.expect(403)).body.error.code).toBe('PRACTICE_PRIVACY_REQUIRED');
    }
  });

  it('outra psicóloga com a área aberta não lê, escreve, corrige, anula nem apaga', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const open = await draft(owner, practicePatientId);
    const closed = await finalNote(owner, practicePatientId);
    const before = await stored();
    const colleague = await professional(COLLEAGUE);
    const own = await ficha(colleague);
    await draft(colleague, own, { text: 'Outro texto fictício.' });

    for (const noteId of [open.id, closed.id, UNKNOWN_ID]) {
      for (const call of everyRoute(colleague.agent, practicePatientId, noteId)) {
        const { body } = await call.expect(403);
        // O mesmo 403 para o que é de outra pessoa e para o que não existe.
        expect(body.error.code).toBe('FORBIDDEN');
        expect(JSON.stringify(body)).not.toContain('fictício');
      }
    }
    expect((await list(colleague, own)).notes.map(({ text }) => text)).toEqual(['Outro texto fictício.']);
    expect((await stored()).filter((row) => row.practicePatientId === practicePatientId)).toEqual(before);
  });

  it('a consulta precisa ser da mesma ficha, ter começado e não estar desmarcada', async () => {
    const owner = await professional();
    const [practicePatientId, otherOwn] = [await ficha(owner), await ficha(owner, 'Outra Ficha Fictícia')];
    const colleague = await professional(COLLEAGUE);
    const foreign = await consultation(await ficha(colleague), 2);
    const sibling = await consultation(otherOwn, 2);
    const future = await consultation(practicePatientId, -2);
    const cancelled = await consultation(practicePatientId, 2, { cancelledAt: new Date() });
    const path = `/practice/patients/${practicePatientId}/notes`;
    const linked = (consultationId: string) => ({ kind: 'EVOLUCAO', text: TEXT, consultationId });

    for (const id of [foreign.id, sibling.id, UNKNOWN_ID]) await owner.agent.post(path).send(linked(id)).expect(403);
    for (const { id } of [future, cancelled]) {
      const { body } = await owner.agent.post(path).send(linked(id)).expect(409);
      expect(body.error.code).toBe('PRACTICE_CONSULTATION_NOT_STARTED');
    }
    expect(await prisma.practiceNote.count()).toBe(0);

    // As mesmas regras valem ao editar o rascunho e ao corrigir.
    const note = await draft(owner, practicePatientId);
    await owner.agent.put(`/practice/notes/${note.id}`).send({ ...linked(foreign.id), revision: 1 }).expect(403);
    const closed = await finalNote(owner, practicePatientId);
    await owner.agent.post(`/practice/notes/${closed.id}/corrections`).send({ ...linked(sibling.id), version: 1 }).expect(403);
    expect((await stored()).every(({ consultationId }) => consultationId === null)).toBe(true);
    expect(await prisma.practiceNote.count()).toBe(2);
  });

  it('o corpo não escolhe dona, ficha nem estado; ids, datas e tamanhos inválidos são 400', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const { id: consultationId } = await consultation(practicePatientId, 2);
    const path = `/practice/patients/${practicePatientId}/notes`;
    const invalid = [
      input({ professionalId: owner.id }), input({ practicePatientId }), input({ finalizedAt: new Date().toISOString() }),
      input({ status: 'FINAL' }), input({ finalize: true }), input({ version: 2 }),
      input({ consultationId }), { kind: 'EVOLUCAO', text: TEXT },
      input({ kind: 'OUTRO' }), input({ text: '   ' }), input({ text: 'a'.repeat(20_001) }), input({ text: undefined }),
      input({ occurredOn: addDays(today(), 1) }), input({ occurredOn: '1949-12-31' }), input({ occurredOn: '2026-02-30' }),
    ];
    for (const body of invalid) await owner.agent.post(path).send(body).expect(400);
    await owner.agent.get(path).query({ before: 'x' }).expect(400);
    await owner.agent.get(path).query({ professionalId: owner.id }).expect(400);
    await owner.agent.get(path).query({ before: UNKNOWN_ID }).expect(400);
    await owner.agent.get('/practice/patients/nao-e-uuid/notes').expect(400);
    await owner.agent.get('/practice/notes/nao-e-uuid').expect(400);
    expect(await prisma.practiceNote.count()).toBe(0);
  });

  it('perder o convite, a área ou o 2FA fecha na próxima requisição', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    await draft(owner, practicePatientId);
    const path = `/practice/patients/${practicePatientId}/notes`;
    const notesEmails = env.PRACTICE_NOTES_EMAILS;
    const accessEmails = env.PRACTICE_ACCESS_EMAILS;

    env.PRACTICE_NOTES_EMAILS = '';
    await owner.agent.get(path).expect(403);
    env.PRACTICE_NOTES_EMAILS = notesEmails;
    env.PRACTICE_ACCESS_EMAILS = '';
    await owner.agent.get(path).expect(403);
    env.PRACTICE_ACCESS_EMAILS = accessEmails;
    await owner.agent.get(path).expect(200);
    await prisma.user.update({ where: { id: owner.id }, data: { twoFactorEmail: false } });
    await owner.agent.get(path).expect(403);
    expect(await prisma.practiceNote.count()).toBe(1);
  });
});

describe('registros de sessão: a senha de novo antes de abrir (DEC-196)', () => {
  const LOCKED = { unlocked: false, expiresInSeconds: 0 };
  const accessRoutes = (agent: Pick<request.Agent, 'get' | 'post' | 'put'>) => [
    agent.get(ACCESS), agent.post(ACCESS).send({ password: PASSWORD }), agent.put(ACCESS),
  ];
  const state = async ({ agent }: Account) => (await agent.get(ACCESS).expect(200)).body as typeof LOCKED;
  // O aviso que a tela manda quando a psicóloga toca, rola ou escreve.
  const use = async ({ agent }: Account) => (await agent.put(ACCESS).expect(200)).body as typeof LOCKED;
  const expectLocked = async (call: request.Test) =>
    expect((await call.expect(403)).body.error.code).toBe('PRACTICE_NOTES_LOCKED');
  const expectMinutesLeft = ({ unlocked, expiresInSeconds }: typeof LOCKED, minutes: number) => {
    expect(unlocked).toBe(true);
    expect(expiresInSeconds).toBeLessThanOrEqual(minutes * 60);
    expect(expiresInSeconds).toBeGreaterThan(minutes * 60 - 15);
  };
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);
  // O cookie guardado naquele aparelho, como quem o copiasse: "nome=valor".
  const cookieOf = ({ agent }: Account, name: string) =>
    agent.jar.getCookie(name, { domain: '127.0.0.1', path: '/', secure: false, script: false })?.toValueString() ?? '';
  const withCookies = (path: string, ...cookies: string[]) => request(app).get(path).set('Cookie', cookies.join('; '));

  it('sem a senha, nenhuma rota entrega nem grava texto; a ficha e a agenda continuam', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const session = await consultation(practicePatientId, 2);
    const note = await finalNote(owner, practicePatientId, { occurredOn: undefined, consultationId: session.id });
    const before = await stored();
    await owner.agent.delete(ACCESS).expect(204);

    expect(await state(owner)).toEqual(LOCKED);
    for (const call of everyRoute(owner.agent, practicePatientId, note.id)) {
      const { body } = await call.expect(403);
      expect(body.error.code).toBe('PRACTICE_NOTES_LOCKED');
      expect(JSON.stringify(body)).not.toContain('fictício');
    }
    expect(await stored()).toEqual(before);
    // Um endereço que ainda não existe também: uma rota nova ali já nasce trancada.
    for (const path of [`/practice/patients/${practicePatientId}/notes/nova`, `/practice/notes/${note.id}/nova`]) {
      await expectLocked(owner.agent.get(path));
    }
    // O que não mostra texto não depende da senha: o lembrete da agenda e a ficha.
    expect((await owner.agent.get(`/practice/patients/${practicePatientId}`).expect(200)).body.sessionNotes).toBe(true);
    const { body } = await owner.agent.get('/practice/consultations').query({ from: addDays(today(), -5), to: today() }).expect(200);
    expect(body.consultations).toEqual([expect.objectContaining({ id: session.id, noteStatus: 'FINAL' })]);

    await unlock(owner).expect(200);
    expect((await list(owner, practicePatientId)).notes.map(({ text }) => text)).toEqual([TEXT]);
  });

  it('a senha só é conferida para quem tem a área', async () => {
    for (const call of [...accessRoutes(request(app)), request(app).delete(ACCESS)]) await call.expect(401);
    const outside: [Account, string][] = [
      [await signIn(PATIENT), 'FORBIDDEN'],
      [await signIn(OUTSIDE, 'PSICOLOGIA'), 'FORBIDDEN'],
      [await signIn(COLLEAGUE, 'PSICOLOGIA', false), 'PRACTICE_TWO_FACTOR_REQUIRED'],
      [await signIn(PSYCHOLOGIST, 'PSICOLOGIA'), 'PRACTICE_PRIVACY_REQUIRED'],
    ];
    const withoutArea: [Account, string][] = [
      [await invited(PSYCHIATRIST, 'PSIQUIATRIA'), 'FORBIDDEN'],
      [await invited(CLOSED), 'FORBIDDEN'],
    ];
    for (const [{ agent, email }, code] of [...outside, ...withoutArea]) {
      for (const call of accessRoutes(agent)) expect((await call.expect(403)).body.error.code, email).toBe(code);
    }
    // Trancar também é só de quem entra no Consultório, mas não pede a área: assim fecha sempre.
    for (const [{ agent, email }, code] of outside) {
      expect((await agent.delete(ACCESS).expect(403)).body.error.code, email).toBe(code);
    }
    for (const [{ agent }] of withoutArea) await agent.delete(ACCESS).expect(204);
    expect(await prisma.practiceNotesAccess.count()).toBe(0);
  });

  it('a senha errada não abre; a certa abre com um cookie de que o banco guarda só o hash', async () => {
    const owner = await invited();
    const path = `/practice/patients/${await ficha(owner)}/notes`;
    const calls = (['debug', 'info', 'warn', 'error'] as const).map((level) => vi.spyOn(logger, level).mockImplementation(() => undefined).mock);
    for (const body of [{}, { password: '' }, { password: 'a'.repeat(201) }, { password: PASSWORD, userId: owner.id }]) {
      await owner.agent.post(ACCESS).send(body).expect(400);
    }
    const wrong = await unlock(owner, WRONG_PASSWORD).expect(400);
    expect(wrong.body.error.code).toBe('INVALID_PASSWORD');
    expect(wrong.headers['set-cookie']).toBeUndefined();
    await expectLocked(owner.agent.get(path));
    expect(await prisma.practiceNotesAccess.count()).toBe(0);

    const { body, headers } = await unlock(owner).expect(200);
    expectMinutesLeft(body, 30);
    expect(String(headers['set-cookie'])).toMatch(/^faisca_notes=[\w-]{43}; Max-Age=43200; Path=\/; Expires=[^;]+; HttpOnly; SameSite=Strict$/);
    await owner.agent.get(path).expect(200);
    const token = cookieOf(owner, NOTES_COOKIE).split('=')[1]!;
    const [row] = await prisma.practiceNotesAccess.findMany();
    expect(row!.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify([row, body])).not.toContain(token);
    await expect(prisma.practiceNotesAccess.updateMany({ data: { tokenHash: token } })).rejects.toThrow();
    // Nem a senha nem o cookie vão para o log (regra 7).
    for (const secret of [PASSWORD, WRONG_PASSWORD, token]) expect(JSON.stringify(calls.map((mock) => mock.calls))).not.toContain(secret);
  });

  it('os erros somam no mesmo limite das outras rotas que conferem a senha: 429', async () => {
    const owner = await invited();
    const other = await newDevice(owner.id, owner.email);
    for (let i = 0; i < 5; i += 1) {
      await unlock(owner, WRONG_PASSWORD).expect(400);
      await owner.agent.post('/auth/logout-all').send({ password: WRONG_PASSWORD }).expect(400);
    }
    await unlock(owner).expect(429);
    await owner.agent.post('/auth/logout-all').send({ password: PASSWORD }).expect(429);
    expect(await state(owner)).toEqual(LOCKED);
    // Quem erra num aparelho não tranca a dona no outro.
    await unlock(other).expect(200);
  });

  it('fecha depois de 30 minutos sem uso, e só o aviso da tela conta como uso', async () => {
    const owner = await professional();
    const path = `/practice/patients/${await ficha(owner)}/notes`;
    const idleFor = (minutes: number) => prisma.practiceNotesAccess.updateMany({ data: { lastUsedAt: minutesAgo(minutes) } });

    await idleFor(20);
    // O app também busca sozinho: se buscar contasse, um computador esquecido aberto nunca trancaria.
    await owner.agent.get(path).expect(200);
    await owner.agent.post(path).send(input()).expect(201);
    expectMinutesLeft(await state(owner), 10);
    expectMinutesLeft(await use(owner), 30);
    await idleFor(29);
    expectMinutesLeft(await use(owner), 30);

    await idleFor(30);
    expect(await state(owner)).toEqual(LOCKED);
    // O aviso que chega tarde não reabre: só conta à tela que fechou.
    expect(await use(owner)).toEqual(LOCKED);
    for (const call of [owner.agent.get(path), owner.agent.post(path).send(input())]) await expectLocked(call);
    expect(await prisma.practiceNote.count()).toBe(1);
    await unlock(owner).expect(200);
    await owner.agent.get(path).expect(200);
  });

  it('fecha 12 horas depois da senha, mesmo em uso', async () => {
    const owner = await professional();
    const path = `/practice/patients/${await ficha(owner)}/notes`;
    const confirmedAt = (minutes: number) => prisma.practiceNotesAccess.updateMany({ data: { confirmedAt: minutesAgo(minutes), lastUsedAt: new Date() } });
    await confirmedAt(12 * 60 - 10);
    await owner.agent.get(path).expect(200);
    expectMinutesLeft(await use(owner), 10);
    await confirmedAt(12 * 60);
    expect(await use(owner)).toEqual(LOCKED);
    await expectLocked(owner.agent.get(path));
  });

  it('vale só no aparelho que digitou a senha, mesmo com os cookies copiados', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const path = `/practice/patients/${practicePatientId}/notes`;
    const other = await newDevice(owner.id, owner.email);
    const colleague = await invited(COLLEAGUE);
    const [session, notes] = [cookieOf(owner, SESSION_COOKIE), cookieOf(owner, NOTES_COOKIE)];
    await withCookies(path, session, notes).expect(200);
    // Só o cookie da sessão, um valor inventado, e o cookie dos registros em outra sessão e em outra conta.
    await expectLocked(withCookies(path, session));
    await expectLocked(withCookies(path, session, `${NOTES_COOKIE}=valor-inventado`));
    await expectLocked(withCookies(path, cookieOf(other, SESSION_COOKIE), notes));
    await expectLocked(withCookies(`/practice/patients/${await ficha(colleague)}/notes`, cookieOf(colleague, SESSION_COOKIE), notes));
    await withCookies(path, notes).expect(401);

    // Abrir ou trancar um aparelho não muda o outro.
    await expectLocked(other.agent.get(path));
    await unlock(other).expect(200);
    await other.agent.get(path).expect(200);
    await owner.agent.get(path).expect(200);
    await owner.agent.delete(ACCESS).expect(204);
    // Nem o aviso de uso com os cookies copiados reabre o que foi trancado.
    const { body } = await request(app).put(ACCESS).set('Cookie', `${session}; ${notes}`).expect(200);
    expect(body).toEqual(LOCKED);
    for (const call of [owner.agent.get(path), withCookies(path, session, notes)]) await expectLocked(call);
    await other.agent.get(path).expect(200);
  });

  it('sair, trocar a senha e sair de todos os aparelhos também fecham', async () => {
    const newPassword = 'outra-senha-ficticia-789';
    const owner = await professional();
    const path = `/practice/patients/${await ficha(owner)}/notes`;
    const copied = [cookieOf(owner, SESSION_COOKIE), cookieOf(owner, NOTES_COOKIE)];
    const { headers } = await owner.agent.post('/auth/logout').expect(204);
    expect(String(headers['set-cookie'])).toMatch(/faisca_notes=;/);
    // Quem copiou os dois cookies antes de ela sair também não lê mais.
    await expectLocked(withCookies(path, ...copied));

    const device = await newDevice(owner.id, owner.email);
    await unlock(device).expect(200);
    await device.agent.post('/auth/change-password').send({ currentPassword: PASSWORD, newPassword }).expect(204);
    // Este aparelho continua na conta, mas os registros pedem a senha nova.
    await device.agent.get('/auth/me').expect(200);
    await expectLocked(device.agent.get(path));
    await unlock(device).expect(400);
    await unlock(device, newPassword).expect(200);
    await device.agent.get(path).expect(200);

    await device.agent.post('/auth/logout-all').send({ password: newPassword }).expect(204);
    await device.agent.get(path).expect(401);
    await expectLocked((await newDevice(owner.id, owner.email, { password: newPassword })).agent.get(path));
  });

  it('trancar funciona até sem a chave ou com a área fechada', async () => {
    const owner = await professional();
    env.PRACTICE_NOTES_KEYS = undefined;
    for (const call of accessRoutes(owner.agent)) {
      expect((await call.expect(503)).body.error.code).toBe('PRACTICE_NOTES_UNAVAILABLE');
    }
    await owner.agent.delete(ACCESS).expect(204);
    env.PRACTICE_NOTES_KEYS = KEY_A;
    expect(await state(owner)).toEqual(LOCKED);

    await unlock(owner).expect(200);
    env.PRACTICE_NOTES_EMAILS = '';
    await owner.agent.delete(ACCESS).expect(204);
    expect(await prisma.practiceNotesAccess.count()).toBe(0);
  });

  it('com o banco fora, trancar e sair ainda tiram os cookies do aparelho', async () => {
    const owner = await professional();
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    // A primeira consulta do pedido já falha, antes de saber de quem é a sessão.
    vi.spyOn(prisma.user, 'findUnique').mockRejectedValueOnce(new Error('banco fora'));
    const lock = await owner.agent.delete(ACCESS).expect(500);
    expect(String(lock.headers['set-cookie'])).toMatch(/faisca_notes=;/);
    expect(await state(owner)).toEqual(LOCKED);

    vi.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error('banco fora'));
    const logout = await owner.agent.post('/auth/logout').expect(500);
    for (const cookie of [/faisca_session=;/, /faisca_notes=;/]) expect(String(logout.headers['set-cookie'])).toMatch(cookie);
    await owner.agent.get('/auth/me').expect(401);
  });

  it('a senha digitada de novo troca o cookie, e o aparelho fica com uma confirmação só', async () => {
    const owner = await professional();
    const path = `/practice/patients/${await ficha(owner)}/notes`;
    const [session, before] = [cookieOf(owner, SESSION_COOKIE), cookieOf(owner, NOTES_COOKIE)];
    await unlock(owner).expect(200);
    await expectLocked(withCookies(path, session, before));
    await owner.agent.get(path).expect(200);
    // Abas ao mesmo tempo: nenhuma quebra.
    expect(await Promise.all([1, 2, 3].map(() => unlock(owner).then(({ status }) => status)))).toEqual([200, 200, 200]);
    expect(await prisma.practiceNotesAccess.count()).toBe(1);
  });

  it('a limpeza diária apaga os horários só do que já fechou; excluir a conta apaga o resto', async () => {
    const owner = await professional();
    const [idle, old] = [await newDevice(owner.id, owner.email), await newDevice(owner.id, owner.email)];
    const change = (account: Account, data: object) => prisma.practiceNotesAccess.updateMany({
      where: { tokenHash: hashToken(cookieOf(account, NOTES_COOKIE).split('=')[1]!) }, data,
    });
    await unlock(idle).expect(200);
    await unlock(old).expect(200);
    await change(owner, { lastUsedAt: minutesAgo(29), confirmedAt: minutesAgo(12 * 60 - 1) });
    await change(idle, { lastUsedAt: minutesAgo(30) });
    await change(old, { confirmedAt: minutesAgo(12 * 60) });

    expect(await pruneNotesAccess()).toBe(2);
    expect(await pruneNotesAccess()).toBe(0);
    expect((await state(owner)).unlocked).toBe(true);
    await prisma.user.delete({ where: { id: owner.id } });
    expect(await prisma.practiceNotesAccess.count()).toBe(0);
  });
});

describe('registros de sessão: rascunho, finalização, correção e anulação (DEC-193)', () => {
  it('o banco guarda só o texto cifrado, e a dona recebe o texto de volta sem cache', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const session = await consultation(practicePatientId, 2);
    const note = await draft(owner, practicePatientId, { occurredOn: undefined, consultationId: session.id, text: `  ${TEXT}\n ` });
    expect(note).toEqual({
      id: expect.any(String), version: 1, revision: 1, status: 'DRAFT', kind: 'EVOLUCAO', occurredOn: session.date, text: TEXT,
      consultation: { id: session.id, startsAt: session.startsAt.toISOString() },
      createdAt: expect.any(String), updatedAt: expect.any(String), finalizedAt: null, voidedAt: null,
    });

    const [row] = await stored();
    expect(row!.content).toMatch(new RegExp(`^v1\\.${parseKeyRing(KEY_A).active.id}\\.`));
    expect(JSON.stringify(row)).not.toMatch(/Relato|sessão|respiração/);
    const { body } = await owner.agent.get(`/practice/patients/${practicePatientId}/notes`).expect('Cache-Control', 'no-store').expect(200);
    expect(body).toEqual({ notes: [note], next: null });
    expect((await owner.agent.get(`/practice/notes/${note.id}`).expect(200)).body).toEqual({ ...note, previousVersions: [] });
  });

  it('o rascunho muda de texto, tipo e dia, recusa a versão velha de outra aba e pode ser apagado', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const session = await consultation(practicePatientId, 3);
    const note = await draft(owner, practicePatientId);
    const path = `/practice/notes/${note.id}`;

    const { body: saved } = await owner.agent.put(path)
      .send({ kind: 'DEMANDA', text: 'Demanda fictícia.', consultationId: session.id, revision: 1 }).expect(200);
    expect(saved).toMatchObject({ status: 'DRAFT', kind: 'DEMANDA', text: 'Demanda fictícia.', occurredOn: session.date, revision: 2, version: 1 });
    // A outra aba ainda mostra a revisão 1: não grava por cima.
    const { body: stale } = await owner.agent.put(path).send(input({ revision: 1, text: 'Texto da aba velha.' })).expect(409);
    expect(stale.error.code).toBe('PRACTICE_NOTE_CHANGED');
    const { body: loose } = await owner.agent.put(path).send(input({ revision: 2, occurredOn: addDays(today(), -400) })).expect(200);
    expect(loose).toMatchObject({ consultation: null, occurredOn: addDays(today(), -400), revision: 3 });

    // Rascunho não se corrige nem se anula.
    expect((await owner.agent.post(`${path}/corrections`).send(input({ version: 1 })).expect(409)).body.error.code).toBe('PRACTICE_NOTE_NOT_FINAL');
    expect((await owner.agent.put(`${path}/void`).send({ version: 1 }).expect(409)).body.error.code).toBe('PRACTICE_NOTE_NOT_FINAL');

    // A aba velha também não apaga o que a outra escreveu.
    await owner.agent.delete(path).expect(400);
    await owner.agent.delete(path).query({ revision: 'x' }).expect(400);
    expect((await owner.agent.delete(path).query({ revision: 2 }).expect(409)).body.error.code).toBe('PRACTICE_NOTE_CHANGED');
    expect(await prisma.practiceNote.count()).toBe(1);
    await owner.agent.delete(path).query({ revision: 3 }).expect(204);
    expect(await prisma.practiceNote.count()).toBe(0);
    await owner.agent.delete(path).query({ revision: 3 }).expect(403);
  });

  it('finalizado não se edita nem se apaga: 409 e o banco continua igual (regra 2)', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const note = await finalNote(owner, practicePatientId, { text: 'Texto final fictício.' });
    expect(note).toMatchObject({ status: 'FINAL', text: 'Texto final fictício.', finalizedAt: expect.any(String) });
    const before = await stored();
    const path = `/practice/notes/${note.id}`;
    for (const finalize of [false, true]) {
      const { body } = await owner.agent.put(path).send(input({ revision: note.revision, finalize })).expect(409);
      expect(body.error.code).toBe('PRACTICE_NOTE_FINALIZED');
    }
    const { body } = await owner.agent.delete(path).query({ revision: note.revision }).expect(409);
    expect(body.error.code).toBe('PRACTICE_NOTE_FINALIZED');
    expect(await stored()).toEqual(before);
  });

  it('a correção cria a versão seguinte e guarda a anterior como estava', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const session = await consultation(practicePatientId, 5);
    const note = await finalNote(owner, practicePatientId);
    const [original] = await stored();
    const path = `/practice/notes/${note.id}`;

    const { body: corrected } = await owner.agent.post(`${path}/corrections`)
      .send({ kind: 'RESERVADO', text: 'Texto corrigido fictício.', consultationId: session.id, version: 1 }).expect(201);
    expect(corrected).toMatchObject({
      id: note.id, version: 2, status: 'FINAL', kind: 'RESERVADO', text: 'Texto corrigido fictício.', occurredOn: session.date, createdAt: note.createdAt,
    });
    const rows = await stored();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ ...original, supersededAt: expect.any(Date), updatedAt: expect.any(Date) });

    // A lista mostra só a versão atual; o detalhe traz as anteriores.
    expect((await list(owner, practicePatientId)).notes).toEqual([corrected]);
    const { body: detail } = await owner.agent.get(path).expect(200);
    expect(detail.previousVersions).toEqual([{
      version: 1, kind: 'EVOLUCAO', occurredOn: today(), consultation: null, text: TEXT, finalizedAt: note.finalizedAt,
    }]);
    // Quem ainda via a versão 1 não corrige nem anula por cima.
    for (const call of [
      owner.agent.post(`${path}/corrections`).send(input({ version: 1 })), owner.agent.put(`${path}/void`).send({ version: 1 }),
    ]) expect((await call.expect(409)).body.error.code).toBe('PRACTICE_NOTE_CHANGED');
    await owner.agent.put(path).send(input({ revision: 1 })).expect(409);
    await owner.agent.delete(path).query({ revision: 1 }).expect(409);
    expect(await stored()).toEqual(rows);
  });

  it('para de aceitar correções na 50ª versão, e ainda dá para anular', async () => {
    const owner = await professional();
    const note = await finalNote(owner, await ficha(owner));
    await prisma.practiceNote.update({ where: { noteId_version: { noteId: note.id, version: 1 } }, data: { version: 50 } });
    const { body } = await owner.agent.post(`/practice/notes/${note.id}/corrections`).send(input({ version: 50 })).expect(409);
    expect(body.error.code).toBe('PRACTICE_NOTE_TOO_MANY_VERSIONS');
    expect(await prisma.practiceNote.count()).toBe(1);
    await owner.agent.put(`/practice/notes/${note.id}/void`).send({ version: 50 }).expect(204);
  });

  it('o anulado fica no histórico, guarda a primeira data e não muda mais', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const note = await finalNote(owner, practicePatientId);
    const path = `/practice/notes/${note.id}`;
    await owner.agent.put(`${path}/void`).send({ version: 1 }).expect(204);
    const [first] = await stored();
    await owner.agent.put(`${path}/void`).send({ version: 1 }).expect(204);
    expect(await stored()).toEqual([first]);
    expect((await list(owner, practicePatientId)).notes).toEqual([expect.objectContaining({ id: note.id, status: 'VOID', text: TEXT })]);
    for (const call of [
      owner.agent.put(path).send(input({ revision: note.revision })), owner.agent.delete(path).query({ revision: note.revision }),
      owner.agent.post(`${path}/corrections`).send(input({ version: 1 })),
    ]) expect((await call.expect(409)).body.error.code).toBe('PRACTICE_NOTE_VOIDED');
    expect(await stored()).toEqual([first]);
  });

  it('pedidos ao mesmo tempo: só um vale', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const statuses = async (calls: request.Test[]) => (await Promise.all(calls.map((call) => call.then(({ status }) => status)))).sort();

    const open = await draft(owner, practicePatientId);
    expect(await statuses(['A', 'B', 'C'].map((letter) =>
      owner.agent.put(`/practice/notes/${open.id}`).send(input({ revision: 1, text: `Aba ${letter}`, finalize: true }))))).toEqual([200, 409, 409]);
    expect(await statuses(['A', 'B', 'C'].map((letter) =>
      owner.agent.post(`/practice/notes/${open.id}/corrections`).send(input({ version: 1, text: `Correção ${letter}` }))))).toEqual([201, 409, 409]);
    expect((await stored()).map(({ version, supersededAt }) => [version, supersededAt === null])).toEqual([[1, false], [2, true]]);

    const other = await draft(owner, practicePatientId);
    const [saved, removed] = await Promise.all([
      owner.agent.put(`/practice/notes/${other.id}`).send(input({ revision: 1, finalize: true })).then(({ status }) => status),
      owner.agent.delete(`/practice/notes/${other.id}`).query({ revision: 1 }).then(({ status }) => status),
    ]);
    // Se finalizou primeiro, apagar é 409; se apagou primeiro, não há mais o que finalizar.
    expect([[200, 409], [403, 204]]).toContainEqual([saved, removed]);
    expect(await prisma.practiceNote.count({ where: { noteId: other.id } })).toBe(saved === 200 ? 1 : 0);
  });

  it('a ficha arquivada continua com os registros; excluir a conta leva tudo', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const session = await consultation(practicePatientId, 2);
    const note = await finalNote(owner, practicePatientId, { occurredOn: undefined, consultationId: session.id });
    await owner.agent.put(`/practice/patients/${practicePatientId}/archive`).expect(204);
    await owner.agent.post(`/practice/notes/${note.id}/corrections`).send(input({ version: 1, kind: 'ENCERRAMENTO' })).expect(201);
    await draft(owner, practicePatientId);
    expect((await list(owner, practicePatientId)).notes).toHaveLength(2);
    await prisma.user.delete({ where: { id: owner.id } });
    expect(await prisma.practiceNote.count()).toBe(0);
  });

  it('lista 20 por vez, do atendimento mais recente ao mais antigo, sem repetir nem pular', async () => {
    const owner = await professional();
    const [practicePatientId, other] = [await ficha(owner), await ficha(owner, 'Outra Ficha Fictícia')];
    // Três por dia, dois deles criados no mesmo instante: exercita os dois desempates da ordem.
    await bulkDrafts(owner, practicePatientId, 45, (index) => ({
      occurredOn: dateOnlyToDate(addDays(today(), -Math.floor(index / 3))),
      createdAt: new Date(Date.UTC(2026, 0, 1, 12, 0, index % 3 === 2 ? 1 : 0)),
    }));
    const pages: Note[][] = [];
    let next: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof list>> = await list(owner, practicePatientId, next ?? undefined);
      pages.push(page.notes);
      next = page.next;
    } while (next);
    expect(pages.map((notes) => notes.length)).toEqual([20, 20, 5]);
    const seen = pages.flat();
    expect(new Set(seen.map(({ id }) => id)).size).toBe(45);
    const order = (note: Note) => `${note.occurredOn} ${note.createdAt} ${note.id}`;
    expect(seen.map(order)).toEqual(seen.map(order).sort().reverse());
    // O marcador de uma ficha não serve para outra.
    await owner.agent.get(`/practice/patients/${other}/notes`).query({ before: seen[0]!.id }).expect(400);
  });

  it('aceita 20.000 caracteres dos que ocupam mais espaço', async () => {
    const owner = await professional();
    const text = '語'.repeat(20_000);
    const note = await draft(owner, await ficha(owner), { text });
    expect(note.text).toBe(text);
    expect((await stored())[0]!.content).toHaveLength(80_052);
  });
});

describe('registros de sessão: chaves e cifra (DEC-193)', () => {
  it('sem a chave ou com a chave errada: 503 em todas as rotas e nada gravado; o resto do Consultório continua', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const note = await draft(owner, practicePatientId);
    const colleague = await professional(COLLEAGUE);
    const empty = await ficha(colleague);
    const closed = await professional(CLOSED);
    const before = await stored();
    const errors = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    // A errada tem o formato certo: gravar com ela perderia o texto quando a certa voltasse.
    for (const key of [undefined, KEY_B]) {
      env.PRACTICE_NOTES_KEYS = key;
      for (const call of everyRoute(owner.agent, practicePatientId, note.id)) {
        const { body } = await call.expect(503);
        expect(body.error.code).toBe('PRACTICE_NOTES_UNAVAILABLE');
      }
      // Vale também para quem ainda não escreveu nenhum registro.
      await colleague.agent.post(`/practice/patients/${empty}/notes`).send(input()).expect(503);
      // Quem não tem a área recebe o 403 de sempre, sem saber que há algo errado com a chave.
      expect((await closed.agent.get(`/practice/notes/${note.id}`).expect(403)).body.error.code).toBe('FORBIDDEN');
      await owner.agent.get('/practice/patients').expect(200);
    }
    expect(errors).toHaveBeenCalledWith({ keyIds: [keyId(KEY_B)] }, expect.any(String));
    expect(await stored()).toEqual(before);
    env.PRACTICE_NOTES_KEYS = KEY_A;
    expect((await list(owner, practicePatientId)).notes[0]!.text).toBe(TEXT);
  });

  it('com "nova,antiga", lê tudo e grava com a nova; se a antiga sai cedo, só o texto dela não abre, e o rascunho fica protegido', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const old = await draft(owner, practicePatientId, { text: 'Com a chave antiga.' });
    env.PRACTICE_NOTES_KEYS = `${KEY_B},${KEY_A}`;
    const recent = await draft(owner, practicePatientId, { text: 'Com a chave nova.' });
    const texts = async () => Object.fromEntries((await list(owner, practicePatientId)).notes.map(({ id, text }) => [id, text]));
    expect(await texts()).toEqual({ [old.id]: 'Com a chave antiga.', [recent.id]: 'Com a chave nova.' });
    const rows = await stored();
    expect(Object.fromEntries(rows.map(({ noteId, content }) => [noteId, content.split('.')[1]]))).toEqual({
      [old.id]: keyId(KEY_A), [recent.id]: keyId(KEY_B),
    });

    env.PRACTICE_NOTES_KEYS = KEY_B;
    const errors = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    expect(await texts()).toEqual({ [old.id]: null, [recent.id]: 'Com a chave nova.' });
    expect(errors).toHaveBeenCalledWith({ noteId: old.id, version: 1, keyId: keyId(KEY_A) }, expect.any(String));
    // O texto ainda tem volta: ninguém grava por cima nem apaga.
    for (const call of [
      owner.agent.put(`/practice/notes/${old.id}`).send(input({ revision: 1 })),
      owner.agent.delete(`/practice/notes/${old.id}`).query({ revision: 1 }),
    ]) expect((await call.expect(409)).body.error.code).toBe('PRACTICE_NOTE_UNREADABLE');
    expect(await stored()).toEqual(rows);
    env.PRACTICE_NOTES_KEYS = `${KEY_B},${KEY_A}`;
    expect((await texts())[old.id]).toBe('Com a chave antiga.');
  });

  it('mexer no banco não põe um rascunho no lugar do texto final nem muda o tipo sem ser acusado', async () => {
    const owner = await professional();
    const note = await draft(owner, await ficha(owner), { kind: 'RESERVADO', text: 'Rascunho que mudou.' });
    const [before] = await stored();
    await owner.agent.put(`/practice/notes/${note.id}`)
      .send(input({ kind: 'RESERVADO', text: 'Texto final fictício.', revision: 1, finalize: true })).expect(200);
    const [final] = await stored();
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const readWith = async (data: object) => {
      await prisma.practiceNote.update({ where: { noteId_version: { noteId: note.id, version: 1 } }, data });
      return (await owner.agent.get(`/practice/notes/${note.id}`).expect(200)).body.text;
    };
    expect(await readWith({ content: before!.content })).toBeNull();
    expect(await readWith({ content: final!.content })).toBe('Texto final fictício.');
    // Um reservado com outro tipo iria para a cópia do paciente.
    expect(await readWith({ kind: 'EVOLUCAO' })).toBeNull();
    expect(await readWith({ kind: 'RESERVADO' })).toBe('Texto final fictício.');
    // Um final reaberto como rascunho também não abre.
    expect(await readWith({ finalizedAt: null })).toBeNull();
  });

  it('um texto copiado no banco para outro lugar não abre, e não esconde os outros', async () => {
    const owner = await professional();
    const colleague = await professional(COLLEAGUE);
    const [mine, theirs] = [await ficha(owner), await ficha(colleague)];
    const secret = await finalNote(owner, mine, { text: 'Segredo fictício da ficha.' });
    await owner.agent.post(`/practice/notes/${secret.id}/corrections`).send(input({ version: 1, text: 'Versão dois.' })).expect(201);
    const [first, second] = await stored();
    const target = await draft(colleague, theirs, { text: 'Registro da colega.' });
    const visible = await draft(colleague, theirs, { text: 'Este continua abrindo.' });
    const errors = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const key = (noteId: string, version = 1) => ({ where: { noteId_version: { noteId, version } } });

    // Para o registro de outra profissional.
    await prisma.practiceNote.update({ ...key(target.id), data: { content: first!.content } });
    const texts = Object.fromEntries((await list(colleague, theirs)).notes.map(({ id, text }) => [id, text]));
    expect(texts).toEqual({ [target.id]: null, [visible.id]: 'Este continua abrindo.' });
    // Da versão 1 para a versão 2 do mesmo registro.
    await prisma.practiceNote.update({ ...key(secret.id, 2), data: { content: first!.content } });
    const { body } = await owner.agent.get(`/practice/notes/${secret.id}`).expect(200);
    expect([body.text, body.previousVersions[0].text]).toEqual([null, 'Segredo fictício da ficha.']);
    await prisma.practiceNote.update({ ...key(secret.id, 2), data: { content: second!.content } });
    // Mudar a dona da ficha direto no banco também não entrega os textos.
    await prisma.practicePatient.update({ where: { id: mine }, data: { professionalId: colleague.id } });
    expect((await list(colleague, mine)).notes.map(({ text }) => text)).toEqual([null]);
    expect(JSON.stringify(errors.mock.calls)).not.toMatch(/Segredo|Versão dois|v1\./);
  });

  it('o banco recusa texto aberto e estados impossíveis', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const note = await finalNote(owner, practicePatientId);
    const [row] = await stored();
    const where = { noteId_version: { noteId: note.id, version: 1 } };
    for (const content of ['Texto aberto', 'v1.abc', `${row!.content} `, `${row!.content}\nTexto`, row!.content.replace('v1.', 'v2.')]) {
      await expect(prisma.practiceNote.update({ where, data: { content } }), content.slice(0, 20)).rejects.toThrow();
    }
    const now = new Date();
    for (const data of [
      { finalizedAt: null, voidedAt: now }, { finalizedAt: null, supersededAt: now }, { supersededAt: now, voidedAt: now },
      { finalizedAt: null, version: 2 }, { occurredOn: dateOnlyToDate('0026-12-22') },
    ]) await expect(prisma.practiceNote.update({ where, data }), JSON.stringify(data)).rejects.toThrow();
    // Duas versões atuais do mesmo registro.
    await expect(prisma.practiceNote.create({ data: { ...row!, version: 2 } })).rejects.toThrow();
    expect(await stored()).toEqual([row]);
  });

  it('confere todos os textos e passa para a chave nova sem mudar texto nem datas', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const note = await finalNote(owner, practicePatientId);
    await owner.agent.post(`/practice/notes/${note.id}/corrections`).send(input({ version: 1, text: 'Versão dois.' })).expect(201);
    await draft(owner, practicePatientId, { text: 'Rascunho fictício.' });
    const before = await stored();
    const [idA, idB] = [keyId(KEY_A), keyId(KEY_B)];
    const both = parseKeyRing(`${KEY_B},${KEY_A}`);

    expect(await checkPracticeNotes(parseKeyRing(KEY_A))).toEqual({ total: 3, opened: { [idA]: 3 }, missingKeys: {}, unreadable: [] });
    expect(await checkPracticeNotes(parseKeyRing(KEY_B))).toEqual({ total: 3, opened: {}, missingKeys: { [idA]: 3 }, unreadable: [] });
    // Sem a chave antiga, a troca não grava nada. Com outra chave no lugar da nova, também não.
    expect(await reencryptPracticeNotes(parseKeyRing(KEY_B), idB)).toMatchObject({ updated: 0, missingKeys: { [idA]: 3 } });
    await expect(reencryptPracticeNotes(both, idA)).rejects.toThrow('Nada foi trocado');
    expect(await stored()).toEqual(before);

    expect(await reencryptPracticeNotes(both, idB)).toEqual({ total: 3, updated: 3, changed: 0, missingKeys: {}, unreadable: [] });
    const after = await stored();
    expect(after.map((row) => ({ ...row, content: null }))).toEqual(before.map((row) => ({ ...row, content: null })));
    expect(after.every(({ content }) => content.split('.')[1] === idB)).toBe(true);
    // Repetir não muda nada, e a chave antiga já pode sair.
    expect(await reencryptPracticeNotes(both, idB)).toMatchObject({ total: 3, updated: 0 });
    expect(await stored()).toEqual(after);
    env.PRACTICE_NOTES_KEYS = KEY_B;
    expect((await list(owner, practicePatientId)).notes.map(({ text }) => text).sort()).toEqual(['Rascunho fictício.', 'Versão dois.']);
    expect((await owner.agent.get(`/practice/notes/${note.id}`).expect(200)).body.previousVersions[0].text).toBe(TEXT);

    // Um texto que não abre aparece pelo registro e pela versão, sem parar a conferência.
    await prisma.practiceNote.update({ where: { noteId_version: { noteId: note.id, version: 1 } }, data: { content: after.find(({ noteId }) => noteId !== note.id)!.content } });
    expect(await checkPracticeNotes(parseKeyRing(KEY_B))).toEqual({ total: 3, opened: { [idB]: 2 }, missingKeys: {}, unreadable: [{ noteId: note.id, version: 1 }] });
  });

  it('confere e troca a chave de mais registros do que cabem num lote', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    await bulkDrafts(owner, practicePatientId, 401);
    expect(await checkPracticeNotes(parseKeyRing(KEY_A))).toMatchObject({ total: 401, opened: { [keyId(KEY_A)]: 401 } });
    expect(await reencryptPracticeNotes(parseKeyRing(`${KEY_B},${KEY_A}`), keyId(KEY_B))).toMatchObject({ total: 401, updated: 401, changed: 0 });
    expect(await checkPracticeNotes(parseKeyRing(KEY_B))).toMatchObject({ total: 401, opened: { [keyId(KEY_B)]: 401 }, unreadable: [] });
  });

  it('na subida, avisa a falta de chave com o id e a quantidade, sem texto', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    const idA = keyId(KEY_A);
    env.PRACTICE_NOTES_KEYS = undefined;
    await reportPracticeNoteKeys();
    expect(error).toHaveBeenLastCalledWith(expect.stringContaining('sem PRACTICE_NOTES_KEYS'));

    env.PRACTICE_NOTES_KEYS = KEY_A;
    const owner = await professional();
    await draft(owner, await ficha(owner));
    error.mockClear();
    await reportPracticeNoteKeys();
    expect(error).not.toHaveBeenCalled();
    expect(info).toHaveBeenLastCalledWith({ activeKeyId: idA }, expect.any(String));

    // Vale mesmo com a área fechada: os textos continuam lá.
    env.PRACTICE_NOTES_EMAILS = '';
    for (const [key, activeKeyId] of [[KEY_B, keyId(KEY_B)], [undefined, null]] as const) {
      env.PRACTICE_NOTES_KEYS = key;
      await reportPracticeNoteKeys();
      expect(error).toHaveBeenLastCalledWith({ activeKeyId, missing: [{ keyId: idA, count: 1 }] }, expect.stringContaining('Faltam chaves'));
    }

    // Área fechada, sem chave e sem registros: nada a dizer.
    await prisma.practiceNote.deleteMany();
    env.PRACTICE_NOTES_KEYS = undefined;
    error.mockClear();
    info.mockClear();
    await reportPracticeNoteKeys();
    expect(error).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it('uma falha ao gravar não leva o texto para o log nem para a resposta (regra 7)', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const errors = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    vi.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error(`falha do driver com ${TEXT}`));
    const { body } = await owner.agent.post(`/practice/patients/${practicePatientId}/notes`).send(input()).expect(500);
    expect(body.error).toEqual({ code: 'INTERNAL_ERROR', message: 'Não foi possível salvar o registro.' });
    expect(errors.mock.calls).toEqual([[{ code: 'UNKNOWN' }, 'Falha ao gravar registro de sessão']]);
  });
});

describe('registros de sessão: aviso, ficha e agenda (DEC-193)', () => {
  it('o aviso novo aparece só para quem tem a área, e o aceite dele continua valendo se a área fechar', async () => {
    const owner = await signIn(PSYCHOLOGIST, 'PSICOLOGIA');
    const others = [await signIn(CLOSED, 'PSICOLOGIA'), await signIn(PSYCHIATRIST, 'PSIQUIATRIA')];
    expect((await owner.agent.get('/practice/privacy').expect(200)).body).toEqual({ ...practiceNotesPrivacyNotice, accepted: false });
    for (const { agent } of others) {
      expect((await agent.get('/practice/privacy').expect(200)).body).toEqual({ ...practicePrivacyNotice, accepted: false });
      // Ninguém aceita um aviso que não leu.
      await agent.put('/practice/privacy').send({ version: practiceNotesPrivacyNotice.version, accepted: true }).expect(409);
    }
    await owner.agent.put('/practice/privacy').send({ version: practicePrivacyNotice.version, accepted: true }).expect(409);
    await owner.agent.put('/practice/privacy').send({ version: practiceNotesPrivacyNotice.version, accepted: true }).expect(204);
    await owner.agent.get('/practice/access').expect(204);
    env.PRACTICE_NOTES_EMAILS = '';
    await owner.agent.get('/practice/access').expect(204);
    expect((await owner.agent.get('/practice/privacy').expect(200)).body).toMatchObject({ version: practicePrivacyNotice.version, accepted: true });
    // Uma versão posterior sem as seções dos registros não pode valer como aceite deles.
    expect(versionsCovering(practicePrivacyNotice)).toEqual(['2026-12.12', '2026-12.21']);
    expect(versionsCovering(practiceNotesPrivacyNotice)).toEqual(['2026-12.21']);
    expect([practicePrivacyNotice, practiceNotesPrivacyNotice].map((notice) => versionsCovering(notice)[0])).toEqual([
      practicePrivacyNotice.version, practiceNotesPrivacyNotice.version,
    ]);
    expect(() => versionsCovering({ ...practicePrivacyNotice, version: '2099-01.1' as never })).toThrow('2099-01.1');
  });

  it('abrir a área não esconde dos pacientes os convites que a psicóloga já mandou', async () => {
    env.PRACTICE_NOTES_EMAILS = '';
    const owner = await professional();
    const patient = await signIn(PATIENT);
    const link = await createTestLink({ therapistId: owner.id, patientId: patient.id });
    const practicePatientId = await ficha(owner);
    await owner.agent.put(`/practice/patients/${practicePatientId}/link`).send({ linkId: link.id }).expect(204);
    await owner.agent.post('/practice/consultations')
      .send({ practicePatientId, date: addDays(today(), 4), time: '14:00', duration: 50 }).expect(201);

    env.PRACTICE_NOTES_EMAILS = PSYCHOLOGIST;
    // Ela só volta ao Consultório depois de ler o aviso novo; o paciente não precisa esperar por isso.
    expect((await owner.agent.get('/practice/access').expect(403)).body.error.code).toBe('PRACTICE_PRIVACY_REQUIRED');
    const { body } = await patient.agent.get('/appointments/invitations').expect(200);
    expect(body.invitations).toHaveLength(1);
    await patient.agent.put(`/appointments/invitations/${body.invitations[0].id}`).send({ decision: 'DECLINE' }).expect(204);
  });

  it('a ficha diz se mostra os registros, e a agenda diz a situação de cada consulta', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const [none, open, closed, voided, mixed, moved] = await Promise.all([1, 2, 3, 4, 5, 6].map((days) => consultation(practicePatientId, days)));
    const at = (session: { id: string } | undefined) => ({ occurredOn: undefined, consultationId: session!.id });
    await draft(owner, practicePatientId, at(open));
    await finalNote(owner, practicePatientId, at(closed));
    const wrong = await finalNote(owner, practicePatientId, at(voided));
    await owner.agent.put(`/practice/notes/${wrong.id}/void`).send({ version: 1 }).expect(204);
    // Um rascunho aberto aparece mesmo com outro registro já finalizado na mesma consulta.
    await finalNote(owner, practicePatientId, at(mixed));
    await draft(owner, practicePatientId, at(mixed));
    // A correção passou para outro dia: a consulta antiga deixa de contar.
    const elsewhere = await finalNote(owner, practicePatientId, at(moved));
    await owner.agent.post(`/practice/notes/${elsewhere.id}/corrections`).send(input({ version: 1 })).expect(201);

    const range = { from: addDays(today(), -10), to: today() };
    const view = async (account: Account) => (await account.agent.get('/practice/consultations').query(range).expect(200)).body.consultations as { id: string; noteStatus?: string }[];
    expect(Object.fromEntries((await view(owner)).map(({ id, noteStatus }) => [id, noteStatus]))).toEqual({
      [none!.id]: 'NONE', [open!.id]: 'DRAFT', [closed!.id]: 'FINAL', [voided!.id]: 'NONE', [mixed!.id]: 'DRAFT', [moved!.id]: 'NONE',
    });
    expect((await owner.agent.get(`/practice/patients/${practicePatientId}`).expect(200)).body.sessionNotes).toBe(true);

    const other = await professional(PSYCHIATRIST, 'PSIQUIATRIA');
    const theirs = await ficha(other);
    await consultation(theirs, 1);
    expect(await view(other)).toEqual([expect.not.objectContaining({ noteStatus: expect.anything() })]);
    expect((await other.agent.get(`/practice/patients/${theirs}`).expect(200)).body.sessionNotes).toBe(false);
  });
});
