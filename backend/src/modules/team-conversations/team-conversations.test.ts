import { createECDH } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { env } from '../../config/env.js';
import { runInline } from '../../lib/background.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { FakePushSender } from '../../test/fake-push-sender.js';
import { coversArea, TEAM_SUPPORT_PRIVACY_VERSION } from '../auth/privacy.js';

const PASSWORD = 'senha-ficticia-123';
const TEAM_EMAIL = 'equipe@faisca.test';
const THERAPIST_EMAIL = 'tereza@faisca.test';
const PSYCHIATRIST_EMAIL = 'paula@faisca.test';
const PATIENT_EMAIL = 'ana@faisca.test';

let mailer: FakeMailer;
let pushSender: FakePushSender;
let app: ReturnType<typeof createApp>;

async function loginAs(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

async function createTeamSupportUser(overrides: { email?: string; with2FA?: boolean; method?: 'email' | 'totp' } = {}) {
  const { email = TEAM_EMAIL, with2FA = true, method = 'email' } = overrides;
  const user = await createConfirmedUser({
    name: 'Equipe Fictícia',
    email,
    password: PASSWORD,
    patient: true,
    therapist: false,
    privacyVersion: TEAM_SUPPORT_PRIVACY_VERSION,
  });
  if (with2FA) {
    await prisma.user.update({
      where: { id: user.id },
      data: method === 'email' ? { twoFactorEmail: true } : { totpEnabledAt: new Date() },
    });
  }
  return user;
}

async function loginTeamWith2FA(email = TEAM_EMAIL, method: 'email' | 'totp' = 'email') {
  const user = await createConfirmedUser({
    name: 'Equipe Fictícia',
    email,
    password: PASSWORD,
    patient: true,
    therapist: false,
    privacyVersion: TEAM_SUPPORT_PRIVACY_VERSION,
  });
  const agent = await loginAs(email);
  await prisma.user.update({
    where: { id: user.id },
    data: method === 'email' ? { twoFactorEmail: true } : { totpEnabledAt: new Date() },
  });
  return { user, agent };
}

function fakePushKeys() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    p256dh: ecdh.getPublicKey().toString('base64url'),
    auth: Buffer.alloc(16, 7).toString('base64url'),
  };
}

beforeEach(async () => {
  await resetDatabase();
  mailer = new FakeMailer();
  pushSender = new FakePushSender();
  app = createApp({ mailer, pushSender, runAfterResponse: runInline });
});

