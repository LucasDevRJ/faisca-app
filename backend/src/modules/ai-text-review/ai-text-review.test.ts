import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { TEXT_REVIEW_CONSENT_VERSION } from './ai-text-review.config.js';
import type { TextReviewProvider } from './ai-text-review.provider.js';
import { createAiTextReviewService } from './ai-text-review.service.js';

const ORIGINAL_TEXT = 'hoje foi mto cansativo no trabalho mas consegui fazer a pausa q combinamos';
const REVIEWED_TEXT = 'Hoje foi muito cansativo no trabalho, mas consegui fazer a pausa que combinamos.';

const VALID_INPUT = {
  text: ORIGINAL_TEXT,
  field: 'ACTIVITY_OBSERVATION',
  consentVersion: TEXT_REVIEW_CONSENT_VERSION,
  accepted: true,
} as const;

const provider = vi.fn<TextReviewProvider>(async () => ({
  raw: { reviewedText: REVIEWED_TEXT },
  model: 'modelo-ficticio',
  inputTokens: 80,
  outputTokens: 30,
}));

let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  await resetDatabase();
  provider.mockClear();
  app = createApp({ mailer: new FakeMailer(), textReviewProvider: provider });
});

async function login(options: { patient?: boolean; therapist?: boolean; email?: string } = {}) {
  const { patient = true, therapist = false, email } = options;
  const user = await createConfirmedUser({
    email: email ?? (patient ? 'revisao-paciente@faisca.test' : 'revisao-profissional@faisca.test'),
    patient,
    therapist,
  });
  const agent = request.agent(app);
  const session = await agent.post('/auth/login').send({ email: user.email, password: 'senha-ficticia-123' });
  expect(session.status).toBe(200);
  const sessionCookie = String(session.headers['set-cookie']?.[0]).split(';')[0]!;
  let csrfToken: string | undefined;
  if (patient) {
    const token = await agent.get('/ai-text-review/csrf');
    expect(token.status).toBe(200);
    csrfToken = token.body.csrfToken as string;
    agent.set('X-CSRF-Token', csrfToken);
  }
  return { user, agent, csrfToken, sessionCookie };
}

