import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { env } from '../../config/env.js';
import type { ProfessionalKind } from '../../generated/prisma/client.js';
import { addDays, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { practicePrivacyNotice } from './practice-privacy.js';

// Financeiro do Consultório (DEC-177). Só dados fictícios (regra 5).
const PSYCHOLOGIST = 'psicologa-financeiro@faisca.test';
const PSYCHIATRIST = 'psiquiatra-financeiro@faisca.test';
const PATIENT = 'paciente-financeiro@faisca.test';
const OUTSIDE = 'fora-do-piloto-financeiro@faisca.test';
const DAY = 86_400_000;
const acceptedNotice = { version: practicePrivacyNotice.version, accepted: true };
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  await resetDatabase();
  env.PRACTICE_ACCESS_EMAILS = `${PSYCHOLOGIST},${PSYCHIATRIST},${PATIENT}`;
  app = createApp({ mailer: new FakeMailer() });
});

async function signIn(email: string, professionalKind?: ProfessionalKind, twoFactor = true) {
  const user = await createConfirmedUser({ email, patient: !professionalKind, therapist: !!professionalKind, professionalKind });
  const agent = request.agent(app);
  await agent.post('/auth/login').send({ email, password: 'senha-ficticia-123' }).expect(200);
  // A verificação em duas etapas é testada no módulo de autenticação; aqui só o estado da conta.
  if (twoFactor) await prisma.user.update({ where: { id: user.id }, data: { twoFactorEmail: true } });
  return { agent, id: user.id };
}

async function professional(email = PSYCHOLOGIST, kind: ProfessionalKind = 'PSICOLOGIA') {
  const account = await signIn(email, kind);
  await account.agent.put('/practice/privacy').send(acceptedNotice).expect(204);
  return account;
}

async function ficha(owner: Awaited<ReturnType<typeof signIn>>, name = 'Ficha Fictícia', sessionFeeCents: number | null = 15000) {
  const { body } = await owner.agent.post('/practice/patients').send({ name, sessionFeeCents }).expect(201);
  return body.id as string;
}

// A agenda só aceita horários futuros; as consultas já realizadas entram direto no banco.
async function consultation(practicePatientId: string, daysAgo: number, extra: { cancelledAt?: Date } = {}) {
  const startsAt = new Date(Date.now() - daysAgo * DAY);
  const { id } = await prisma.practiceConsultation.create({
    data: { practicePatientId, startsAt, endsAt: new Date(startsAt.getTime() + 50 * 60_000), ...extra },
  });
  return { id, month: todayInAppZone(startsAt).slice(0, 7) };
}

type Finance = {
  entries: { consultationId: string; status: string; amountCents: number | null; paidOn: string | null; method: string | null; name: string }[];
  summary: { receivedCents: number; pendingCents: number; pendingWithoutAmount: number; waivedCount: number };
  openBalance: { count: number; cents: number; withoutAmount: number; overdueCount: number };
};

async function finance(agent: request.Agent, month: string, practicePatientId?: string) {
  const { body } = await agent.get('/practice/finance').query({ month, ...(practicePatientId ? { practicePatientId } : {}) }).expect(200);
  return body as Finance;
}

const paid = (amountCents = 12000, paidOn = todayInAppZone()) => ({ status: 'PAID', amountCents, paidOn, method: 'PIX' });

