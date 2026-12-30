import { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { ACTIVITY_VIDEOS_PRIVACY_VERSION } from '../auth/privacy.js';

const bytes = Buffer.from('GIF89a-ficticio');
const storage = {
  put: vi.fn(async (_key: string, { body }: { body: Readable }) => { await body.toArray(); }),
  get: vi.fn(async () => ({
    body: Readable.from([Buffer.from('mp')]),
    contentLength: 2,
    contentRange: 'bytes 0-1/10',
  })),
};
const app = createApp({ mailer: new FakeMailer(), activityVideoStorage: storage });
const privacyVersion = ACTIVITY_VIDEOS_PRIVACY_VERSION;

beforeEach(async () => {
  await resetDatabase();
  vi.clearAllMocks();
});

async function login(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/auth/login').send({ email, password: 'senha-ficticia-123' })).status).toBe(200);
  return agent;
}

async function scenario(version = privacyVersion as string) {
  const patient = await createConfirmedUser({ privacyVersion: version });
  const activity = await prisma.activity.create({ data: {
    userId: patient.id, name: 'Atividade fictícia', activityDate: new Date('2026-10-01'), status: 'PLANEJADA',
  } });
  return { patient, activity, url: `/activities/${activity.id}/video` };
}

it('galeria compartilha a cota, respeita aviso individual e mantém o vídeo separado', async () => {
  const { patient, activity, url } = await scenario('2026-12.50');
  const owner = await login(patient.email);
  const gallery = `/activities/${activity.id}/attachments`;
  const photosUrl = `/activities/${activity.id}/photos`;
  const fixture = sharp({ create: { width: 10, height: 10, channels: 3, background: '#cccccc' } });
  const picture = await fixture.clone().png().toBuffer();
  const animation = await fixture.clone().gif().toBuffer();
  await prisma.activityPhoto.createMany({ data: Array.from({ length: 9 }, () => ({ activityId: activity.id, image: picture, thumbnail: picture })) });
  const created = await owner.post(gallery).type('image/gif').set('X-Attachment-Sensitive', 'true').send(animation);
  expect(created.status).toBe(202);
  expect((await owner.post(photosUrl).type('image/png').send(picture)).status).toBe(409);
  expect((await owner.post(gallery.toUpperCase() + '/').type('image/gif').send(animation)).status).toBe(409);
  await prisma.actionVideo.update({ where: { attachmentId: created.body.id }, data: { state: 'READY', outputVersion: '103a1fee-8ee6-4181-ab60-ac238edb9fda' } });
  expect((await owner.get(gallery)).body).toHaveLength(1);
  expect((await owner.get(url)).body).toBeNull();
  expect((await owner.get(url + '/play')).status).toBe(404);
  expect((await owner.post(url + '-only').type('video/mp4').send(Buffer.from('video ficticio'))).status).toBe(202);
  expect((await owner.get(url + '-only')).body.state).toBe('PENDING');
  const other = await login((await createConfirmedUser({ email: 'outra-galeria@faisca.test', privacyVersion: '2026-12.50' })).email);
  expect((await other.get(url + '-only')).status).toBe(403);
  expect((await other.post(url + '-only').type('video/mp4').send(Buffer.from('ficticio'))).status).toBe(403);
  expect((await other.delete(url + '-only')).status).toBe(403);
  expect((await other.get(url + '-only/play')).status).toBe(403);
  await prisma.actionVideo.update({ where: { activityId: activity.id }, data: { state: 'READY', outputVersion: '103a1fee-8ee6-4181-ab60-ac238edb9fda' } });
  const professional = await createConfirmedUser({ email: 'profissional-galeria@faisca.test', patient: false, therapist: true, privacyVersion: '2026-12.50' });
  const reader = await login(professional.email);
  const link = await createTestLink({ patientId: patient.id, therapistId: professional.id, sharedAreas: ['ACTIVITIES', 'ACTIVITY_PHOTOS'] });
  const remote = `/therapist/patients/${patient.id}`;
  expect((await reader.get(remote + photosUrl)).body).toHaveLength(9);
  expect((await reader.get(remote + gallery)).status).toBe(403);
  expect((await reader.get(remote + url + '-only/play')).status).toBe(403);
  await prisma.therapistLink.update({ where: { id: link.id }, data: { sharedAreas: ['ACTIVITIES', 'ACTIVITY_VIDEOS'] } });
  expect((await reader.get(remote + photosUrl)).status).toBe(403);
  expect((await reader.get(remote + gallery)).body).toHaveLength(1);
  expect((await reader.get(remote + gallery + '/' + created.body.id + '/play')).status).toBe(206);
  expect((await reader.delete(remote + gallery + '/' + created.body.id)).status).toBe(403);
  expect((await reader.get(remote + url + '-only')).status).toBe(200);
  expect((await reader.get(remote + url + '-only/play')).status).toBe(206);
  expect((await reader.post(remote + url + '-only').type('video/mp4').send(Buffer.from('ficticio'))).status).toBe(403);
  expect((await reader.delete(remote + url + '-only')).status).toBe(403);
  await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: '2026-11.15' } });
  expect((await reader.get(remote + gallery)).body).toEqual([]);
  expect((await reader.get(remote + gallery + '/' + created.body.id + '/play')).status).toBe(404);
  expect((await reader.get(remote + gallery + '/' + created.body.id + '/caption')).status).toBe(403);
  expect((await reader.get(remote + url + '-only/play')).status).toBe(206);
  await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: '2026-12.50' } });
  expect((await owner.delete(url + '-only')).status).toBe(204);
  expect((await owner.get(gallery)).body).toHaveLength(1);
});

