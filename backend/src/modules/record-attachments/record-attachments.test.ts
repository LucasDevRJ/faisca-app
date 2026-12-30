import { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { createActionVideoWorker, actionVideoSourceKey } from '../actions/action-video-worker.js';
import type { SharedArea } from '../../generated/prisma/client.js';

const version = '2026-12.13';
const storage = {
  put: vi.fn(async (_key: string, file: { body: Readable }) => { await file.body.toArray(); }),
  get: vi.fn(async () => ({ body: Readable.from([Buffer.from('gif convertido')]), contentLength: 14 })),
  delete: vi.fn(async () => undefined),
  list: async function* () { yield 'action-video/ready/ficticio'; },
};
const app = createApp({ mailer: new FakeMailer(), recordAttachmentStorage: storage });
const picture = () => sharp({ create: { width: 10, height: 10, channels: 3, background: '#cccccc' } });
const photo = () => picture().png().toBuffer();
const gif = () => picture().gif().toBuffer();

beforeEach(async () => {
  await resetDatabase();
  vi.clearAllMocks();
});

async function login(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/auth/login').send({ email, password: 'senha-ficticia-123' })).status).toBe(200);
  return agent;
}

async function scenario(target: 'thought' | 'tension', privacyVersion = version) {
  const patient = await createConfirmedUser({ privacyVersion });
  const common = { userId: patient.id, situation: 'Situação fictícia', behavior: 'Comportamento fictício', consequence: 'Consequência fictícia' };
  const record = target === 'thought'
    ? await prisma.thoughtRecord.create({ data: { ...common, situationDate: new Date(), automaticThought: 'Pensamento fictício', beliefLevel: 4 } })
    : await prisma.tensionEpisode.create({ data: { ...common, episodeDate: new Date(), tensionLevel: 3, vocalizeUrge: 2 } });
  const url = `/${target === 'thought' ? 'thought-records' : 'tension-episodes'}/${record.id}/attachment`;
  const owner = await login(patient.email);
  return { patient, record, url, owner };
}

describe.each(['thought', 'tension'] as const)('anexo de %s', (target) => {
  it('somente o dono envia, lê e remove; só um anexo por registro e sem metadados', async () => {
    const { url, owner } = await scenario(target);
    const other = await login((await createConfirmedUser({ email: 'outra@faisca.test', privacyVersion: version })).email);
    const data = await photo();
    expect((await request(app).get(url)).status).toBe(401);
    expect((await other.post(url).type('image/png').send(data)).status).toBe(404);
    expect((await owner.post(url).type('image/png').set('X-Attachment-Caption', encodeURIComponent('Legenda de teste')).send(data)).status).toBe(201);
    expect((await owner.get(url)).body).toMatchObject({ isGif: false, caption: 'Legenda de teste', sensitive: false, sensitiveReason: null, state: 'READY' });
    expect((await owner.post(url).type('image/png').send(data)).status).toBe(409);
    const image = await owner.get(url + '/image');
    expect(image.status).toBe(200);
    expect(image.headers['cache-control']).toBe('no-store');
    expect(image.headers['content-type']).toContain('image/webp');
    expect((await other.get(url + '/image')).status).toBe(404);
    expect((await other.delete(url)).status).toBe(404);
    expect((await owner.delete(url)).status).toBe(204);
    expect((await owner.get(url)).body).toBeNull();
  });

  it('exige vínculo ativo, duas áreas liberadas e aceite dos dois a cada leitura', async () => {
    const { patient, url, owner } = await scenario(target);
    const professional = await createConfirmedUser({ email: 'profissional@faisca.test', patient: false, therapist: true, privacyVersion: version });
    const reader = await login(professional.email);
    const base: SharedArea = target === 'thought' ? 'THOUGHT_RECORDS' : 'TENSION_EPISODES';
    const extra: SharedArea = target === 'thought' ? 'THOUGHT_ATTACHMENTS' : 'TENSION_ATTACHMENTS';
    const remote = `/therapist/patients/${patient.id}${url}`;
    expect((await owner.post(url).type('image/png').send(await photo())).status).toBe(201);
    expect((await reader.get(remote)).status).toBe(403);
    const link = await createTestLink({ patientId: patient.id, therapistId: professional.id, sharedAreas: [base] });
    expect((await reader.get(remote)).status).toBe(403);
    await prisma.therapistLink.update({ where: { id: link.id }, data: { sharedAreas: [extra] } });
    expect((await reader.get(remote + '/image')).status).toBe(403);
    await prisma.therapistLink.update({ where: { id: link.id }, data: { sharedAreas: [base, extra] } });
    expect((await reader.get(remote)).status).toBe(200);
    expect((await reader.get(remote + '/image')).status).toBe(200);
    expect((await reader.post(remote).type('image/png').send(await photo())).status).toBe(403);
    expect((await reader.delete(remote)).status).toBe(403);
    await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: '2026-12.2' } });
    expect((await reader.get(remote + '/image')).status).toBe(403);
    await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: version } });
    await prisma.user.update({ where: { id: professional.id }, data: { privacyVersion: '2026-12.2' } });
    expect((await reader.get(remote)).status).toBe(403);
    await prisma.user.update({ where: { id: professional.id }, data: { privacyVersion: version } });
    await prisma.therapistLink.update({ where: { id: link.id }, data: { revokedAt: new Date() } });
    expect((await reader.get(remote + '/image')).status).toBe(403);
  });

  it('grava e valida aviso de conteúdo sensível e motivo opcional (DEC-197)', async () => {
    const { patient, url, owner } = await scenario(target);
    const professional = await createConfirmedUser({ email: 'profissional-sensivel@faisca.test', patient: false, therapist: true, privacyVersion: version });
    const reader = await login(professional.email);
    const base: SharedArea = target === 'thought' ? 'THOUGHT_RECORDS' : 'TENSION_EPISODES';
    const extra: SharedArea = target === 'thought' ? 'THOUGHT_ATTACHMENTS' : 'TENSION_ATTACHMENTS';
    await createTestLink({ patientId: patient.id, therapistId: professional.id, sharedAreas: [base, extra] });
    const data = await photo();

    expect((await owner.post(url).type('image/png').set('X-Attachment-Sensitive', 'talvez').send(data)).status).toBe(400);
    expect((await owner.post(url).type('image/png').set('X-Attachment-Sensitive-Reason', encodeURIComponent('Cena forte')).send(data)).status).toBe(400);
    expect((await owner.post(url).type('image/png')
      .set('X-Attachment-Sensitive', 'true')
      .set('X-Attachment-Sensitive-Reason', encodeURIComponent('a'.repeat(101)))
      .send(data)).status).toBe(400);

    const maxReason = 'a'.repeat(100);
    const created = await owner.post(url).type('image/png')
      .set('X-Attachment-Sensitive', 'true')
      .set('X-Attachment-Sensitive-Reason', encodeURIComponent(`  ${maxReason}\u200B `))
      .send(data);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ sensitive: true, sensitiveReason: maxReason, state: 'READY' });
    expect((await reader.get(`/therapist/patients/${patient.id}${url}`)).body).toMatchObject({
      sensitive: true,
      sensitiveReason: maxReason,
      state: 'READY',
    });
  });

  it('respeita o dia de criação e mantém a leitura depois da data', async () => {
    const { owner, url, record } = await scenario(target);
    const data = await photo();
    expect((await owner.post(url).type('image/png').send(data)).status).toBe(201);
    const where = { id: record.id };
    const change = { createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000) };
    if (target === 'thought') await prisma.thoughtRecord.update({ where, data: change });
    else await prisma.tensionEpisode.update({ where, data: change });
    expect((await owner.get(url + '/image')).status).toBe(200);
    expect((await owner.delete(url)).status).toBe(409);
    expect((await owner.post(url).type('image/png').send(data)).status).toBe(409);
  });
});