describe('financeiro do Consultório: autorização (regra 1, DEC-177)', () => {
  it('sem sessão: 401 para ler e gravar', async () => {
    await request(app).get('/practice/finance').query({ month: '2026-12' }).expect(401);
    await request(app).put(`/practice/finance/consultations/${crypto.randomUUID()}`).send(paid()).expect(401);
  });

  it('paciente, profissional fora do convite, sem 2FA ou sem o aceite da versão nova: 403', async () => {
    const owner = await professional();
    const { id } = await consultation(await ficha(owner), 3);
    const patient = await signIn(PATIENT);
    await createTestLink({ therapistId: owner.id, patientId: patient.id, sharedAreas: [] });
    const outside = await signIn(OUTSIDE, 'PSICOLOGIA');
    const noTwoFactor = await signIn(PSYCHIATRIST, 'PSIQUIATRIA', false);
    for (const { agent } of [patient, outside, noTwoFactor]) {
      await agent.get('/practice/finance').query({ month: '2026-12' }).expect(403);
      await agent.put(`/practice/finance/consultations/${id}`).send(paid()).expect(403);
    }
    // Quem aceitou só a versão anterior precisa ler o aviso novo, que fala dos pagamentos.
    await prisma.user.update({ where: { id: noTwoFactor.id }, data: { twoFactorEmail: true } });
    await prisma.practicePrivacyAcceptance.create({ data: { professionalId: noTwoFactor.id, version: '2026-12.11' } });
    const { body } = await noTwoFactor.agent.get('/practice/finance').query({ month: '2026-12' }).expect(403);
    expect(body.error.code).toBe('PRACTICE_PRIVACY_REQUIRED');
    expect(await prisma.practiceCharge.count()).toBe(0);
  });

  it('outra profissional convidada não vê nem grava no financeiro de quem não é dona', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const { id, month } = await consultation(practicePatientId, 3);
    const other = await professional(PSYCHIATRIST, 'PSIQUIATRIA');

    expect((await finance(other.agent, month)).entries).toEqual([]);
    const { body } = await other.agent.get('/practice/finance').query({ month, practicePatientId }).expect(403);
    expect(body.error.code).toBe('FORBIDDEN');
    await other.agent.put(`/practice/finance/consultations/${id}`).send(paid()).expect(403);
    await other.agent.patch(`/practice/patients/${practicePatientId}`).send({ sessionFeeCents: 100 }).expect(403);
    expect(await prisma.practiceCharge.count()).toBe(0);
    expect((await prisma.practicePatient.findUniqueOrThrow({ where: { id: practicePatientId } })).sessionFeeCents).toBe(15000);
  });

  it('o corpo não escolhe dona nem campos a mais; mês e ids inválidos são 400', async () => {
    const owner = await professional();
    const { id } = await consultation(await ficha(owner), 3);
    await owner.agent.put(`/practice/finance/consultations/${id}`).send({ ...paid(), professionalId: owner.id }).expect(400);
    await owner.agent.put(`/practice/finance/consultations/${id}`).send({ status: 'WAIVED', amountCents: 100 }).expect(400);
    await owner.agent.put('/practice/finance/consultations/nao-e-uuid').send(paid()).expect(400);
    for (const month of ['2026-13', '9999-12', '0001-01', '2019-12', '2026-1']) {
      await owner.agent.get('/practice/finance').query({ month }).expect(400);
    }
    await owner.agent.get('/practice/finance').query({ month: '2026-12', professionalId: owner.id }).expect(400);
    await owner.agent.get('/practice/finance').query({ month: '2026-12', practicePatientId: 'x' }).expect(400);
    expect(await prisma.practiceCharge.count()).toBe(0);
  });
});

