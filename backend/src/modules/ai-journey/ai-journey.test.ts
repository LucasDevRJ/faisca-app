import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { dateOnlyToDate } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import type { JourneyProvider } from './ai-journey.provider.js';
import { ABOUT_ME_CODE } from './ai-journey.validate.js';

// Minha jornada com IA (DEC-173): autorização (regra 1), consentimento, base mínima,
// intervalo de 30 dias, teto mensal e filtragem de registros apagados. Dados fictícios (regra 5).
const PASSWORD = 'senha-ficticia-123';
const VERSION = '2026-12.10';
const OLD_VERSION = '2026-12.2';
const PATIENT = 'paciente-jornada@faisca.test';
const OTHER_PATIENT = 'outra-paciente-jornada@faisca.test';
const PSYCHOLOGIST = 'psicologa-jornada@faisca.test';
const PSYCHIATRIST = 'psiquiatra-jornada@faisca.test';
const OUTSIDER = 'outra-psicologa-jornada@faisca.test';

let now = new Date('2026-12-13T15:00:00.000Z');
let patientId: string;
let psychologistId: string;
let psychiatristId: string;

function makeProvider(response?: Partial<Awaited<ReturnType<JourneyProvider>>>): JourneyProvider {
  return vi.fn(async () => ({
    raw: {
      itens: [
        {
          secao: 'MUDOU' as const,
          tipo: 'MUDANCA' as const,
          texto: 'Nos últimos meses apareceram mais registros de pausas e caminhadas.',
          fontes: ['r1', 'r3'],
        },
        {
          secao: 'SOBRE_MIM' as const,
          tipo: 'SOBRE_MIM' as const,
          texto: 'Seu objetivo de criar uma rotina mais leve aparece conectado às suas atividades.',
          fontes: [ABOUT_ME_CODE, 'r2'],
        },
      ],
      sensiveis: [],
    },
    model: 'gpt-test',
    inputTokens: 500,
    outputTokens: 120,
    ...response,
  }));
}

async function loginAgent(email: string, app: ReturnType<typeof createApp>) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

async function csrfHeader(agent: ReturnType<typeof request.agent>) {
  const res = await agent.get('/ai-journey/csrf');
  expect(res.status).toBe(200);
  return { 'X-CSRF-Token': res.body.csrfToken as string };
}

// Semeia 22 registros distribuídos em 3 meses (> 60 dias) e 2 áreas + "Sobre mim".
async function seedEligibleHistory(userId: string) {
  await prisma.patientAbout.create({
    data: {
      userId,
      aboutMe: 'Rotina fictícia de trabalho remoto.',
      goals: 'Criar pausas durante a semana.',
      habits: 'Dormir mais cedo.',
    },
  });

  const dates = [
    '2026-09-05', '2026-09-12', '2026-09-19', '2026-09-25', '2026-09-28',
    '2026-10-03', '2026-10-10', '2026-10-17', '2026-10-24', '2026-10-30',
    '2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25', '2026-11-29',
    '2026-12-02', '2026-12-04', '2026-12-06', '2026-12-08', '2026-12-10', // data-fixa-ok: relativa ao now inventado do teste
  ];

  for (let i = 0; i < dates.length; i++) {
    const d = dateOnlyToDate(dates[i]!);
    if (i % 2 === 0) {
      await prisma.activity.create({
        data: {
          userId,
          name: `Caminhada fictícia ${i + 1}`,
          activityDate: d,
          status: 'CONCLUIDA',
          wantBefore: 6,
          pleasure: 7,
          achievement: 7,
        },
      });
    } else {
      await prisma.dailyCheckIn.create({
        data: {
          userId,
          checkInDate: d,
          mood: i < 10 ? 6 : 8,
          sleepQuality: i < 10 ? 5 : 7,
          moodWord: 'ficticio',
        },
      });
    }
  }
}

beforeEach(async () => {
  await resetDatabase();
  now = new Date('2026-12-13T15:00:00.000Z');
  patientId = (await createConfirmedUser({ email: PATIENT, privacyVersion: VERSION })).id;
  await createConfirmedUser({ email: OTHER_PATIENT, privacyVersion: VERSION });
  psychologistId = (
    await createConfirmedUser({
      email: PSYCHOLOGIST,
      patient: false,
      therapist: true,
      privacyVersion: VERSION,
      professionalKind: 'PSICOLOGIA',
    })
  ).id;
  psychiatristId = (
    await createConfirmedUser({
      email: PSYCHIATRIST,
      patient: false,
      therapist: true,
      privacyVersion: VERSION,
      professionalKind: 'PSIQUIATRIA',
    })
  ).id;
  await createConfirmedUser({
    email: OUTSIDER,
    patient: false,
    therapist: true,
    privacyVersion: VERSION,
    professionalKind: 'PSICOLOGIA',
  });
});