it('aceite antigo mantém o registro e bloqueia apenas o anexo', async () => {
  const { owner, url } = await scenario('thought', '2026-12.2');
  expect((await owner.get(url.replace('/attachment', ''))).status).toBe(200);
  expect((await owner.get(url)).status).toBe(403);
  expect((await owner.post(url).type('image/png').send(await photo())).status).toBe(403);
});

it.each(['thought', 'tension'] as const)('GIF em %s entra na fila privada sem áudio e é limpo após excluir o registro', async (target) => {
  const { owner, url, record, patient } = await scenario(target);
  const professional = await createConfirmedUser({ email: 'profissional@faisca.test', patient: false, therapist: true, privacyVersion: version });
  const reader = await login(professional.email);
  const other = await login((await createConfirmedUser({ email: 'outra@faisca.test', privacyVersion: version })).email);
  const remote = `/therapist/patients/${patient.id}${url}`;
  const base: SharedArea = target === 'thought' ? 'THOUGHT_RECORDS' : 'TENSION_EPISODES';
  const extra: SharedArea = target === 'thought' ? 'THOUGHT_ATTACHMENTS' : 'TENSION_ATTACHMENTS';
  const link = await createTestLink({ patientId: patient.id, therapistId: professional.id, sharedAreas: [base, extra] });
  const response = await owner.post(url).type('image/gif').send(await gif());
  expect(response.status).toBe(202);
  const job = await prisma.actionVideo.findFirstOrThrow({ where: { attachmentId: response.body.id } });
  expect(job).toMatchObject({ isGif: true, keepAudio: false, state: 'PENDING' });
  expect((await owner.get(url + '/image')).status).toBe(404);
  expect((await owner.get(url + '/play')).status).toBe(404);
  expect((await reader.get(remote)).body).toBeNull();
  expect((await reader.get(remote + '/play')).status).toBe(404);
  const convert = vi.fn(async () => undefined);
  const worker = createActionVideoWorker(prisma, storage, convert);
  expect(await worker.runOnce()).toBe(true);
  expect(convert).toHaveBeenCalledWith(storage, expect.objectContaining({ isGif: true, keepAudio: false, sourceKey: actionVideoSourceKey(job.id) }));
  expect((await owner.get(url)).body.state).toBe('READY');
  expect((await owner.get(url + '/image')).status).toBe(200);
  expect((await owner.get(url + '/play')).status).toBe(200);
  expect((await reader.get(remote + '/play')).status).toBe(200);
  expect((await other.get(url + '/play')).status).toBe(404);
  await prisma.therapistLink.update({ where: { id: link.id }, data: { sharedAreas: [base] } });
  expect((await reader.get(remote + '/play').set('Range', 'bytes=0-1')).status).toBe(403);
  expect((await owner.get(url + '/play').set('Range', 'invalido')).status).toBe(416);
  if (target === 'thought') await prisma.thoughtRecord.delete({ where: { id: record.id } });
  else await prisma.tensionEpisode.delete({ where: { id: record.id } });
  expect(await prisma.recordAttachment.count()).toBe(0);
  expect(await worker.runOnce()).toBe(true);
  expect(storage.delete).toHaveBeenCalledWith(actionVideoSourceKey(job.id));
  expect(await prisma.actionVideo.count()).toBe(0);
});

