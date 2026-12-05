import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { runInline } from '../../lib/background.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';

// Dicas discretas de recursos do app (DEC-163, issue #153). Dados fictícios (regra 5).
const PASSWORD = 'senha-ficticia-123';
const PATIENT = 'paciente@faisca.test';
const OTHER_PATIENT = 'outro@faisca.test';
const THERAPIST = 'psicologa@faisca.test';

let now: Date;
let app: ReturnType<typeof createApp>;
let mailer: FakeMailer;

beforeEach(async () => {
  await resetDatabase();
  now = new Date('2026-12-05T15:00:00.000Z'); // 12:00 America/Sao_Paulo
  mailer = new FakeMailer();
  app = createApp({ mailer, runAfterResponse: runInline, tipsClock: () => now });
  await createConfirmedUser({ email: PATIENT });
  await createConfirmedUser({ email: OTHER_PATIENT });
  await createConfirmedUser({ email: THERAPIST, patient: false, therapist: true });
});

async function loginAgent(email = PATIENT) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

describe('autorização (regra 1)', () => {
  it('sem sessão retorna 401 em todas as rotas de dicas', async () => {
    expect((await request(app).get('/tips')).status).toBe(401);
    expect((await request(app).post('/tips/seen').send({ tipId: 'install-pwa' })).status).toBe(401);
    expect((await request(app).put('/tips/preference').send({ disabled: true })).status).toBe(401);
  });

  it('rejeita userId ou patientId extras no corpo com 400', async () => {
    const agent = await loginAgent();
    const other = await prisma.user.findUniqueOrThrow({ where: { email: OTHER_PATIENT } });

    expect(
      (await agent.post('/tips/seen').send({ tipId: 'install-pwa', userId: other.id })).status,
    ).toBe(400);
    expect(
      (await agent.post('/tips/seen').send({ tipId: 'install-pwa', patientId: other.id })).status,
    ).toBe(400);
    expect(
      (await agent.put('/tips/preference').send({ disabled: true, userId: other.id })).status,
    ).toBe(400);
  });

  it('isola dicas vistas e preferência entre contas e não expõe userId na resposta', async () => {
    const patientA = await loginAgent(PATIENT);
    const patientB = await loginAgent(OTHER_PATIENT);

    const seenRes = await patientA.post('/tips/seen').send({ tipId: 'account-appearance' });
    expect(seenRes.status).toBe(200);
    expect(seenRes.body).not.toHaveProperty('userId');

    const prefRes = await patientA.put('/tips/preference').send({ disabled: true });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body).toEqual({ disabled: true });

    const stateA = await patientA.get('/tips');
    expect(stateA.status).toBe(200);
    expect(stateA.body).not.toHaveProperty('userId');
    expect(stateA.body.disabled).toBe(true);
    expect(stateA.body.seenToday).toBe(true);
    expect(stateA.body.seenTips).toEqual(['account-appearance']);

    // A conta B continua intacta.
    const stateB = await patientB.get('/tips');
    expect(stateB.status).toBe(200);
    expect(stateB.body.disabled).toBe(false);
    expect(stateB.body.seenToday).toBe(false);
    expect(stateB.body.seenTips).toEqual([]);
  });

  it('impede marcar dica de outro perfil (paciente vs profissional) e id desconhecido', async () => {
    const patient = await loginAgent(PATIENT);
    const therapist = await loginAgent(THERAPIST);

    const patientWrong = await patient.post('/tips/seen').send({ tipId: 'therapist-workflow' });
    expect(patientWrong.status).toBe(400);
    expect(patientWrong.body.error.code).toBe('TIP_NOT_FOR_PROFILE');

    const therapistWrong = await therapist.post('/tips/seen').send({ tipId: 'search-records' });
    expect(therapistWrong.status).toBe(400);
    expect(therapistWrong.body.error.code).toBe('TIP_NOT_FOR_PROFILE');

    expect((await patient.post('/tips/seen').send({ tipId: 'dica-inexistente' })).status).toBe(400);
    expect((await therapist.post('/tips/seen').send({ tipId: 'therapist-workflow' })).status).toBe(200);
  });
});