describe('Conversa com a equipe (DEC-156) — autorização, consentimento e isolamento', () => {
  it('exige autenticação (401) em todas as rotas de profissional e equipe', async () => {
    const fakeId = '00000000-0000-4000-8000-000000000001';
    expect((await request(app).get('/therapist/team-conversation')).status).toBe(401);
    expect((await request(app).get('/therapist/team-conversation/unread')).status).toBe(401);
    expect((await request(app).post('/therapist/team-conversation/messages').send({ topic: 'DUVIDA', body: 'Oi' })).status).toBe(401);
    expect((await request(app).put('/therapist/team-conversation/seen').send({ lastMessageId: fakeId })).status).toBe(401);
    expect((await request(app).delete('/therapist/team-conversation')).status).toBe(401);

    expect((await request(app).get('/team/conversations')).status).toBe(401);
    expect((await request(app).get(`/team/conversations/${fakeId}`)).status).toBe(401);
    expect((await request(app).post(`/team/conversations/${fakeId}/messages`).send({ body: 'Oi' })).status).toBe(401);
    expect((await request(app).put(`/team/conversations/${fakeId}/seen`).send({ lastMessageId: fakeId })).status).toBe(401);
  });

  it('bloqueia conta só de paciente nas rotas de profissional (403)', async () => {
    await createConfirmedUser({
      email: PATIENT_EMAIL,
      password: PASSWORD,
      patient: true,
      therapist: false,
      privacyVersion: TEAM_SUPPORT_PRIVACY_VERSION,
    });
    const agent = await loginAs(PATIENT_EMAIL);

    expect((await agent.get('/therapist/team-conversation')).status).toBe(403);
    expect((await agent.get('/therapist/team-conversation/unread')).status).toBe(403);
    expect((await agent.post('/therapist/team-conversation/messages').send({ topic: 'DUVIDA', body: 'Oi' })).status).toBe(403);
    expect(
      (await agent.put('/therapist/team-conversation/seen').send({ lastMessageId: '00000000-0000-4000-8000-000000000001' })).status,
    ).toBe(403);
    expect((await agent.delete('/therapist/team-conversation')).status).toBe(403);
  });

  it('exige aceite do aviso de privacidade 2026-12.2 (teamSupport) e não libera áreas ainda não publicadas', async () => {
    expect(coversArea(TEAM_SUPPORT_PRIVACY_VERSION, 'teamSupport')).toBe(true);
    expect(coversArea(TEAM_SUPPORT_PRIVACY_VERSION, 'aiSynthesis')).toBe(false);
    expect(coversArea(TEAM_SUPPORT_PRIVACY_VERSION, 'actionVideos')).toBe(false);
    expect(coversArea(TEAM_SUPPORT_PRIVACY_VERSION, 'activityVideos')).toBe(false);

    await createConfirmedUser({
      email: THERAPIST_EMAIL,
      password: PASSWORD,
      patient: false,
      therapist: true,
      privacyVersion: '2026-11.16',
    });
    const agent = await loginAs(THERAPIST_EMAIL);

    const getRes = await agent.get('/therapist/team-conversation');
    expect(getRes.status).toBe(403);
    expect(getRes.body.error.code).toBe('PRIVACY_CONSENT_REQUIRED');

    const unreadRes = await agent.get('/therapist/team-conversation/unread');
    expect(unreadRes.status).toBe(403);

    const postRes = await agent.post('/therapist/team-conversation/messages').send({ topic: 'DUVIDA', body: 'Oi' });
    expect(postRes.status).toBe(403);
    expect(postRes.body.error.code).toBe('PRIVACY_CONSENT_REQUIRED');

    expect(
      (await agent.put('/therapist/team-conversation/seen').send({ lastMessageId: '00000000-0000-4000-8000-000000000001' })).status,
    ).toBe(403);
    expect((await agent.delete('/therapist/team-conversation')).status).toBe(403);
  });

  it('bloqueia conta fora da TEAM_SUPPORT_EMAILS e conta da equipe sem 2FA em todas as rotas /team/conversations (403)', async () => {
    const fakeId = '00000000-0000-4000-8000-000000000001';
    await createConfirmedUser({
      email: THERAPIST_EMAIL,
      password: PASSWORD,
      patient: false,
      therapist: true,
      privacyVersion: TEAM_SUPPORT_PRIVACY_VERSION,
    });
    const therapistAgent = await loginAs(THERAPIST_EMAIL);
    expect((await therapistAgent.get('/team/conversations')).status).toBe(403);
    expect((await therapistAgent.get(`/team/conversations/${fakeId}`)).status).toBe(403);
    expect((await therapistAgent.post(`/team/conversations/${fakeId}/messages`).send({ body: 'Oi' })).status).toBe(403);
    expect((await therapistAgent.put(`/team/conversations/${fakeId}/seen`).send({ lastMessageId: fakeId })).status).toBe(403);

    await createTeamSupportUser({ email: TEAM_EMAIL, with2FA: false });
    const teamNo2FA = await loginAs(TEAM_EMAIL);
    expect((await teamNo2FA.get('/team/conversations')).status).toBe(403);
    expect((await teamNo2FA.get(`/team/conversations/${fakeId}`)).status).toBe(403);
    expect((await teamNo2FA.post(`/team/conversations/${fakeId}/messages`).send({ body: 'Oi' })).status).toBe(403);
    expect((await teamNo2FA.put(`/team/conversations/${fakeId}/seen`).send({ lastMessageId: fakeId })).status).toBe(403);
  });

  it('conta da equipe com 2FA acessa /team/conversations mas continua sem acesso a registros clínicos (Regra 1)', async () => {
    const patient = await createConfirmedUser({
      name: 'Paciente Fictício',
      email: PATIENT_EMAIL,
      password: PASSWORD,
      patient: true,
      therapist: false,
    });
    const { agent: teamAgent } = await loginTeamWith2FA(TEAM_EMAIL, 'email');

    expect((await teamAgent.get('/team/conversations')).status).toBe(200);
    // Conta da equipe não ganha perfil de terapeuta nem acesso clínico (403).
    expect((await teamAgent.get(`/therapist/patients/${patient.id}`)).status).toBe(403);
    expect((await teamAgent.get('/links/patients')).status).toBe(403);
  });
});