describe('autorização (regra 1)', () => {
  it('sem sessão retorna 401 em todas as rotas sem chamar o provedor', async () => {
    expect((await request(app).get('/ai-text-review/csrf')).status).toBe(401);
    expect((await request(app).post('/ai-text-review/review').send(VALID_INPUT)).status).toBe(401);
    expect(provider).not.toHaveBeenCalled();
  });

  it('conta só de terapeuta recebe 403 PATIENT_PROFILE_REQUIRED e nada é gravado', async () => {
    const { user, agent } = await login({ patient: false, therapist: true });
    const csrfRes = await agent.get('/ai-text-review/csrf');
    expect(csrfRes.status).toBe(403);
    expect(csrfRes.body.error.code).toBe('PATIENT_PROFILE_REQUIRED');

    const reviewRes = await agent.post('/ai-text-review/review').send(VALID_INPUT);
    expect(reviewRes.status).toBe(403);
    expect(reviewRes.body.error.code).toBe('PATIENT_PROFILE_REQUIRED');
    expect(provider).not.toHaveBeenCalled();
    expect(await prisma.aiTextReviewUsage.count({ where: { userId: user.id } })).toBe(0);
  });

  it('conta com perfis de paciente e terapeuta pode usar no contexto próprio de paciente', async () => {
    const { agent } = await login({ patient: true, therapist: true, email: 'revisao-ambos@faisca.test' });
    const res = await agent.post('/ai-text-review/review').send(VALID_INPUT);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'OK', reviewedText: REVIEWED_TEXT, changed: true });
  });

  it('rejeita CSRF ausente, alterado ou copiado de outra conta/sessão antes de consumir cota', async () => {
    const { user, agent, csrfToken, sessionCookie } = await login();
    const other = await login({ email: 'revisao-outro@faisca.test' });

    expect((await request(app).post('/ai-text-review/review').set('Cookie', sessionCookie).send(VALID_INPUT)).status).toBe(
      403,
    );
    expect((await agent.post('/ai-text-review/review').set('X-CSRF-Token', 'alterado').send(VALID_INPUT)).status).toBe(
      403,
    );
    expect(
      (
        await request(app)
          .post('/ai-text-review/review')
          .set('Cookie', [sessionCookie, `faisca_text_review_csrf=${other.csrfToken}`])
          .set('X-CSRF-Token', other.csrfToken!)
          .send(VALID_INPUT)
      ).status,
    ).toBe(403);

    // Token de outro login da mesma conta também é recusado
    const anotherSession = request.agent(app);
    await anotherSession.post('/auth/login').send({ email: user.email, password: 'senha-ficticia-123' });
    const copied = (await anotherSession.get('/ai-text-review/csrf')).body.csrfToken as string;
    expect(copied).not.toBe(csrfToken);
    expect(
      (
        await request(app)
          .post('/ai-text-review/review')
          .set('Cookie', [sessionCookie, `faisca_text_review_csrf=${copied}`])
          .set('X-CSRF-Token', copied)
          .send(VALID_INPUT)
      ).status,
    ).toBe(403);

    expect(provider).not.toHaveBeenCalled();
    expect(await prisma.aiTextReviewUsage.count({ where: { userId: user.id } })).toBe(0);
  });

  it('rejeita userId/patientId no corpo e campos fora da lista (ex.: pensamento automático e Sobre mim)', async () => {
    const { agent } = await login();

    expect((await agent.post('/ai-text-review/review').send({ ...VALID_INPUT, userId: 'outro' })).status).toBe(400);
    expect((await agent.post('/ai-text-review/review').send({ ...VALID_INPUT, patientId: 'outro' })).status).toBe(400);
    expect((await agent.post('/ai-text-review/review').send({ ...VALID_INPUT, field: 'AUTOMATIC_THOUGHT' })).status).toBe(
      400,
    );
    expect((await agent.post('/ai-text-review/review').send({ ...VALID_INPUT, field: 'ABOUT_ME' })).status).toBe(400);
    expect(provider).not.toHaveBeenCalled();
  });

  it('rejeita aceite inválido, versão errada e texto fora dos limites do campo', async () => {
    const { agent } = await login({ email: 'revisao-limites@faisca.test' });

    expect((await agent.post('/ai-text-review/review').send({ ...VALID_INPUT, accepted: false })).status).toBe(400);
    expect((await agent.post('/ai-text-review/review').send({ ...VALID_INPUT, consentVersion: 'antiga' })).status).toBe(
      400,
    );
    expect((await agent.post('/ai-text-review/review').send({ ...VALID_INPUT, text: 'curto demais' })).status).toBe(400);
    expect(
      (await agent.post('/ai-text-review/review').send({ ...VALID_INPUT, text: 'a'.repeat(5001) })).status,
    ).toBe(400);
    expect(
      (
        await agent
          .post('/ai-text-review/review')
          .send({ ...VALID_INPUT, field: 'TASK_RESPONSE', text: 'a'.repeat(10001) })
      ).status,
    ).toBe(400);
    expect(provider).not.toHaveBeenCalled();
  });

  it('aplica rate limit de 5 requisições por minuto por conta', async () => {
    const { agent } = await login({ email: 'revisao-rate-limit@faisca.test' });
    for (let i = 0; i < 5; i++) {
      expect((await agent.post('/ai-text-review/review').send(VALID_INPUT)).status).toBe(200);
    }
    const sixth = await agent.post('/ai-text-review/review').send(VALID_INPUT);
    expect(sixth.status).toBe(429);
    expect(provider).toHaveBeenCalledTimes(5);
  });

  it('quando desligada, retorna 503 para paciente e mantém 401/403 para sem sessão e terapeuta', async () => {
    app = createApp({ mailer: new FakeMailer(), textReviewProvider: undefined });
    expect((await request(app).post('/ai-text-review/review').send(VALID_INPUT)).status).toBe(401);

    const therapist = await login({ patient: false, therapist: true, email: 'desligada-prof@faisca.test' });
    expect((await therapist.agent.post('/ai-text-review/review').send(VALID_INPUT)).status).toBe(403);

    const patient = await login({ email: 'desligada-pac@faisca.test' });
    const res = await patient.agent.post('/ai-text-review/review').send(VALID_INPUT);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_TEXT_REVIEW_DISABLED');
  });

  it('emite CSRF com Cache-Control no-store e resposta de revisão sem userId', async () => {
    const { agent } = await login();
    const csrfRes = await agent.get('/ai-text-review/csrf');
    expect(csrfRes.headers['cache-control']).toBe('no-store');

    const res = await agent.post('/ai-text-review/review').send(VALID_INPUT);
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('userId');
  });
});