describe('autorização (regra 1)', () => {
  it('sem sessão: 401 em todas as rotas', async () => {
    const app = createApp({ mailer: new FakeMailer(), aiJourneyEnabled: true, journeyProvider: makeProvider() });
    expect((await request(app).get('/ai-journey')).status).toBe(401);
    expect((await request(app).put('/ai-journey/consent').send({ consent: true })).status).toBe(401);
    expect((await request(app).post('/ai-journey/generate')).status).toBe(401);
  });

  it('conta só de profissional: 403 em todas as rotas', async () => {
    const app = createApp({ mailer: new FakeMailer(), aiJourneyEnabled: true, journeyProvider: makeProvider() });
    const agent = await loginAgent(PSYCHOLOGIST, app);
    expect((await agent.get('/ai-journey')).status).toBe(403);
    expect((await agent.put('/ai-journey/consent').send({ consent: true })).status).toBe(403);
    expect((await agent.post('/ai-journey/generate')).status).toBe(403);
  });

  it('exige X-CSRF-Token válido em consentimento e geração', async () => {
    const app = createApp({ mailer: new FakeMailer(), aiJourneyEnabled: true, journeyProvider: makeProvider() });
    const agent = await loginAgent(PATIENT, app);
    const noTokenConsent = await agent.put('/ai-journey/consent').send({ consent: true });
    expect(noTokenConsent.status).toBe(403);
    expect(noTokenConsent.body.error.code).toBe('JOURNEY_CSRF_INVALID');

    const noTokenGenerate = await agent.post('/ai-journey/generate');
    expect(noTokenGenerate.status).toBe(403);
    expect(noTokenGenerate.body.error.code).toBe('JOURNEY_CSRF_INVALID');
  });

  it('isolamento entre pacientes: outro paciente nunca vê a leitura alheia', async () => {
    const provider = makeProvider();
    const app = createApp({
      mailer: new FakeMailer(),
      aiJourneyEnabled: true,
      journeyProvider: provider,
      aiJourneyClock: () => now,
    });
    await seedEligibleHistory(patientId);

    const agentA = await loginAgent(PATIENT, app);
    const headersA = await csrfHeader(agentA);
    expect((await agentA.put('/ai-journey/consent').set(headersA).send({ consent: true })).status).toBe(200);
    expect((await agentA.post('/ai-journey/generate').set(headersA)).status).toBe(201);

    const agentB = await loginAgent(OTHER_PATIENT, app);
    const headersB = await csrfHeader(agentB);
    expect((await agentB.put('/ai-journey/consent').set(headersB).send({ consent: true })).status).toBe(200);
    const stateB = await agentB.get('/ai-journey');
    expect(stateB.status).toBe(200);
    expect(stateB.body.analyses).toHaveLength(0);
  });
});

