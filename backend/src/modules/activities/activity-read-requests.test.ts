import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import type { ActivityStatus } from '../../generated/prisma/client.js';
import { addDays, dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { SHARED_AREAS } from '../../lib/shared-areas.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { activityChangedAt } from '../read-marks/read-marks.service.js';

// "Pedir para ler" nas Atividades (DEC-147, #196). O paciente pede; as profissionais que veem as
// Atividades leem pelo "Para ler" e pelo "Lido" que já existem. Dados fictícios (regra 5).
const PASSWORD = 'senha-ficticia-123';
const PATIENT = 'paciente@faisca.test';
const OTHER_PATIENT = 'outra-paciente@faisca.test';
const THERAPIST = 'terapeuta@faisca.test';
const NO_ACTIVITIES_THERAPIST = 'psiquiatra-sem-atividades@faisca.test';
const OUTSIDER = 'outra-terapeuta@faisca.test';

let app: ReturnType<typeof createApp>;
let patientId: string;
let otherPatientId: string;
let therapistId: string;
let therapistLinkId: string;

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer() });
  patientId = (await createConfirmedUser({ email: PATIENT })).id;
  otherPatientId = (await createConfirmedUser({ email: OTHER_PATIENT })).id;
  therapistId = (await createConfirmedUser({ email: THERAPIST, patient: false, therapist: true })).id;
  const noActivitiesId = (
    await createConfirmedUser({ email: NO_ACTIVITIES_THERAPIST, patient: false, therapist: true, professionalKind: 'PSIQUIATRIA' })
  ).id;
  const outsiderId = (await createConfirmedUser({ email: OUTSIDER, patient: false, therapist: true })).id;
  therapistLinkId = (await createTestLink({ patientId, therapistId })).id;
  // A psiquiatra vê tudo, menos as Atividades (DEC-097).
  await createTestLink({
    patientId,
    therapistId: noActivitiesId,
    kind: 'PSIQUIATRIA',
    sharedAreas: SHARED_AREAS.filter((area) => area !== 'ACTIVITIES'),
  });
  await createTestLink({ patientId: otherPatientId, therapistId: outsiderId });
});

