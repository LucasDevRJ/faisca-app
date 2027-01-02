import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { unzipSync, strFromU8 } from 'fflate';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import type { ExportData } from './account-export.data.js';
import { prepareAccountExport } from './account-export.service.js';

const password = 'senha-ficticia-123';
const base = '/account/export';
let app: ReturnType<typeof createApp>;
let mailer: FakeMailer;
let patientId: string;
let professionalId: string;
let otherId: string;
let linkId: string;
const storage = {
  get: vi.fn(async () => ({ body: Readable.from([Buffer.from('video-ficticio')]), contentLength: 14 })),
  put: vi.fn(async () => {}),
};

beforeEach(async () => {
  await resetDatabase();
  mailer = new FakeMailer();
  storage.get.mockReset().mockImplementation(async () => ({ body: Readable.from([Buffer.from('video-ficticio')]), contentLength: 14 }));
  app = createApp({ mailer, actionVideoStorage: storage, activityVideoStorage: storage, recordAttachmentStorage: storage });
  patientId = (await createConfirmedUser({ email: 'exportar@faisca.test', privacyVersion: '2026-12.19' })).id;
  otherId = (await createConfirmedUser({ email: 'outra-exportar@faisca.test', privacyVersion: '2026-12.19' })).id;
  professionalId = (await createConfirmedUser({ email: 'profissional-exportar@faisca.test', patient: false, therapist: true, privacyVersion: '2026-12.19' })).id;
  linkId = (await createTestLink({ patientId, therapistId: professionalId })).id;
});

async function login(email = 'exportar@faisca.test') {
  const agent = request.agent(app);
  expect((await agent.post('/auth/login').send({ email, password })).status).toBe(200);
  return agent;
}

async function authorize(agent: Awaited<ReturnType<typeof login>>, body: Record<string, unknown> = {}) {
  const csrf = await agent.get(`${base}/csrf`);
  expect(csrf.status).toBe(200);
  return agent.post(`${base}/authorize`).set('X-CSRF-Token', csrf.body.csrfToken).send({ password, ...body });
}

function download(agent: Awaited<ReturnType<typeof login>>) {
  return agent.get(`${base}/download`).buffer(true).parse((res, callback) => {
    const chunks: Buffer[] = [];
    res.on('data', (chunk: Buffer) => chunks.push(chunk));
    res.on('end', () => callback(null, Buffer.concat(chunks)));
    res.on('error', (error: Error) => callback(error, undefined));
  });
}

function contents(body: Buffer) {
  const files = unzipSync(body);
  const json = strFromU8(files['meus-dados.json']!);
  const html = strFromU8(files['meus-dados.html']!);
  return { files, json, html, data: JSON.parse(json) as ExportData };
}