it('recusa um arquivo inválido e permite nova tentativa após falha no armazenamento', async () => {
  const { owner, url } = await scenario('thought');
  expect((await owner.post(url).type('image/gif').send(Buffer.from('GIF falso'))).status).toBe(400);
  storage.put.mockRejectedValueOnce(new Error('falha fictícia'));
  expect((await owner.post(url).type('image/gif').send(await gif())).status).toBe(503);
  expect((await owner.get(url)).body.state).toBe('FAILED');
  expect((await owner.post(url).type('image/png').send(await photo())).status).toBe(201);
});

it('libera a reserva do GIF quando o prazo termina durante o envio', async () => {
  const { owner, url, record } = await scenario('thought');
  storage.put.mockImplementationOnce(async (_key, file) => {
    await file.body.toArray();
    await prisma.thoughtRecord.update({
      where: { id: record.id }, data: { createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000) },
    });
  });
  expect((await owner.post(url).type('image/gif').send(await gif())).status).toBe(409);
  expect(await prisma.recordAttachment.count()).toBe(0);
  expect(await prisma.actionVideo.findFirst()).toMatchObject({ attachmentId: null });
});

it('serializa dois envios para o mesmo registro e mantém somente um arquivo', async () => {
  const { owner, url } = await scenario('thought');
  const bytes = await photo();
  const results = await Promise.all([
    owner.post(url).type('image/png').send(bytes),
    owner.post(url).type('image/png').send(bytes),
  ]);
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(await prisma.recordAttachment.count()).toBe(1);
});