it('preserva GIF de atividade sem miniatura ao adicionar um vídeo novo', async () => {
  const { patient, activity, url } = await scenario('2026-12.50');
  const owner = await login(patient.email);
  const legacy = await prisma.actionVideo.create({ data: {
    activityId: activity.id, isGif: true, keepAudio: false, state: 'READY',
    outputVersion: '103a1fee-8ee6-4181-ab60-ac238edb9fda',
  } });
  const gallery = `/activities/${activity.id}/attachments`;
  expect((await owner.get(gallery)).body).toMatchObject([{ id: legacy.id, posterAvailable: false }]);
  expect((await owner.get(url + '-only')).body).toBeNull();
  expect((await owner.post(url + '-only').type('video/mp4').send(Buffer.from('video ficticio'))).status).toBe(202);
  const moved = await prisma.actionVideo.findUniqueOrThrow({ where: { id: legacy.id } });
  expect(moved).toMatchObject({ attachmentId: legacy.id, activityId: null, outputVersion: legacy.outputVersion, state: 'READY' });
  expect((await owner.get(gallery)).body).toMatchObject([{ id: legacy.id, posterAvailable: false }]);
  expect((await owner.get(gallery + '/' + legacy.id + '/play')).status).toBe(206);
});

it('legenda sensível de foto requer o aceite novo e só sai na rota individual', async () => {
  const { patient, activity } = await scenario('2026-11.15');
  const owner = await login(patient.email);
  const url = `/activities/${activity.id}/photos`;
  const picture = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#cccccc' } }).png().toBuffer();
  const uploadId = randomUUID();
  const upload = () => owner.post(url).type('image/png').set('X-Attachment-Upload-Id', uploadId).set('X-Attachment-Sensitive', 'true')
    .set('X-Attachment-Caption', 'Legenda fictícia').send(picture);
  expect((await upload()).status).toBe(403);
  await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: '2026-12.50' } });
  const created = await upload();
  expect(created.status).toBe(201);
  expect((await upload()).body.photo.id).toBe(created.body.photo.id);
  expect((await owner.get(url)).body).toMatchObject([{ caption: '', sensitive: true }]);
  expect((await owner.get(url + '/' + created.body.photo.id + '/caption')).body.caption).toBe('Legenda fictícia');
  expect(created.body.activity.photos).toEqual([]);
  const professional = await createConfirmedUser({ email: 'profissional-foto@faisca.test', patient: false, therapist: true, privacyVersion: '2026-12.50' });
  const reader = await login(professional.email);
  const link = await createTestLink({ patientId: patient.id, therapistId: professional.id, sharedAreas: ['ACTIVITIES', 'ACTIVITY_PHOTOS'] });
  const remote = `/therapist/patients/${patient.id}${url}`;
  expect((await reader.get(remote + '/' + created.body.photo.id + '/caption')).status).toBe(200);
  await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: '2026-11.15' } });
  expect((await reader.get(remote)).body).toEqual([]);
  expect((await reader.get(remote + '/' + created.body.photo.id)).status).toBe(404);
  expect((await reader.get(remote + '/' + created.body.photo.id + '/caption')).status).toBe(403);
  await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: '2026-12.50' } });
  await prisma.therapistLink.update({ where: { id: link.id }, data: { sharedAreas: ['ACTIVITIES'] } });
  expect((await reader.get(remote + '/' + created.body.photo.id + '/caption')).status).toBe(403);
});