describe('cópia de dados da conta (#88), autorização (regra 1)', () => {
  it('prepara o inventário de uma conta sem registros', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: patientId } });
    const prepared = await prepareAccountExport({ userId: patientId, sessionId: randomUUID(), sessionVersion: user.sessionVersion }, user, 'all', {});
    expect(prepared.data.sections.find((section) => section.key === 'account')?.rows).toHaveLength(1);
  });
  it('exige sessão, token CSRF e senha, recusa conta forjada e consome a autorização uma única vez', async () => {
    expect((await request(app).get(`${base}/csrf`)).status).toBe(401);
    expect((await request(app).post(`${base}/authorize`).send({ password })).status).toBe(401);
    expect((await request(app).get(`${base}/download`)).status).toBe(401);
    const agent = await login();
    expect((await agent.get(`${base}/download`)).status).toBe(403);
    expect((await agent.post(`${base}/authorize`).send({ password })).status).toBe(403);
    expect((await authorize(agent, { password: 'errada' })).body.error.code).toBe('INVALID_PASSWORD');
    expect((await authorize(agent, { patientId: otherId })).status).toBe(400);
    expect((await authorize(agent, { userId: otherId })).status).toBe(400);
    expect((await authorize(agent)).status).toBe(204);
    expect((await agent.get(`${base}/download`).query({ userId: otherId })).status).toBe(400);
    expect((await agent.get(`${base}/download`).set('Sec-Fetch-Site', 'cross-site')).status).toBe(403);
    const res = await download(agent);
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('faisca-meus-dados.zip');
    expect(res.headers['cache-control']).toContain('no-store');
    expect(contents(res.body).data.schemaVersion).toBe(1);
    expect((await agent.get(`${base}/download`)).status).toBe(403);
  });

  it('exporta os registros completos, preserva o texto e só inclui os anexos da própria conta', async () => {
    const own = await prisma.activity.create({ data: { userId: patientId, activityDate: new Date(), name: 'Registro de teste <script>alert(1)</script>', status: 'PLANEJADA' } });
    const other = await prisma.activity.create({ data: { userId: otherId, activityDate: new Date(), name: 'Registro privado de outra conta', status: 'PLANEJADA' } });
    const photo = await prisma.activityPhoto.create({ data: { activityId: own.id, image: Buffer.from('foto-ficticia'), thumbnail: Buffer.from('miniatura'),
      sensitive: true, sensitiveReason: 'Aviso fictício', caption: 'Legenda da foto fictícia' } });
    const otherPhoto = await prisma.activityPhoto.create({ data: { activityId: other.id, image: Buffer.from('foto-de-outra-pessoa'), thumbnail: Buffer.from('miniatura') } });
    const video = await prisma.actionVideo.create({ data: { activityId: own.id, state: 'READY', outputVersion: randomUUID() } });
    const gif = await prisma.recordAttachment.create({ data: { activityId: own.id, isGif: true, image: Buffer.from('poster-ficticio'), caption: 'Legenda do GIF fictício',
      video: { create: { isGif: true, keepAudio: false, state: 'READY', outputVersion: randomUUID() } } }, include: { video: true } });
    const legacyGif = await prisma.recordAttachment.create({ data: { activityId: own.id, isGif: true, posterAvailable: false,
      video: { create: { isGif: true, keepAudio: false, state: 'READY', outputVersion: randomUUID() } } }, include: { video: true } });
    const otherGif = await prisma.recordAttachment.create({ data: { activityId: other.id, isGif: true, image: Buffer.from('poster-privado') } });
    await prisma.userAvatar.create({ data: { userId: patientId, image: Buffer.from('avatar-ficticio') } });
    const agent = await login();
    expect((await authorize(agent)).status).toBe(204);
    const res = await download(agent);
    expect(res.status).toBe(200);
    const { data, files, html, json } = contents(res.body);
    expect(data.sections.find((s) => s.key === 'activities')?.rows).toHaveLength(1);
    expect(json).toContain('Registro de teste <script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
    expect(json).not.toContain('Registro privado de outra conta');
    expect(json).not.toContain('passwordHash');
    expect(json).not.toContain('outputVersion');
    expect(json).not.toContain(video.outputVersion!);
    expect(strFromU8(files[`anexos/atividades/${photo.id}.webp`]!)).toBe('foto-ficticia');
    expect(files[`anexos/atividades/${otherPhoto.id}.webp`]).toBeUndefined();
    expect(strFromU8(files[`anexos/videos/${video.id}.mp4`]!)).toBe('video-ficticio');
    expect(json).toContain('Legenda da foto fictícia');
    expect(json).toContain('Aviso fictício');
    expect(json).toContain('Legenda do GIF fictício');
    expect(strFromU8(files[`anexos/atividades/${gif.id}.webp`]!)).toBe('poster-ficticio');
    expect(strFromU8(files[`anexos/videos/${gif.video!.id}.mp4`]!)).toBe('video-ficticio');
    expect(strFromU8(files[`anexos/videos/${legacyGif.video!.id}.mp4`]!)).toBe('video-ficticio');
    expect(files[`anexos/atividades/${legacyGif.id}.webp`]).toBeUndefined();
    expect(files[`anexos/atividades/${otherGif.id}.webp`]).toBeUndefined();
    expect(strFromU8(files['anexos/avatar.webp']!)).toBe('avatar-ficticio');
    expect(Object.keys(files)).toContain('manifesto.json');
    expect(storage.get).toHaveBeenCalledTimes(3);
  });

  it('uma profissional exporta a própria conta e a conversa acessível, sem dados clínicos de pacientes', async () => {
    await prisma.activity.create({ data: { userId: patientId, activityDate: new Date(), name: 'Registro clínico fictício', status: 'PLANEJADA' } });
    await prisma.practicePatient.create({ data: { professionalId, name: 'Ficha clínica fictícia' } });
    await prisma.privateMessage.create({ data: { linkId, sentByPatient: true, topic: 'DUVIDA', body: 'Mensagem acessível fictícia' } });
    const agent = await login('profissional-exportar@faisca.test');
    expect((await authorize(agent)).status).toBe(204);
    const { json } = contents((await download(agent)).body);
    expect(json).toContain('profissional-exportar@faisca.test');
    expect(json).toContain('Mensagem acessível fictícia');
    expect(json).not.toContain('Registro clínico fictício');
    expect(json).not.toContain('Ficha clínica fictícia');
    expect(json).not.toContain(patientId);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { revokedAt: new Date() } });
    expect((await authorize(agent, { scope: 'communication' })).status).toBe(204);
    expect(contents((await download(agent)).body).json).not.toContain('Mensagem acessível fictícia');
  });

  it('mostra os erros de senha de cada aparelho da própria conta, sem o identificador da sessão (DEC-209)', async () => {
    const lastFailedAt = new Date();
    await prisma.passwordFailure.createMany({ data: [
      { userId: patientId, sessionId: 'sessao-ficticia', failures: 12, lastFailedAt },
      { userId: otherId, sessionId: 'sessao-de-outra-conta', failures: 7, lastFailedAt },
    ] });
    const agent = await login();
    expect((await authorize(agent, { password: 'errada' })).status).toBe(400);
    expect(await prisma.passwordFailure.count()).toBe(3);
    // A senha certa, que autoriza a cópia, apaga o erro deste aparelho.
    expect((await authorize(agent, { scope: 'account' })).status).toBe(204);
    const { data, json, html } = contents((await download(agent)).body);
    expect(data.sections.find((section) => section.key === 'wrongPasswords')?.rows).toEqual([{ failures: 12, lastFailedAt: lastFailedAt.toISOString() }]);
    for (const label of ['Senhas erradas com a conta aberta', 'Vezes seguidas', 'Última vez em']) expect(html).toContain(label);
    expect(json).not.toContain('sessao-');
  });

  it('a autorização vale só na sessão e fica inválida depois de sair de todos os aparelhos', async () => {
    const first = await login();
    const second = await login();
    expect((await authorize(first)).status).toBe(204);
    expect((await second.get(`${base}/download`)).status).toBe(403);
    await prisma.user.update({ where: { id: patientId }, data: { sessionVersion: { increment: 1 } } });
    expect((await first.get(`${base}/download`)).status).toBe(401);
  });

  it('revoga a entrega das leituras compartilhadas se o vínculo ou o aceite mudar após a preparação', async () => {
    const record = await prisma.thoughtRecord.create({ data: {
      userId: patientId, situationDate: new Date(), situation: 'Situação fictícia', automaticThought: 'Pensamento fictício',
      beliefLevel: 5, behavior: 'Comportamento fictício', consequence: 'Consequência fictícia',
    } });
    const readAt = new Date(Date.now() + 1000);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { readReceiptsRequestedAt: new Date(), readReceiptsSharedAt: new Date() } });
    await prisma.readMark.create({ data: { patientId, therapistId: professionalId, thoughtRecordId: record.id, readAt } });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: patientId } });
    const prepared = await prepareAccountExport({ userId: patientId, sessionId: randomUUID(), sessionVersion: user.sessionVersion }, user, 'records', {});
    expect(prepared.data.sections.find((section) => section.key === 'readReceipts')?.rows).toHaveLength(1);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { readReceiptsSharedAt: null } });
    await expect(prepared.assertStillAllowed(true)).rejects.toMatchObject({ code: 'EXPORT_ACCESS_CHANGED' });
  });

  it('não reabre convites do Consultório de um vínculo revogado e entrega erro de download legível ao navegador', async () => {
    const ficha = await prisma.practicePatient.create({ data: { professionalId, name: 'Ficha fictícia', linkId } });
    const startsAt = new Date(Date.now() + 86_400_000);
    const consultation = await prisma.practiceConsultation.create({ data: { practicePatientId: ficha.id, startsAt, endsAt: new Date(startsAt.getTime() + 3600000) } });
    const invite = await prisma.practiceConsultationInvite.create({ data: { consultationId: consultation.id, linkId, startsAt, revision: consultation.revision, status: 'PENDING' } });
    await prisma.therapistLink.update({ where: { id: linkId }, data: { revokedAt: new Date() } });
    const agent = await login();
    const errorPage = await agent.get(`${base}/download`).set('Accept', 'text/html');
    expect(errorPage.status).toBe(403);
    expect(errorPage.text).toContain('Voltar para Baixar meus dados');
    expect((await authorize(agent, { scope: 'communication' })).status).toBe(204);
    expect(contents((await download(agent)).body).json).not.toContain(invite.id);
  });

  it('exige a segunda etapa quando ligada, usa o desafio existente e não repete um código consumido', async () => {
    const agent = await login();
    const lastCode = () => [...mailer.sent].reverse().find((mail) => /^Seu código de confirmação/.test(mail.subject))?.text.match(/é (\d{6})\./)?.[1];
    expect((await agent.post('/auth/2fa/setup').send({ password, method: 'EMAIL' })).status).toBe(200);
    expect((await agent.post('/auth/2fa/setup/confirm').send({ method: 'EMAIL', otp: lastCode() })).status).toBe(200);
    expect((await authorize(agent)).body.error.code).toBe('CODE_REQUIRED');
    expect((await agent.post('/auth/2fa/email-code')).status).toBe(200);
    const code = lastCode();
    expect(code).toBeTruthy();
    expect((await authorize(agent, { via: 'EMAIL', otp: code === '000000' ? '111111' : '000000' })).status).toBe(400);
    expect((await authorize(agent, { via: 'EMAIL', otp: code })).status).toBe(204);
    expect((await download(agent)).status).toBe(200);
    expect((await authorize(agent, { via: 'EMAIL', otp: code })).status).toBe(400);
  });

  it('gera a parte escolhida e interrompe o ZIP quando um vídeo disponível retorna truncado', async () => {
    const own = await prisma.activity.create({ data: { userId: patientId, activityDate: new Date(), name: 'Atividade fictícia', status: 'PLANEJADA' } });
    await prisma.actionVideo.create({ data: { activityId: own.id, state: 'READY', outputVersion: randomUUID() } });
    const agent = await login();
    expect((await authorize(agent, { scope: 'records' })).status).toBe(204);
    const result = contents((await download(agent)).body);
    expect(result.json).toContain('Atividade fictícia');
    expect(Object.keys(result.files).some((path) => path.startsWith('anexos/'))).toBe(false);
    expect(storage.get).not.toHaveBeenCalled();
    storage.get.mockImplementationOnce(async () => ({ body: Readable.from([Buffer.from('video-ficticio')]), contentLength: 100 }));
    expect((await authorize(agent, { scope: 'files' })).status).toBe(204);
    await expect(download(agent)).rejects.toThrow();
    expect((await authorize(agent, { scope: 'files' })).status).toBe(204);
    expect((await download(agent)).status).toBe(200);
  });
});