describe('regras das dicas (DEC-163, issue #153)', () => {
  it('marca dica vista de forma idempotente e respeita a virada do dia em America/Sao_Paulo', async () => {
    const agent = await loginAgent();

    expect((await agent.post('/tips/seen').send({ tipId: 'install-pwa' })).status).toBe(200);
    // Chamar de novo para a mesma dica é idempotente.
    expect((await agent.post('/tips/seen').send({ tipId: 'install-pwa' })).status).toBe(200);

    const sameDay = await agent.get('/tips');
    expect(sameDay.body.seenToday).toBe(true);
    expect(sameDay.body.seenTips).toEqual(['install-pwa']);

    // Ainda no mesmo dia em São Paulo (23:30 SP = 02:30 UTC do dia seguinte).
    now = new Date('2026-12-06T02:30:00.000Z');
    expect((await agent.get('/tips')).body.seenToday).toBe(true);

    // Virou o dia em São Paulo (00:05 SP = 03:05 UTC).
    now = new Date('2026-12-06T03:05:00.000Z');
    const nextDay = await agent.get('/tips');
    expect(nextDay.body.seenToday).toBe(false);
    expect(nextDay.body.seenTips).toEqual(['install-pwa']);
  });

  it('reflete tipsDisabled em /auth/me e /tips', async () => {
    const agent = await loginAgent();

    expect((await agent.get('/auth/me')).body.user.tipsDisabled).toBe(false);

    expect((await agent.put('/tips/preference').send({ disabled: true })).status).toBe(200);
    expect((await agent.get('/auth/me')).body.user.tipsDisabled).toBe(true);
    expect((await agent.get('/tips')).body.disabled).toBe(true);

    expect((await agent.put('/tips/preference').send({ disabled: false })).status).toBe(200);
    expect((await agent.get('/auth/me')).body.user.tipsDisabled).toBe(false);
  });

  it('calcula sinais da própria conta sem expor conteúdo clínico', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: PATIENT } });
    const patient = await loginAgent(PATIENT);
    await prisma.user.update({
      where: { id: user.id },
      data: { createdAt: new Date('2026-12-01T15:00:00.000Z'), twoFactorEmail: true },
    });
    await prisma.thoughtRecord.create({
      data: {
        userId: user.id,
        situationDate: new Date('2026-12-04T00:00:00.000Z'),
        situation: 'Situação fictícia',
        automaticThought: 'Pensamento fictício',
        behavior: 'Comportamento fictício',
        consequence: 'Consequência fictícia',
        beliefLevel: 6,
      },
    });
    await prisma.patientAbout.create({
      data: { userId: user.id, aboutMe: 'Texto fictício do Sobre mim' },
    });

    const state = await patient.get('/tips');
    expect(state.status).toBe(200);
    expect(state.body.signals).toEqual({
      accountAgeDays: 4,
      patientRecordsCount: 1,
      hasAboutMe: true,
      has2fa: true,
    });

    // Conta só de terapeuta não conta registros de paciente.
    const therapist = await loginAgent(THERAPIST);
    const therapistState = await therapist.get('/tips');
    expect(therapistState.status).toBe(200);
    expect(therapistState.body.signals.patientRecordsCount).toBe(0);
    expect(therapistState.body.signals.hasAboutMe).toBe(false);
  });

  it('CHECK da tabela SeenTip barra tipId vazio ou acima de 64 caracteres', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: PATIENT } });

    await expect(
      prisma.seenTip.create({ data: { userId: user.id, tipId: '' } }),
    ).rejects.toThrow();

    await expect(
      prisma.seenTip.create({ data: { userId: user.id, tipId: 'a'.repeat(65) } }),
    ).rejects.toThrow();
  });
});