async function loginAgent(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

const today = () => todayInAppZone();
const range = () => ({ from: addDays(today(), -30), to: addDays(today(), 7) });
const readRequest = (id: string) => `/activities/${id}/read-request`;
const marks = (id = patientId) => `/therapist/read-marks/${id}`;
const base = (id = patientId) => `/therapist/patients/${id}`;
const item = (id: string) => ({ type: 'ACTIVITY', id });

// Uma atividade em cada estado, com os campos que os CHECKs pedem.
function seedActivity(status: ActivityStatus = 'CONCLUIDA', userId = patientId) {
  const common = { userId, name: 'Caminhada fictícia', activityDate: dateOnlyToDate(today()), status };
  if (status === 'CONCLUIDA') {
    return prisma.activity.create({
      data: { ...common, wantBefore: 4, pleasure: 6, achievement: 7, observation: 'Observação fictícia.', completedAt: new Date() },
    });
  }
  if (status === 'NAO_REALIZADA') return prisma.activity.create({ data: { ...common, observation: 'Não deu, tudo bem.' } });
  if (status === 'PENDENTE') return prisma.activity.create({ data: { ...common, wantBefore: 3 } });
  return prisma.activity.create({ data: common });
}

describe('pedido do paciente: autorização (regra 1)', () => {
  it('sem sessão: 401; conta só de profissional: 403; nada gravado', async () => {
    const { id } = await seedActivity();

    expect((await request(app).put(readRequest(id)).send({ requested: true })).status).toBe(401);
    const professional = await (await loginAgent(THERAPIST)).put(readRequest(id)).send({ requested: true });
    expect(professional.status).toBe(403);
    expect(await prisma.activityReadRequest.count()).toBe(0);
  });

  it('atividade de outra pessoa: 403, e nem o pedido nem a atividade mudam', async () => {
    const other = await seedActivity('CONCLUIDA', otherPatientId);
    const patient = await loginAgent(PATIENT);

    const res = await patient.put(readRequest(other.id)).send({ requested: true });

    expect(res.status).toBe(403);
    expect(await prisma.activityReadRequest.count()).toBe(0);
    expect(await prisma.activity.findUniqueOrThrow({ where: { id: other.id } })).toEqual(other);
  });

  it('atividade que não existe: 404; id malformado ou corpo errado: 400', async () => {
    const { id } = await seedActivity();
    const patient = await loginAgent(PATIENT);

    expect((await patient.put(readRequest('00000000-0000-4000-8000-000000000000')).send({ requested: true })).status).toBe(404);
    expect((await patient.put(readRequest('nao-e-uuid')).send({ requested: true })).status).toBe(400);
    expect((await patient.put(readRequest(id)).send({})).status).toBe(400);
    expect((await patient.put(readRequest(id)).send({ requested: 'sim' })).status).toBe(400);
    // O dono vem da sessão: um userId no corpo é recusado.
    expect((await patient.put(readRequest(id)).send({ requested: true, userId: otherPatientId })).status).toBe(400);
    expect(await prisma.activityReadRequest.count()).toBe(0);
  });

  it('a profissional não grava o pedido: /therapist/patients continua só leitura', async () => {
    const { id } = await seedActivity();
    const res = await (await loginAgent(THERAPIST)).put(`${base()}/activities/${id}/read-request`).send({ requested: true });

    expect(res.status).toBe(403);
    expect(await prisma.activityReadRequest.count()).toBe(0);
  });
});

describe('pedido do paciente: caso permitido', () => {
  it('pede numa concluída sem mudar a atividade (regra 2), desfaz e vê o estado na lista', async () => {
    const activity = await seedActivity('CONCLUIDA');
    const patient = await loginAgent(PATIENT);

    const asked = await patient.put(readRequest(activity.id)).send({ requested: true });
    expect(asked.status).toBe(200);
    expect(asked.body.activity.readRequestedAt).toEqual(expect.any(String));
    // O registro final continua igual, inclusive o updatedAt.
    expect(await prisma.activity.findUniqueOrThrow({ where: { id: activity.id } })).toEqual(activity);

    const list = await patient.get('/activities').query(range());
    expect(list.body.activities[0].readRequestedAt).toBe(asked.body.activity.readRequestedAt);

    const undone = await patient.put(readRequest(activity.id)).send({ requested: false });
    expect(undone.status).toBe(200);
    expect(undone.body.activity.readRequestedAt).toBeNull();
    expect(await prisma.activityReadRequest.count()).toBe(0);
    // Desfazer sem pedido não é erro.
    expect((await patient.put(readRequest(activity.id)).send({ requested: false })).status).toBe(200);
  });

  it('vale em qualquer estado: planejada, pendente e não realizada', async () => {
    const patient = await loginAgent(PATIENT);
    for (const status of ['PLANEJADA', 'PENDENTE', 'NAO_REALIZADA'] as const) {
      const activity = await seedActivity(status);
      const res = await patient.put(readRequest(activity.id)).send({ requested: true });
      expect(res.status).toBe(200);
      expect(res.body.activity.status).toBe(status);
    }
    expect(await prisma.activityReadRequest.count()).toBe(3);
  });

  it('pedir de novo renova a data do pedido', async () => {
    const activity = await seedActivity();
    await prisma.activityReadRequest.create({ data: { activityId: activity.id, requestedAt: new Date(Date.now() - 60_000) } });

    const res = await (await loginAgent(PATIENT)).put(readRequest(activity.id)).send({ requested: true });

    expect(new Date(res.body.activity.readRequestedAt).getTime()).toBeGreaterThan(Date.now() - 30_000);
  });

  it('apagar a atividade (ainda aberta) apaga o pedido e as marcas em cascata', async () => {
    const activity = await seedActivity('PLANEJADA');
    const patient = await loginAgent(PATIENT);
    await patient.put(readRequest(activity.id)).send({ requested: true });
    await (await loginAgent(THERAPIST)).put(marks()).send({ items: [item(activity.id)] });

    expect((await patient.delete(`/activities/${activity.id}`)).status).toBe(204);
    expect(await prisma.activityReadRequest.count()).toBe(0);
    expect(await prisma.readMark.count()).toBe(0);
  });
});

describe('o que a profissional vê (DEC-147)', () => {
  it('sem pedido, a atividade não entra no "Para ler" e não tem status de leitura', async () => {
    await seedActivity();
    const therapist = await loginAgent(THERAPIST);

    const unread = await therapist.get(`${base()}/unread`);
    expect(unread.body.activities).toEqual([]);
    expect(unread.body.counts.activities).toBe(0);

    const list = await therapist.get(`${base()}/activities`).query(range());
    expect(list.body.activities[0]).toMatchObject({ readRequestedAt: null, readStatus: null, readAt: null });
  });

  it('com pedido: entra no "Para ler", no contador e na lista; marcada, fica lida', async () => {
    const activity = await seedActivity();
    await (await loginAgent(PATIENT)).put(readRequest(activity.id)).send({ requested: true });
    const therapist = await loginAgent(THERAPIST);

    const unread = await therapist.get(`${base()}/unread`);
    expect(unread.status).toBe(200);
    expect(unread.body.activities).toEqual([
      expect.objectContaining({ id: activity.id, readStatus: 'NAO_LIDO', readRequestedAt: expect.any(String) }),
    ]);
    expect(unread.body.counts.activities).toBe(1);
    expect((await therapist.get('/links/patients')).body.patients).toEqual([
      expect.objectContaining({ id: patientId, unreadCount: 1 }),
    ]);

    expect((await therapist.put(marks()).send({ items: [item(activity.id)] })).status).toBe(200);

    const list = await therapist.get(`${base()}/activities`).query(range());
    expect(list.body.activities[0]).toMatchObject({ id: activity.id, readStatus: 'LIDO', readAt: expect.any(String) });
    expect((await therapist.get(`${base()}/unread`)).body.counts.activities).toBe(0);
    // A marca não muda a atividade (regra 2).
    expect(await prisma.activity.findUniqueOrThrow({ where: { id: activity.id } })).toEqual(activity);
  });

  it('pedir de novo depois da leitura traz a atividade de volta ao "Para ler"', async () => {
    const activity = await seedActivity();
    const patient = await loginAgent(PATIENT);
    await prisma.activityReadRequest.create({ data: { activityId: activity.id, requestedAt: new Date(Date.now() - 120_000) } });
    // Lida depois do pedido e da criação da atividade: está em dia.
    await prisma.readMark.create({ data: { therapistId, patientId, activityId: activity.id, readAt: new Date() } });
    const therapist = await loginAgent(THERAPIST);
    expect((await therapist.get(`${base()}/unread`)).body.counts.activities).toBe(0);

    await patient.put(readRequest(activity.id)).send({ requested: true });

    const unread = await therapist.get(`${base()}/unread`);
    expect(unread.body.activities).toEqual([expect.objectContaining({ id: activity.id, readStatus: 'ATUALIZADO' })]);
  });

  it('desfeito o pedido, a atividade sai do "Para ler" e do contador', async () => {
    const activity = await seedActivity();
    const patient = await loginAgent(PATIENT);
    await patient.put(readRequest(activity.id)).send({ requested: true });
    await patient.put(readRequest(activity.id)).send({ requested: false });

    const therapist = await loginAgent(THERAPIST);
    expect((await therapist.get(`${base()}/unread`)).body.activities).toEqual([]);
    expect((await therapist.get('/links/patients')).body.patients[0].unreadCount).toBe(0);
  });

  it('marcar uma atividade sem pedido, ou de outra pessoa: 403 e nada gravado', async () => {
    const unrequested = await seedActivity();
    const requested = await seedActivity();
    const other = await seedActivity('CONCLUIDA', otherPatientId);
    await prisma.activityReadRequest.createMany({ data: [{ activityId: requested.id }, { activityId: other.id }] });
    const therapist = await loginAgent(THERAPIST);

    expect((await therapist.put(marks()).send({ items: [item(unrequested.id)] })).status).toBe(403);
    // Misturada com uma válida, recusa o pedido inteiro.
    expect((await therapist.put(marks()).send({ items: [item(requested.id), item(other.id)] })).status).toBe(403);
    expect(await prisma.readMark.count()).toBe(0);
  });

  it('sem a área Atividades liberada: "Para ler" null, e marcar é 403', async () => {
    const activity = await seedActivity();
    await prisma.activityReadRequest.create({ data: { activityId: activity.id } });
    const psychiatrist = await loginAgent(NO_ACTIVITIES_THERAPIST);

    const unread = await psychiatrist.get(`${base()}/unread`);
    expect(unread.body.activities).toBeNull();
    expect(unread.body.counts.activities).toBeNull();
    expect((await psychiatrist.get('/links/patients')).body.patients[0].unreadCount).toBe(0);
    expect((await psychiatrist.put(marks()).send({ items: [item(activity.id)] })).status).toBe(403);
    expect(await prisma.readMark.count()).toBe(0);
  });

  it('profissional sem vínculo com o paciente: 403 no "Para ler" e nas marcas', async () => {
    const activity = await seedActivity();
    await prisma.activityReadRequest.create({ data: { activityId: activity.id } });
    const outsider = await loginAgent(OUTSIDER);

    expect((await outsider.get(`${base()}/unread`)).status).toBe(403);
    expect((await outsider.put(marks()).send({ items: [item(activity.id)] })).status).toBe(403);
    expect(await prisma.readMark.count()).toBe(0);
  });
});

describe('"Lido" para o paciente (DEC-117) nas atividades pedidas', () => {
  it('aparece com o pedido e os dois lados ligados; some ao desfazer ou pedir de novo', async () => {
    const activity = await seedActivity();
    await prisma.therapistLink.update({
      where: { id: therapistLinkId },
      data: { readReceiptsRequestedAt: new Date(), readReceiptsSharedAt: new Date() },
    });
    const patient = await loginAgent(PATIENT);
    await prisma.activityReadRequest.create({ data: { activityId: activity.id, requestedAt: new Date(Date.now() - 60_000) } });
    await (await loginAgent(THERAPIST)).put(marks()).send({ items: [item(activity.id)] });

    const shown = await patient.get('/read-receipts');
    expect(shown.body.receipts).toEqual([expect.objectContaining({ type: 'ACTIVITY', id: activity.id, kind: 'PSICOLOGIA' })]);

    // Pedir de novo: a leitura antiga não vale para o pedido novo.
    await patient.put(readRequest(activity.id)).send({ requested: true });
    expect((await patient.get('/read-receipts')).body.receipts).toEqual([]);

    // Desfeito o pedido, a marca antiga também não aparece.
    await (await loginAgent(THERAPIST)).put(marks()).send({ items: [item(activity.id)] });
    await patient.put(readRequest(activity.id)).send({ requested: false });
    expect((await patient.get('/read-receipts')).body.receipts).toEqual([]);
  });
});

describe('casos negados do "Lido" e do "Marcar como não lido"', () => {
  it('"Marcar como não lido" numa atividade: a psicóloga desfaz; sem a área Atividades, 403', async () => {
    const activity = await seedActivity();
    await prisma.activityReadRequest.create({ data: { activityId: activity.id } });
    const therapist = await loginAgent(THERAPIST);
    await therapist.put(marks()).send({ items: [item(activity.id)] });

    const denied = await (await loginAgent(NO_ACTIVITIES_THERAPIST)).delete(marks()).send({ items: [item(activity.id)] });
    expect(denied.status).toBe(403);
    expect(await prisma.readMark.count()).toBe(1);

    const undone = await therapist.delete(marks()).send({ items: [item(activity.id)] });
    expect(undone.status).toBe(200);
    expect(await prisma.readMark.count()).toBe(0);
    expect((await therapist.get(`${base()}/unread`)).body.counts.activities).toBe(1);
  });

  it('o "Lido" de uma profissional sem a área Atividades não aparece para o paciente, mesmo com a marca', async () => {
    const activity = await seedActivity();
    await prisma.activityReadRequest.create({ data: { activityId: activity.id, requestedAt: new Date(Date.now() - 60_000) } });
    const psychiatrist = await prisma.user.findUniqueOrThrow({ where: { email: NO_ACTIVITIES_THERAPIST } });
    // Os dois lados ligados e uma marca antiga, de quando ela ainda via as atividades.
    await prisma.therapistLink.updateMany({
      where: { patientId, therapistId: psychiatrist.id },
      data: { readReceiptsRequestedAt: new Date(), readReceiptsSharedAt: new Date() },
    });
    await prisma.readMark.create({ data: { therapistId: psychiatrist.id, patientId, activityId: activity.id } });

    const res = await (await loginAgent(PATIENT)).get('/read-receipts');

    expect(res.status).toBe(200);
    expect(res.body.receipts).toEqual([]);
  });
});

describe('a última mudança da atividade, sem banco', () => {
  it('vale a mais recente entre a mudança do registro e o pedido', () => {
    const updatedAt = new Date('2026-11-20T12:00:00Z');
    expect(activityChangedAt(updatedAt, new Date('2026-11-20T11:00:00Z'))).toEqual(updatedAt);
    expect(activityChangedAt(updatedAt, new Date('2026-11-21T09:00:00Z'))).toEqual(new Date('2026-11-21T09:00:00Z'));
  });
});
