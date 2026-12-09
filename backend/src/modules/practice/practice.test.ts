import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { env } from '../../config/env.js';
import type { ProfessionalKind } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { practicePrivacyNotice } from './practice-privacy.js';

const PSYCHOLOGIST = 'psicologa-consultorio@faisca.test';
const PSYCHIATRIST = 'psiquiatra-consultorio@faisca.test';
const PATIENT = 'paciente-consultorio@faisca.test';
const OUTSIDE = 'fora-do-piloto@faisca.test';
const acceptedNotice = { version: practicePrivacyNotice.version, accepted: true };
const configuredEmails = env.PRACTICE_ACCESS_EMAILS;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  await resetDatabase();
  env.PRACTICE_ACCESS_EMAILS = `  ${PSYCHOLOGIST.toUpperCase()} ,${PSYCHIATRIST}, ${PATIENT}, `;
  app = createApp({ mailer: new FakeMailer() });
});

afterEach(() => {
  env.PRACTICE_ACCESS_EMAILS = configuredEmails;
});

async function signIn(email: string, professionalKind?: ProfessionalKind, verification?: 'email' | 'totp') {
  const user = await createConfirmedUser({
    email,
    patient: !professionalKind,
    therapist: !!professionalKind,
    professionalKind,
  });
  const agent = request.agent(app);
  await agent.post('/auth/login').send({ email, password: 'senha-ficticia-123' }).expect(200);
  // A verificação em duas etapas é testada no módulo de autenticação. Aqui, isolamos o
  // comportamento das rotas do Consultório em relação ao estado atual da conta.
  if (verification) {
    await prisma.user.update({
      where: { id: user.id },
      data: verification === 'email' ? { twoFactorEmail: true } : { totpEnabledAt: new Date() },
    });
  }
  return { agent, id: user.id };
}

describe('autorização do Consultório (DEC-170)', () => {
  it('exige uma sessão válida para ver o aviso, aceitar ou acessar', async () => {
    await request(app).get('/practice/privacy').expect(401);
    await request(app).put('/practice/privacy').send(acceptedNotice).expect(401);
    await request(app).get('/practice/access').expect(401);
  });

  it('bloqueia paciente convidado e profissional fora da lista, mesmo com 2FA', async () => {
    const patient = await signIn(PATIENT, undefined, 'email');
    const outside = await signIn(OUTSIDE, 'PSICOLOGIA', 'email');
    for (const { agent } of [patient, outside]) {
      await agent.get('/practice/privacy').expect(403);
      await agent.put('/practice/privacy').send(acceptedNotice).expect(403);
      await agent.get('/practice/access').expect(403);
    }
    expect(await prisma.practicePrivacyAcceptance.count()).toBe(0);
  });

  it('exige 2FA da profissional convidada também para ler e aceitar o aviso', async () => {
    const { agent } = await signIn(PSYCHOLOGIST, 'PSICOLOGIA');
    const notice = await agent.get('/practice/privacy').expect(403);
    expect(notice.body.error.code).toBe('PRACTICE_TWO_FACTOR_REQUIRED');
    await agent.put('/practice/privacy').send(acceptedNotice).expect(403);
    await agent.get('/practice/access').expect(403);
  });

  it('aceita individualmente a psicóloga e a psiquiatra após o aceite próprio', async () => {
    const psychologist = await signIn(PSYCHOLOGIST, 'PSICOLOGIA', 'email');
    const psychiatrist = await signIn(PSYCHIATRIST, 'PSIQUIATRIA', 'totp');
    const blocked = await psychologist.agent.get('/practice/access').expect(403);
    expect(blocked.body.error.code).toBe('PRACTICE_PRIVACY_REQUIRED');
    const notice = await psychologist.agent.get('/practice/privacy').expect('Cache-Control', 'no-store').expect(200);
    expect(notice.body).toEqual({ ...practicePrivacyNotice, accepted: false });

    await psychologist.agent.put('/practice/privacy').send(acceptedNotice).expect(204);
    await psychologist.agent.get('/practice/access').expect(204);
    const accepted = await psychologist.agent.get('/practice/privacy').expect(200);
    expect(accepted.body.accepted).toBe(true);

    await psychiatrist.agent.get('/practice/access').expect(403);
    await psychiatrist.agent.put('/practice/privacy').send(acceptedNotice).expect(204);
    await psychiatrist.agent.get('/practice/access').expect(204);
    expect(await prisma.practicePrivacyAcceptance.count()).toBe(2);
  });

  it('exige aceite explícito da versão atual e preserva a primeira data', async () => {
    const { agent, id } = await signIn(PSYCHOLOGIST, 'PSICOLOGIA', 'email');
    await prisma.practicePrivacyAcceptance.create({
      data: { professionalId: id, version: '2026-12.0' },
    });
    await agent.get('/practice/access').expect(403);
    await agent.put('/practice/privacy').send({ ...acceptedNotice, version: '2026-12.0' }).expect(409);
    await agent.put('/practice/privacy').send({ version: acceptedNotice.version }).expect(400);
    await agent.put('/practice/privacy').send({ ...acceptedNotice, professionalId: id }).expect(400);

    await agent.put('/practice/privacy').send(acceptedNotice).expect(204);
    const where = { professionalId_version: { professionalId: id, version: acceptedNotice.version } };
    const first = await prisma.practicePrivacyAcceptance.findUniqueOrThrow({ where });
    await agent.put('/practice/privacy').send(acceptedNotice).expect(204);
    expect(await prisma.practicePrivacyAcceptance.findUniqueOrThrow({ where })).toEqual(first);
  });

  it('revoga o acesso na próxima requisição se a profissional perder o convite ou o 2FA', async () => {
    const { agent, id } = await signIn(PSYCHOLOGIST, 'PSICOLOGIA', 'email');
    await agent.put('/practice/privacy').send(acceptedNotice).expect(204);
    await agent.get('/practice/access').expect(204);

    env.PRACTICE_ACCESS_EMAILS = '';
    await agent.get('/practice/access').expect(403);
    env.PRACTICE_ACCESS_EMAILS = PSYCHOLOGIST;
    await agent.get('/practice/access').expect(204);

    await prisma.user.update({ where: { id }, data: { twoFactorEmail: false } });
    const revoked = await agent.get('/practice/access').expect(403);
    expect(revoked.body.error.code).toBe('PRACTICE_TWO_FACTOR_REQUIRED');
    expect(await prisma.practicePrivacyAcceptance.count({ where: { professionalId: id } })).toBe(1);
  });

  it('apaga o comprovante ao excluir a conta', async () => {
    const { agent, id } = await signIn(PSYCHOLOGIST, 'PSICOLOGIA', 'email');
    await agent.put('/practice/privacy').send(acceptedNotice).expect(204);
    await prisma.user.delete({ where: { id } });
    expect(await prisma.practicePrivacyAcceptance.count()).toBe(0);
    await agent.get('/practice/access').expect(401);
  });
});