describe('Conversa com a equipe (DEC-156) — fluxo completo, visto, notificações neutras e exclusão', () => {
  it('permite psicóloga e psiquiatra conversarem com a equipe, mantendo isolamento e avisos neutros (Regra 3)', async () => {
    const psychologist = await createConfirmedUser({
      name: 'Dra. Tereza Fictícia',
      email: THERAPIST_EMAIL,
      password: PASSWORD,
      patient: false,
      therapist: true,
      professionalKind: 'PSICOLOGIA',
      privacyVersion: TEAM_SUPPORT_PRIVACY_VERSION,
    });
    await createConfirmedUser({
      name: 'Dra. Paula Fictícia',
      email: PSYCHIATRIST_EMAIL,
      password: PASSWORD,
      patient: false,
      therapist: true,
      professionalKind: 'PSIQUIATRIA',
      privacyVersion: TEAM_SUPPORT_PRIVACY_VERSION,
    });
    const { agent: teamAgent } = await loginTeamWith2FA(TEAM_EMAIL, 'email');

    // Assinatura de push fictícia para validar aviso neutro de Web Push.
    await prisma.pushSubscription.create({
      data: {
        userId: psychologist.id,
        endpoint: 'https://push.faisca.test/sub/1',
        ...fakePushKeys(),
      },
    });

    const psychAgent = await loginAs(THERAPIST_EMAIL);
    const psyqAgent = await loginAs(PSYCHIATRIST_EMAIL);
    mailer.sent.length = 0;

    // Sem conversa ainda: retorna vazio sem criar linha no banco.
    const emptyRes = await psychAgent.get('/therapist/team-conversation');
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body).toEqual({
      conversationId: null,
      messages: [],
      next: null,
      unread: false,
      lastTopic: null,
    });
    expect((await psychAgent.get('/therapist/team-conversation/unread')).body).toEqual({ unread: false });

    // Psicóloga envia primeira mensagem.
    const secretText = 'Sugestão confidencial sobre o texto do botão na tela de resumo.';
    const sendRes = await psychAgent.post('/therapist/team-conversation/messages').send({
      topic: 'SUGESTAO',
      body: secretText,
    });
    expect(sendRes.status).toBe(201);
    const convId = sendRes.body.conversationId as string;
    const msg1Id = sendRes.body.message.id as string;
    expect(sendRes.body.message).toMatchObject({
      mine: true,
      senderRole: 'THERAPIST',
      topic: 'SUGESTAO',
      body: secretText,
    });
    // Nenhum visto da outra parte nem senderId vaza.
    expect(sendRes.body.message.senderId).toBeUndefined();

    // Regra 3: e-mail ao suporte é 100% neutro (sem nome, e-mail, assunto nem texto).
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]!.to).toBe(env.SUPPORT_EMAIL);
    expect(mailer.sent[0]!.subject).toBe('Nova mensagem de uma profissional no Faísca');
    const supportPayload = `${mailer.sent[0]!.subject}\n${mailer.sent[0]!.text}\n${mailer.sent[0]!.html}`;
    expect(supportPayload).not.toContain(secretText);
    expect(supportPayload).not.toContain('Tereza');
    expect(supportPayload).not.toContain(THERAPIST_EMAIL);
    expect(supportPayload).not.toContain('SUGESTAO');

    // Segunda mensagem seguida enquanto a equipe ainda não leu não dispara e-mail duplicado ao suporte.
    const send2Res = await psychAgent.post('/therapist/team-conversation/messages').send({
      topic: 'SUGESTAO',
      body: 'Complemento da sugestão.',
    });
    expect(send2Res.status).toBe(201);
    const msg2Id = send2Res.body.message.id as string;
    expect(mailer.sent).toHaveLength(1);

    // Psiquiatra não vê nada da conversa da psicóloga.
    expect((await psyqAgent.get('/therapist/team-conversation')).body.messages).toEqual([]);
    expect((await psyqAgent.put('/therapist/team-conversation/seen').send({ lastMessageId: msg1Id })).status).toBe(400);

    // Equipe lista conversas: vê a da psicóloga com unread=true, sem expor therapist.id nem therapistSeenAt.
    const inboxRes = await teamAgent.get('/team/conversations');
    expect(inboxRes.status).toBe(200);
    expect(inboxRes.body.conversations).toHaveLength(1);
    expect(inboxRes.body.conversations[0]).toMatchObject({
      id: convId,
      therapist: {
        name: 'Dra. Tereza Fictícia',
        email: THERAPIST_EMAIL,
        professionalKind: 'PSICOLOGIA',
      },
      unread: true,
      lastTopic: 'SUGESTAO',
      lastMessage: { mine: false, preview: 'Complemento da sugestão.' },
    });
    expect(inboxRes.body.conversations[0].therapist.id).toBeUndefined();
    expect(inboxRes.body.conversations[0].therapistSeenAt).toBeUndefined();

    // Equipe marca como vista -> unread vira false para a equipe.
    expect((await teamAgent.put(`/team/conversations/${convId}/seen`).send({ lastMessageId: msg2Id })).status).toBe(204);
    expect((await teamAgent.get('/team/conversations')).body.conversations[0].unread).toBe(false);

    // Equipe responde (sem passar topic -> herda SUGESTAO).
    mailer.sent.length = 0;
    const replyText = 'Obrigada pela sugestão! Vamos ajustar o texto na próxima versão.';
    const replyRes = await teamAgent.post(`/team/conversations/${convId}/messages`).send({ body: replyText });
    expect(replyRes.status).toBe(201);
    const replyId = replyRes.body.message.id as string;
    expect(replyRes.body.message).toMatchObject({
      mine: true,
      senderRole: 'TEAM',
      topic: 'SUGESTAO',
      body: replyText,
    });

    // Regra 3: aviso à profissional por e-mail e push é 100% neutro.
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]!.to).toBe(THERAPIST_EMAIL);
    expect(mailer.sent[0]!.subject).toBe('Você tem uma nova mensagem da equipe do Faísca');
    const replyEmailPayload = `${mailer.sent[0]!.subject}\n${mailer.sent[0]!.text}\n${mailer.sent[0]!.html}`;
    expect(replyEmailPayload).not.toContain(replyText);
    expect(replyEmailPayload).not.toContain('Equipe Fictícia');
    expect(replyEmailPayload).not.toContain('SUGESTAO');

    expect(pushSender.sent).toHaveLength(1);
    expect(pushSender.sent[0]!.message).toEqual({
      title: 'Você tem uma nova mensagem da equipe do Faísca',
      body: 'Abra o Faísca para ver a resposta da equipe.',
      url: '/conversa-equipe',
      tag: 'faisca-team-conversation',
    });

    // Profissional vê unread=true; marca como vista -> unread=false; não altera updatedAt nem vaza leitura.
    const updatedBeforeSeen = (await teamAgent.get('/team/conversations')).body.conversations[0].updatedAt;
    expect((await psychAgent.get('/therapist/team-conversation/unread')).body).toEqual({ unread: true });
    const convRes = await psychAgent.get('/therapist/team-conversation');
    expect(convRes.body.unread).toBe(true);
    expect(convRes.body.messages).toHaveLength(3);
    expect(convRes.body.messages[0]).toMatchObject({ id: replyId, mine: false, senderRole: 'TEAM' });

    await new Promise((resolve) => setTimeout(resolve, 25));
    expect((await psychAgent.put('/therapist/team-conversation/seen').send({ lastMessageId: replyId })).status).toBe(204);
    expect((await psychAgent.get('/therapist/team-conversation/unread')).body).toEqual({ unread: false });
    expect((await teamAgent.get('/team/conversations')).body.conversations[0].updatedAt).toBe(updatedBeforeSeen);

    // Tentar marcar uma mensagem mais antiga não regride therapistSeenAt.
    expect((await psychAgent.put('/therapist/team-conversation/seen').send({ lastMessageId: msg1Id })).status).toBe(204);
    expect((await psychAgent.get('/therapist/team-conversation/unread')).body).toEqual({ unread: false });

    // Duas primeiras mensagens simultâneas da psiquiatra não falham por condição de corrida (P2002).
    const parallel = await Promise.all([
      psyqAgent.post('/therapist/team-conversation/messages').send({ topic: 'DUVIDA', body: 'Primeira paralela.' }),
      psyqAgent.post('/therapist/team-conversation/messages').send({ topic: 'DUVIDA', body: 'Segunda paralela.' }),
    ]);
    expect(parallel.map((r) => r.status)).toEqual([201, 201]);

    // Profissional apaga a própria conversa -> some em cascata para os dois lados (fica só a da psiquiatra).
    expect((await psychAgent.delete('/therapist/team-conversation')).status).toBe(204);
    expect((await psychAgent.get('/therapist/team-conversation')).body.conversationId).toBeNull();
    expect((await teamAgent.get('/team/conversations')).body.conversations).toHaveLength(1);
    expect((await teamAgent.get(`/team/conversations/${convId}`)).status).toBe(404);
  });

  it('respeita preferências de notificação (e-mail e push desligados) ao responder', async () => {
    const therapist = await createConfirmedUser({
      email: THERAPIST_EMAIL,
      password: PASSWORD,
      patient: false,
      therapist: true,
      privacyVersion: TEAM_SUPPORT_PRIVACY_VERSION,
    });
    await prisma.user.update({
      where: { id: therapist.id },
      data: { messageEmailEnabled: false, messagePushEnabled: false },
    });
    await prisma.pushSubscription.create({
      data: {
        userId: therapist.id,
        endpoint: 'https://push.faisca.test/sub/off',
        ...fakePushKeys(),
      },
    });
    const { agent: teamAgent } = await loginTeamWith2FA(TEAM_EMAIL, 'email');

    const psychAgent = await loginAs(THERAPIST_EMAIL);
    const send = await psychAgent.post('/therapist/team-conversation/messages').send({
      topic: 'DUVIDA',
      body: 'Dúvida rápida sobre o calendário.',
    });
    mailer.sent.length = 0;

    expect(
      (await teamAgent.post(`/team/conversations/${send.body.conversationId}/messages`).send({ body: 'Respondido.' })).status,
    ).toBe(201);
    expect(mailer.sent).toHaveLength(0);
    expect(pushSender.sent).toHaveLength(0);
  });

  it('valida entrada (400), rejeita conversa inexistente (404) e aplica CHECK no banco', async () => {
    const therapist = await createConfirmedUser({
      email: THERAPIST_EMAIL,
      password: PASSWORD,
      patient: false,
      therapist: true,
      privacyVersion: TEAM_SUPPORT_PRIVACY_VERSION,
    });
    const { agent: teamAgent } = await loginTeamWith2FA(TEAM_EMAIL, 'totp');
    const psychAgent = await loginAs(THERAPIST_EMAIL);

    expect((await psychAgent.post('/therapist/team-conversation/messages').send({ topic: 'DUVIDA', body: '   ' })).status).toBe(400);
    expect((await psychAgent.post('/therapist/team-conversation/messages').send({ topic: 'DUVIDA', body: 'a'.repeat(2001) })).status).toBe(400);
    expect((await psychAgent.post('/therapist/team-conversation/messages').send({ topic: 'OUTRO', body: 'Oi' })).status).toBe(400);
    expect((await psychAgent.post('/therapist/team-conversation/messages').send({ topic: 'DUVIDA', body: 'Oi', extra: 1 })).status).toBe(400);

    expect((await teamAgent.get('/team/conversations/nao-e-uuid')).status).toBe(404);
    expect((await teamAgent.get('/team/conversations/00000000-0000-4000-8000-000000000099')).status).toBe(404);

    // CHECK no banco impede texto vazio ou maior que 2000 caracteres mesmo fora do Zod.
    const conv = await prisma.teamConversation.create({ data: { therapistId: therapist.id } });
    await expect(
      prisma.teamMessage.create({
        data: { conversationId: conv.id, senderRole: 'THERAPIST', senderId: therapist.id, topic: 'DUVIDA', body: '' },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.teamMessage.create({
        data: { conversationId: conv.id, senderRole: 'THERAPIST', senderId: therapist.id, topic: 'DUVIDA', body: 'x'.repeat(2001) },
      }),
    ).rejects.toThrow();
  });

  it('pagina mensagens com cursor before e preserva mensagem se a conta da equipe for excluída', async () => {
    const therapist = await createConfirmedUser({
      email: THERAPIST_EMAIL,
      password: PASSWORD,
      patient: false,
      therapist: true,
      privacyVersion: TEAM_SUPPORT_PRIVACY_VERSION,
    });
    const teamUser = await createTeamSupportUser({ email: TEAM_EMAIL, with2FA: true });
    const conv = await prisma.teamConversation.create({ data: { therapistId: therapist.id } });

    const baseTime = Date.now() - 60_000;
    await prisma.teamMessage.createMany({
      data: Array.from({ length: 32 }, (_, idx) => ({
        conversationId: conv.id,
        senderRole: idx % 2 === 0 ? 'THERAPIST' : 'TEAM',
        senderId: idx % 2 === 0 ? therapist.id : teamUser.id,
        topic: 'PROBLEMA',
        body: `Mensagem ${idx + 1}`,
        createdAt: new Date(baseTime + idx * 1000),
      })),
    });

    const psychAgent = await loginAs(THERAPIST_EMAIL);
    const page1 = await psychAgent.get('/therapist/team-conversation');
    expect(page1.status).toBe(200);
    expect(page1.body.messages).toHaveLength(30);
    expect(page1.body.next).toBeTypeOf('string');

    const page2 = await psychAgent.get(`/therapist/team-conversation?before=${page1.body.next}`);
    expect(page2.status).toBe(200);
    expect(page2.body.messages).toHaveLength(2);
    expect(page2.body.next).toBeNull();

    // Excluir a conta da equipe mantém o histórico da profissional (senderId = null via SetNull).
    await prisma.user.delete({ where: { id: teamUser.id } });
    const afterTeamDelete = await psychAgent.get('/therapist/team-conversation');
    expect(afterTeamDelete.status).toBe(200);
    expect(afterTeamDelete.body.messages).toHaveLength(30);
  });
});