describe.each(['thought', 'tension'] as const)('galeria em %s', (target) => {
  it('preserva anexos anteriores, limita a dez e remove apenas o escolhido', async () => {
    const { owner, url, record } = await scenario(target);
    const gallery = url + 's';
    const image = await photo();
    const initial = await owner.post(url).type('image/png').send(image);
    expect(initial.status).toBe(201);
    const uploadId = randomUUID();
    const add = () => owner.post(gallery).type('image/png').set('X-Attachment-Upload-Id', uploadId).set('X-Attachment-Caption', 'Outra').send(image);
    const additional = await add();
    expect(additional.status).toBe(201);
    expect((await add()).body.id).toBe(additional.body.id);
    expect((await owner.get(gallery)).body.map((item: { id: string }) => item.id)).toEqual([initial.body.id, additional.body.id]);
    const idKey = target === 'thought' ? { thoughtRecordId: record.id } : { tensionEpisodeId: record.id };
    await prisma.recordAttachment.createMany({ data: Array.from({ length: 8 }, () => ({ ...idKey, image })) });
    expect((await owner.post(gallery + '/').type('image/png').send(image)).status).toBe(409);
    expect((await owner.delete(gallery + '/' + additional.body.id)).status).toBe(204);
    expect(await prisma.recordAttachment.count()).toBe(9);
    expect((await owner.get(gallery + '/' + initial.body.id + '/image')).status).toBe(200);
    expect((await owner.get(gallery + '/' + additional.body.id + '/image')).status).toBe(404);
  });

  it('protege todos os IDs por vínculo, área, dono e registro', async () => {
    const { patient, owner, url } = await scenario(target);
    const gallery = url + 's';
    const first = await owner.post(gallery).type('image/png').set('X-Attachment-Sensitive', 'true')
      .set('X-Attachment-Caption', 'Legenda fictícia').send(await photo());
    const other = await login((await createConfirmedUser({ email: 'outra@faisca.test', privacyVersion: version })).email);
    const professional = await createConfirmedUser({ email: 'profissional@faisca.test', patient: false, therapist: true, privacyVersion: version });
    const reader = await login(professional.email);
    const base: SharedArea = target === 'thought' ? 'THOUGHT_RECORDS' : 'TENSION_EPISODES';
    const extra: SharedArea = target === 'thought' ? 'THOUGHT_ATTACHMENTS' : 'TENSION_ATTACHMENTS';
    const link = await createTestLink({ patientId: patient.id, therapistId: professional.id, sharedAreas: [base, extra] });
    const remote = `/therapist/patients/${patient.id}${gallery}`;
    const itemPath = '/' + first.body.id;
    expect((await reader.get(remote)).body).toHaveLength(1);
    expect((await reader.get(remote)).body[0].caption).toBe('');
    expect((await reader.get(remote + itemPath + '/caption')).body.caption).toBe('Legenda fictícia');
    expect((await reader.get(remote + itemPath + '/image')).status).toBe(200);
    expect((await reader.delete(remote + itemPath)).status).toBe(403);
    expect((await reader.post(remote).type('image/png').send(await photo())).status).toBe(403);
    expect((await other.get(gallery + itemPath + '/image')).status).toBe(404);
    expect((await other.delete(gallery + itemPath)).status).toBe(404);
    await prisma.therapistLink.update({ where: { id: link.id }, data: { sharedAreas: [base] } });
    expect((await reader.get(remote)).status).toBe(403);
    expect((await reader.get(remote + itemPath + '/image')).status).toBe(403);
    expect((await reader.get(remote + itemPath + '/caption')).status).toBe(403);
  });
});

it('enfileira múltiplos GIFs do mesmo registro e libera a vaga se o envio falhar', async () => {
  const { owner, url } = await scenario('thought');
  const gallery = url + 's';
  const data = await gif();
  const first = await owner.post(gallery).type('image/gif').send(data);
  expect(first.status).toBe(202);
  storage.put.mockRejectedValueOnce(new Error('Falha fictícia'));
  expect((await owner.post(gallery).type('image/gif').send(data)).status).toBe(503);
  expect((await owner.get(gallery)).body).toHaveLength(1);
  expect((await owner.post(gallery).type('image/gif').send(data)).status).toBe(202);
  expect((await owner.get(gallery)).body).toHaveLength(2);
  const worker = createActionVideoWorker(prisma, storage, vi.fn(async () => undefined));
  while (await worker.runOnce()) { /* Drena os trabalhos e a limpeza dos órfãos. */ }
  expect((await owner.get(gallery)).body.map((item: { state: string }) => item.state)).toEqual(['READY', 'READY']);
});