describe('privacidade, consentimento e fluxo completo', () => {
  it('exige aceite da versão com aiJourney para ligar e apaga leituras ao desligar', async () => {
    const oldUserEmail = 'antigo-jornada@faisca.test';
    await createConfirmedUser({ email: oldUserEmail, privacyVersion: OLD_VERSION });
    const app = createApp({
      mailer: new FakeMailer(),
      aiJourneyEnabled: true,
      journeyProvider: makeProvider(),
      aiJourneyClock: () => now,
    });

    const oldAgent = await loginAgent(oldUserEmail, app);
    const oldHeaders = await csrfHeader(oldAgent);
    const blocked = await oldAgent.put('/ai-journey/consent').set(oldHeaders).send({ consent: true });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('PRIVACY_CONSENT_REQUIRED');

    await seedEligibleHistory(patientId);
    const agent = await loginAgent(PATIENT, app);
    const headers = await csrfHeader(agent);
    expect((await agent.put('/ai-journey/consent').set(headers).send({ consent: true })).status).toBe(200);
    expect((await agent.post('/ai-journey/generate').set(headers)).status).toBe(201);
    expect(await prisma.patientJourneyAnalysis.count({ where: { userId: patientId } })).toBe(1);

    const off = await agent.put('/ai-journey/consent').set(headers).send({ consent: false });
    expect(off.status).toBe(200);
    expect(off.body.consented).toBe(false);
    expect(await prisma.patientJourneyAnalysis.count({ where: { userId: patientId } })).toBe(0);
  });

  it('retorna BASE_INSUFICIENTE sem chamar o provedor quando histórico tem menos de 60 dias', async () => {
    const provider = makeProvider();
    const app = createApp({
      mailer: new FakeMailer(),
      aiJourneyEnabled: true,
      journeyProvider: provider,
      aiJourneyClock: () => now,
    });

    await prisma.activity.create({
      data: {
        userId: patientId,
        name: 'Atividade única',
        activityDate: dateOnlyToDate('2026-12-10'), // data-fixa-ok: relativa ao now inventado do teste
        status: 'CONCLUIDA',
        wantBefore: 5,
        pleasure: 7,
        achievement: 7,
      },
    });

    const agent = await loginAgent(PATIENT, app);
    const headers = await csrfHeader(agent);
    await agent.put('/ai-journey/consent').set(headers).send({ consent: true });
    const res = await agent.post('/ai-journey/generate').set(headers);
    expect(res.status).toBe(201);
    expect(res.body.analysis.status).toBe('BASE_INSUFICIENTE');
    expect(res.body.analysis.content).toBeNull();
    expect(provider).not.toHaveBeenCalled();
  });

  it('gera PRONTA com métricas mensais e Sobre mim, aplica intervalo de 30 dias e libera depois', async () => {
    const provider = makeProvider();
    const app = createApp({
      mailer: new FakeMailer(),
      aiJourneyEnabled: true,
      journeyProvider: provider,
      aiJourneyClock: () => now,
    });
    await seedEligibleHistory(patientId);

    const agent = await loginAgent(PATIENT, app);
    const headers = await csrfHeader(agent);
    await agent.put('/ai-journey/consent').set(headers).send({ consent: true });

    const first = await agent.post('/ai-journey/generate').set(headers);
    expect(first.status).toBe(201);
    expect(first.body.analysis.status).toBe('PRONTA');
    expect(first.body.analysis.base.hasAboutMe).toBe(true);
    expect(first.body.analysis.monthlyMetrics.length).toBeGreaterThanOrEqual(3);
    expect(first.body.analysis.content.sections.some((s: { key: string; items: unknown[] }) => s.key === 'SOBRE_MIM' && s.items.length === 1)).toBe(true);

    // Antes de 30 dias -> 429
    const tooSoon = await agent.post('/ai-journey/generate').set(headers);
    expect(tooSoon.status).toBe(429);
    expect(tooSoon.body.error.code).toBe('AI_JOURNEY_COOLDOWN');

    // Após 31 dias -> gera normalmente
    now = new Date('2027-01-13T16:00:00.000Z');
    const second = await agent.post('/ai-journey/generate').set(headers);
    expect(second.status).toBe(201);
    expect(second.body.analysis.status).toBe('PRONTA');
  });

  it('respeita teto mensal global (503) e falha do provedor (502) não trava o intervalo de 30 dias', async () => {
    const failingProvider: JourneyProvider = vi.fn(async () => {
      throw new Error('erro simulado');
    });
    const appFail = createApp({
      mailer: new FakeMailer(),
      aiJourneyEnabled: true,
      journeyProvider: failingProvider,
      aiJourneyMonthlyLimit: 10,
      aiJourneyClock: () => now,
    });
    await seedEligibleHistory(patientId);

    const agentFail = await loginAgent(PATIENT, appFail);
    const headersFail = await csrfHeader(agentFail);
    await agentFail.put('/ai-journey/consent').set(headersFail).send({ consent: true });
    const failed = await agentFail.post('/ai-journey/generate').set(headersFail);
    expect(failed.status).toBe(502);
    expect(failed.body.error.code).toBe('AI_JOURNEY_PROVIDER_FAILED');

    // Agora com provedor saudável, pode tentar de novo sem espera de 30 dias
    const appOk = createApp({
      mailer: new FakeMailer(),
      aiJourneyEnabled: true,
      journeyProvider: makeProvider(),
      aiJourneyMonthlyLimit: 10,
      aiJourneyClock: () => now,
    });
    const agentOk = await loginAgent(PATIENT, appOk);
    const headersOk = await csrfHeader(agentOk);
    const ok = await agentOk.post('/ai-journey/generate').set(headersOk);
    expect(ok.status).toBe(201);

    // Teto mensal atingido (0 restante) -> 503
    now = new Date('2027-01-15T16:00:00.000Z');
    const appZero = createApp({
      mailer: new FakeMailer(),
      aiJourneyEnabled: true,
      journeyProvider: makeProvider(),
      aiJourneyMonthlyLimit: 0,
      aiJourneyClock: () => now,
    });
    const agentZero = await loginAgent(PATIENT, appZero);
    const headersZero = await csrfHeader(agentZero);
    const limited = await agentZero.post('/ai-journey/generate').set(headersZero);
    expect(limited.status).toBe(503);
    expect(limited.body.error.code).toBe('AI_JOURNEY_LIMIT_REACHED');
  });
});