describe('vídeos e GIFs nas atividades', () => {
  it('permite anexar GIF sem som apenas ao dono com o aceite novo', async () => {
    const { patient, activity, url } = await scenario();
    const owner = await login(patient.email);
    const unrelated = await login((await createConfirmedUser({ email: 'outra@faisca.test', privacyVersion })).email);
    expect((await request(app).get(url)).status).toBe(401);
    expect((await unrelated.get(url)).status).toBe(403);
    expect((await unrelated.post(url).type('image/gif').send(bytes)).status).toBe(403);
    expect((await unrelated.delete(url)).status).toBe(403);
    await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: '2026-11.14' } });
    expect((await owner.post(url).type('image/gif').send(bytes)).status).toBe(403);
    expect(storage.put).not.toHaveBeenCalled();
    await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion } });
    const uploaded = await owner.post(`${url}?audio=keep`).type('image/gif').send(bytes);
    expect(uploaded.status).toBe(202);
    expect(uploaded.body).toEqual({ state: 'PENDING', keepAudio: false });
    expect(await prisma.actionVideo.findFirst({ where: { attachment: { activityId: activity.id } } }))
      .toMatchObject({ actionId: null, isGif: true, keepAudio: false });
    expect((await owner.get(`${url}/play`)).status).toBe(404);
    expect((await owner.delete(url)).status).toBe(204);
    expect((await owner.get(url)).body).toBeNull();
  });

  it('exige as duas áreas, os dois aceites e o vínculo ativo para a leitura profissional', async () => {
    const { patient, activity, url } = await scenario();
    const professional = await createConfirmedUser({
      email: 'profissional@faisca.test', patient: false, therapist: true, privacyVersion,
    });
    const link = await createTestLink({ patientId: patient.id, therapistId: professional.id, sharedAreas: ['ACTIVITIES'] });
    await prisma.actionVideo.create({ data: {
      activityId: activity.id, state: 'READY', outputVersion: '103a1fee-8ee6-4181-ab60-ac238edb9fda',
    } });
    const agent = await login(professional.email);
    const path = `/therapist/patients/${patient.id}${url}`;
    expect((await agent.get(path)).status).toBe(403);
    await prisma.therapistLink.update({ where: { id: link.id }, data: { sharedAreas: ['ACTIVITY_VIDEOS'] } });
    expect((await agent.get(path)).status).toBe(403);
    await prisma.therapistLink.update({ where: { id: link.id }, data: { sharedAreas: ['ACTIVITIES', 'ACTIVITY_VIDEOS'] } });
    await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: '2026-11.14' } });
    expect((await agent.get(`${path}/play`)).status).toBe(403);
    await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion } });
    await prisma.user.update({ where: { id: professional.id }, data: { privacyVersion: '2026-11.14' } });
    expect((await agent.get(`${path}/play`)).status).toBe(403);
    expect(storage.get).not.toHaveBeenCalled();
    await prisma.user.update({ where: { id: professional.id }, data: { privacyVersion } });
    expect((await agent.get(path)).body).toEqual({ state: 'READY' });
    const part = await agent.get(`${path}/play`).set('Range', 'bytes=0-1');
    expect(part.status).toBe(206);
    expect(part.headers['cache-control']).toBe('private, no-store');
    expect((await agent.delete(path)).status).toBe(403);
    await prisma.therapistLink.update({ where: { id: link.id }, data: { revokedAt: new Date() } });
    expect((await agent.get(`${path}/play`)).status).toBe(403);
  });

  it('permite retirar um anexo existente de atividade não realizada sem alterar o registro', async () => {
    const { patient, activity, url } = await scenario();
    const owner = await login(patient.email);
    await prisma.activity.update({ where: { id: activity.id }, data: { status: 'NAO_REALIZADA', wantBefore: 5 } });
    await prisma.actionVideo.create({ data: { activityId: activity.id, state: 'READY' } });
    expect((await owner.post(url).type('image/gif').send(bytes)).status).toBe(409);
    expect((await owner.delete(url)).status).toBe(204);
    expect(await prisma.activity.findUnique({ where: { id: activity.id } })).toMatchObject({ status: 'NAO_REALIZADA' });
  });

  it('limita a atividade concluída à leitura quando o prazo das fotos passa', async () => {
    const { patient, activity, url } = await scenario();
    const owner = await login(patient.email);
    await prisma.activity.update({ where: { id: activity.id }, data: {
      status: 'CONCLUIDA', wantBefore: 5, pleasure: 6, achievement: 7,
      completedAt: new Date('2026-10-01T15:00:00Z'), photosDeadlineAt: new Date('2026-10-08T15:00:00Z'),
    } });
    const video = await prisma.actionVideo.create({ data: { activityId: activity.id, state: 'READY' } });
    expect((await owner.post(url).type('image/gif').send(bytes)).status).toBe(409);
    expect((await owner.delete(url)).status).toBe(409);
    expect((await owner.get(url)).body).toMatchObject({ state: 'READY' });
    expect(await prisma.actionVideo.findUnique({ where: { id: video.id } })).toMatchObject({ activityId: activity.id });
  });
});