describe('filtro de crise, conferência no servidor e cotas', () => {
  it('não envia texto com tema de crise à IA, não consome cota e não loga userId nem área clínica (regra 7)', async () => {
    const { user, agent } = await login();
    const infoSpy = vi.spyOn(logger, 'info');
    try {
      const res = await agent.post('/ai-text-review/review').send({
        ...VALID_INPUT,
        text: 'hoje passei o dia pensando em nao quero\nmais viver e fiquei muito mal',
      });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        status: 'SKIPPED_SENSITIVE',
        reviewedText: null,
        changed: false,
        message: 'Mantivemos seu texto exatamente como você escreveu.',
      });
      expect(provider).not.toHaveBeenCalled();
      expect(await prisma.aiTextReviewUsage.count({ where: { userId: user.id } })).toBe(0);
      expect(await prisma.aiTextReviewMonthlyUsage.count()).toBe(0);

      for (const call of infoSpy.mock.calls) {
        const payload = call[0] as Record<string, unknown>;
        expect(payload).not.toHaveProperty('userId');
        expect(payload).not.toHaveProperty('field');
        expect(JSON.stringify(call)).not.toContain(user.id);
      }
    } finally {
      infoSpy.mockRestore();
    }
  });

  it('grava apenas a contagem e o comprovante do aceite, nunca o texto enviado nem o revisado', async () => {
    const { user, agent } = await login();
    const res = await agent.post('/ai-text-review/review').send(VALID_INPUT);
    expect(res.status).toBe(200);

    const usage = await prisma.aiTextReviewUsage.findFirstOrThrow({ where: { userId: user.id } });
    expect(usage.count).toBe(1);
    expect(usage.consentVersion).toBe(TEXT_REVIEW_CONSENT_VERSION);
    expect(Object.keys(usage)).not.toContain('text');
    expect(Object.keys(usage)).not.toContain('reviewedText');

    const monthly = await prisma.aiTextReviewMonthlyUsage.findFirstOrThrow();
    expect(monthly.calls).toBe(1);
  });

  it('devolve NO_CHANGES quando a IA retorna o texto igual ao original', async () => {
    provider.mockResolvedValueOnce({
      raw: { reviewedText: ORIGINAL_TEXT },
      model: 'modelo-ficticio',
      inputTokens: 50,
      outputTokens: 30,
    });
    const { agent } = await login();
    const res = await agent.post('/ai-text-review/review').send(VALID_INPUT);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: 'NO_CHANGES',
      reviewedText: ORIGINAL_TEXT,
      changed: false,
      message: 'Seu texto já está bem claro; não sugerimos alterações.',
    });
  });

  it('descarta sugestão quando a IA reescreve estilo ou inventa palavras e não loga userId nem motivo sensível', async () => {
    provider.mockResolvedValueOnce({
      raw: {
        reviewedText: 'O expediente de hoje foi exaustivo, porém consegui realizar o intervalo combinado previamente.',
      },
      model: 'modelo-ficticio',
      inputTokens: 60,
      outputTokens: 40,
    });
    const { user, agent } = await login();
    const infoSpy = vi.spyOn(logger, 'info');
    try {
      const res = await agent.post('/ai-text-review/review').send(VALID_INPUT);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        status: 'REJECTED',
        reviewedText: null,
        changed: false,
        message: 'Não consegui revisar sem mexer nas suas palavras. Seu texto continua como você escreveu.',
      });
      for (const call of infoSpy.mock.calls) {
        const payload = call[0] as Record<string, unknown>;
        expect(payload).not.toHaveProperty('userId');
        expect(payload).not.toHaveProperty('field');
        expect(payload).not.toHaveProperty('validationReason');
        expect(JSON.stringify(call)).not.toContain(user.id);
      }
    } finally {
      infoSpy.mockRestore();
    }
  });

  it('reserva exatamente o limite diário mesmo em chamadas simultâneas e isola contas', async () => {
    const { user } = await login();
    const other = await createConfirmedUser({ email: 'revisao-outra-conta@faisca.test' });
    const service = createAiTextReviewService(provider, { dailyLimit: 3, monthlyLimit: 50 });

    const results = await Promise.allSettled(Array.from({ length: 5 }, () => service.review(user.id, VALID_INPUT)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    const rejected = results.filter((r) => r.status === 'rejected').map((r) => r.reason);
    expect(rejected).toHaveLength(2);
    for (const err of rejected) {
      expect(err).toMatchObject({ statusCode: 429, code: 'AI_TEXT_REVIEW_DAILY_LIMIT' });
    }
    expect(provider).toHaveBeenCalledTimes(3);

    // Outra conta continua com cota própria.
    const otherRes = await service.review(other.id, VALID_INPUT);
    expect(otherRes.status).toBe('OK');
  });

  it('respeita o teto mensal global sem queimar a cota diária do usuário em rollback', async () => {
    const { user } = await login();
    const service = createAiTextReviewService(provider, { dailyLimit: 15, monthlyLimit: 1 });

    await expect(service.review(user.id, VALID_INPUT)).resolves.toMatchObject({ status: 'OK' });
    await expect(service.review(user.id, VALID_INPUT)).rejects.toMatchObject({
      statusCode: 503,
      code: 'AI_TEXT_REVIEW_UNAVAILABLE',
    });

    const usage = await prisma.aiTextReviewUsage.findFirstOrThrow({ where: { userId: user.id } });
    expect(usage.count).toBe(1);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it('limpa contagens com mais de 30 dias e apaga em cascata quando a conta é excluída', async () => {
    const { user } = await login();
    const oldDay = dateOnlyToDate(todayInAppZone());
    oldDay.setUTCDate(oldDay.getUTCDate() - 35);
    await prisma.aiTextReviewUsage.create({
      data: { userId: user.id, day: oldDay, count: 15, consentVersion: TEXT_REVIEW_CONSENT_VERSION },
    });

    const service = createAiTextReviewService(provider, { dailyLimit: 15, monthlyLimit: 100 });
    await expect(service.review(user.id, VALID_INPUT)).resolves.toMatchObject({ status: 'OK' });

    const remaining = await prisma.aiTextReviewUsage.findMany({ where: { userId: user.id } });
    expect(remaining).toHaveLength(1);
    expect(remaining[0]!.count).toBe(1);

    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.aiTextReviewUsage.count({ where: { userId: user.id } })).toBe(0);
  });
});