describe('compartilhamento opcional com a psicóloga (Regra 1, DEC-174)', () => {
  it('só psicóloga vinculada vê após o paciente compartilhar, respeitando as áreas liberadas no vínculo', async () => {
    const app = createApp({
      mailer: new FakeMailer(),
      aiJourneyEnabled: true,
      journeyProvider: makeProvider(),
      aiJourneyClock: () => now,
    });
    await seedEligibleHistory(patientId);

    // Vínculo com psicóloga liberando apenas ACTIVITIES (sem ABOUT_ME e sem SLEEP_MOOD).
    const psychLink = await createTestLink({
      patientId,
      therapistId: psychologistId,
      kind: 'PSICOLOGIA',
      sharedAreas: ['ACTIVITIES'],
    });
    const psychiaLink = await createTestLink({
      patientId,
      therapistId: psychiatristId,
      kind: 'PSIQUIATRIA',
      sharedAreas: ['ACTIVITIES', 'SLEEP_MOOD', 'ABOUT_ME'],
    });

    const patientAgent = await loginAgent(PATIENT, app);
    const headers = await csrfHeader(patientAgent);
    await patientAgent.put('/ai-journey/consent').set(headers).send({ consent: true });
    expect((await patientAgent.post('/ai-journey/generate').set(headers)).status).toBe(201);

    // Antes de compartilhar: psicóloga vê lista vazia e aiJourneyShared = 'OFF'
    const psychAgent = await loginAgent(PSYCHOLOGIST, app);
    const beforeShare = await psychAgent.get(`/therapist/patients/${patientId}/ai-journey`);
    expect(beforeShare.status).toBe(200);
    expect(beforeShare.body.analyses).toHaveLength(0);

    // Tentar compartilhar com psiquiatra -> 409
    const sharePsychia = await patientAgent
      .put('/ai-journey/share')
      .set(headers)
      .send({ linkId: psychiaLink.id, shared: true });
    expect(sharePsychia.status).toBe(409);
    expect(sharePsychia.body.error.code).toBe('AI_JOURNEY_PSYCHOLOGY_ONLY');

    // Compartilhar com psicóloga -> 200
    const shareOk = await patientAgent
      .put('/ai-journey/share')
      .set(headers)
      .send({ linkId: psychLink.id, shared: true });
    expect(shareOk.status).toBe(200);
    expect(shareOk.body.shared).toBe(true);

    // Psicóloga vê a leitura, MAS sem SOBRE_MIM (ABOUT_ME não liberado) e sem humor/sono (SLEEP_MOOD não liberado)
    const afterShare = await psychAgent.get(`/therapist/patients/${patientId}/ai-journey`);
    expect(afterShare.status).toBe(200);
    expect(afterShare.body.analyses).toHaveLength(1);
    const analysis = afterShare.body.analyses[0];
    const sobreMim = analysis.content.sections.find((s: { key: string; items: unknown[] }) => s.key === 'SOBRE_MIM');
    expect(sobreMim.items).toHaveLength(0);
    expect(analysis.monthlyMetrics.every((m: { avgMood: unknown; avgSleepQuality: unknown }) => m.avgMood === null && m.avgSleepQuality === null)).toBe(true);

    // Psiquiatra vinculada e psicóloga sem vínculo -> 403
    const psychiaAgent = await loginAgent(PSYCHIATRIST, app);
    expect((await psychiaAgent.get(`/therapist/patients/${patientId}/ai-journey`)).status).toBe(403);

    const outsiderAgent = await loginAgent(OUTSIDER, app);
    expect((await outsiderAgent.get(`/therapist/patients/${patientId}/ai-journey`)).status).toBe(403);

    // Parar de compartilhar -> psicóloga volta a ver lista vazia na hora
    const unshare = await patientAgent
      .put('/ai-journey/share')
      .set(headers)
      .send({ linkId: psychLink.id, shared: false });
    expect(unshare.status).toBe(200);
    expect(unshare.body.shared).toBe(false);

    const afterUnshare = await psychAgent.get(`/therapist/patients/${patientId}/ai-journey`);
    expect(afterUnshare.status).toBe(200);
    expect(afterUnshare.body.analyses).toHaveLength(0);
  });
});