describe('financeiro do Consultório: lançamentos (DEC-177)', () => {
  it('consulta realizada entra a receber pelo valor da ficha; futura e desmarcada ficam fora', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const done = await consultation(practicePatientId, 0.1);
    await consultation(practicePatientId, -2);
    await consultation(practicePatientId, 0.2, { cancelledAt: new Date() });

    const view = await finance(owner.agent, done.month);
    expect(view.entries).toEqual([expect.objectContaining({
      consultationId: done.id, status: 'PENDING', amountCents: 15000, paidOn: null, method: null, name: 'Ficha Fictícia',
    })]);
    expect(view.summary).toMatchObject({ receivedCents: 0, pendingCents: 15000, pendingWithoutAmount: 0, waivedCount: 0 });
  });

  it('marca como pago, guarda o valor pago mesmo se a ficha mudar, e volta para a receber ou sem cobrança', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const first = await consultation(practicePatientId, 0.3);
    const second = await consultation(practicePatientId, 0.2);
    const put = (id: string, body: object) => owner.agent.put(`/practice/finance/consultations/${id}`).send(body);

    await put(first.id, paid(12000)).expect(204);
    await owner.agent.patch(`/practice/patients/${practicePatientId}`).send({ sessionFeeCents: 20000 }).expect(204);
    let view = await finance(owner.agent, first.month);
    const byId = (id: string) => view.entries.find((entry) => entry.consultationId === id);
    expect(byId(first.id)).toMatchObject({ status: 'PAID', amountCents: 12000, paidOn: todayInAppZone(), method: 'PIX' });
    expect(byId(second.id)).toMatchObject({ status: 'PENDING', amountCents: 20000 });

    await put(second.id, { status: 'WAIVED' }).expect(204);
    view = await finance(owner.agent, first.month);
    expect(byId(second.id)).toMatchObject({ status: 'WAIVED', amountCents: null, paidOn: null, method: null });
    expect(view.summary).toMatchObject({ receivedCents: 12000, pendingCents: 0, waivedCount: 1 });

    await put(first.id, { status: 'PENDING', amountCents: null }).expect(204);
    view = await finance(owner.agent, first.month);
    expect(byId(first.id)).toMatchObject({ status: 'PENDING', amountCents: 20000, paidOn: null, method: null });
  });

  it('ficha sem valor fica "sem valor" até a profissional definir o do lançamento', async () => {
    const owner = await professional();
    const { id, month } = await consultation(await ficha(owner, 'Sem Valor Fictícia', null), 0.1);
    expect((await finance(owner.agent, month)).summary).toMatchObject({ pendingCents: 0, pendingWithoutAmount: 1 });
    await owner.agent.put(`/practice/finance/consultations/${id}`).send({ status: 'PENDING', amountCents: 9000 }).expect(204);
    expect((await finance(owner.agent, month)).summary).toMatchObject({ pendingCents: 9000, pendingWithoutAmount: 0 });
  });

  it('não lança consulta futura nem desmarcada, nem pagamento no futuro ou fora dos limites', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const future = await consultation(practicePatientId, -1);
    const cancelled = await consultation(practicePatientId, 1, { cancelledAt: new Date() });
    const done = await consultation(practicePatientId, 1);
    const put = (id: string, body: object) => owner.agent.put(`/practice/finance/consultations/${id}`).send(body);

    for (const id of [future.id, cancelled.id]) {
      const { body } = await put(id, paid()).expect(409);
      expect(body.error.code).toBe('PRACTICE_CONSULTATION_NOT_BILLABLE');
    }
    const { body } = await put(done.id, paid(12000, addDays(todayInAppZone(), 1))).expect(400);
    expect(body.error.code).toBe('PRACTICE_INVALID_PAYMENT_DATE');
    await put(done.id, paid(12000, addDays(todayInAppZone(), -400))).expect(400);
    await put(done.id, paid(0)).expect(400);
    await put(done.id, paid(1_000_001)).expect(400);
    await put(done.id, { status: 'PAID', amountCents: 12000, paidOn: todayInAppZone() }).expect(400);
    await put(done.id, { ...paid(), method: 'BOLETO' }).expect(400);
    await put(done.id, paid(1_000_000, addDays(todayInAppZone(), -300))).expect(204);
    await owner.agent.patch(`/practice/patients/${practicePatientId}`).send({ sessionFeeCents: 0 }).expect(400);
  });

  it('o banco também barra (CHECKs): pago sem data, valor fora do limite e data em quem não pagou', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const { id } = await consultation(practicePatientId, 1);
    await expect(prisma.practiceCharge.create({ data: { consultationId: id, status: 'PAID', amountCents: 100, method: 'PIX' } })).rejects.toThrow();
    await expect(prisma.practiceCharge.create({ data: { consultationId: id, status: 'PENDING', amountCents: 1_000_001 } })).rejects.toThrow();
    await expect(prisma.practiceCharge.create({ data: { consultationId: id, status: 'WAIVED', paidOn: new Date() } })).rejects.toThrow();
    await expect(prisma.practicePatient.update({ where: { id: practicePatientId }, data: { sessionFeeCents: 1_000_001 } })).rejects.toThrow();
  });

  it('saldo em aberto de todos os meses, com aviso de mais de 30 dias e filtro por ficha', async () => {
    const owner = await professional();
    const ana = await ficha(owner, 'Ana Fictícia');
    const bruno = await ficha(owner, 'Bruno Fictício', 10000);
    const old = await consultation(ana, 45);
    await consultation(ana, 5);
    await consultation(bruno, 5);
    const paidOne = await consultation(bruno, 6);
    await owner.agent.put(`/practice/finance/consultations/${paidOne.id}`).send(paid(10000)).expect(204);

    const all = await finance(owner.agent, old.month);
    expect(all.openBalance).toEqual({ count: 3, cents: 40000, withoutAmount: 0, overdueCount: 1 });
    const onlyBruno = await finance(owner.agent, old.month, bruno);
    expect(onlyBruno.openBalance).toEqual({ count: 1, cents: 10000, withoutAmount: 0, overdueCount: 0 });
    expect(onlyBruno.entries.every((entry) => entry.name === 'Bruno Fictício')).toBe(true);
  });

  it('arquivar a ficha mantém o histórico; excluir a conta apaga os pagamentos', async () => {
    const owner = await professional();
    const practicePatientId = await ficha(owner);
    const { id, month } = await consultation(practicePatientId, 0.1);
    await owner.agent.put(`/practice/finance/consultations/${id}`).send(paid()).expect(204);
    await owner.agent.put(`/practice/patients/${practicePatientId}/archive`).expect(204);
    expect((await finance(owner.agent, month, practicePatientId)).entries).toHaveLength(1);

    await prisma.user.delete({ where: { id: owner.id } });
    expect(await prisma.practiceCharge.count()).toBe(0);
  });
});
