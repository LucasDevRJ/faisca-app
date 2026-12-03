import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, dateOnlyToDate, startOfDayInAppZone, timeOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';

const endpoint = '/session-priorities';
const patientEmail = 'pauta-paciente@faisca.test';
const therapistEmail = 'pauta-psicologa@faisca.test';
const password = 'senha-ficticia-123';

let app: ReturnType<typeof createApp>;
let patientId: string;
let therapistId: string;
let linkId: string;

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer() });
  patientId = (await createConfirmedUser({ email: patientEmail })).id;
  therapistId = (await createConfirmedUser({ email: therapistEmail, patient: false, therapist: true })).id;
  linkId = (await createTestLink({ patientId, therapistId, sharedAreas: ['ACTIVITIES', 'THOUGHT_RECORDS', 'APPOINTMENTS'] })).id;
});

async function login(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/auth/login').send({ email, password })).status).toBe(200);
  return agent;
}

function seedActivity(userId = patientId) {
  return prisma.activity.create({
    data: { name: 'Atividade fictícia', userId, activityDate: dateOnlyToDate(todayInAppZone()), status: 'PLANEJADA' },
  });
}

function seedThought() {
  return prisma.thoughtRecord.create({
    data: {
      userId: patientId, situationDate: dateOnlyToDate(todayInAppZone()),
      situation: 'Situação fictícia', automaticThought: 'Pensamento fictício', beliefLevel: 5,
      behavior: 'Comportamento fictício', consequence: 'Consequência fictícia',
    },
  });
}

const therapistPath = () => `/therapist/patients/${patientId}${endpoint}`;
const activity = (id: string, marked = true) => ({ type: 'ACTIVITY', id, marked });

describe('pauta da próxima sessão', () => {
  it('aceita vários registros próprios sem mudar o conteúdo e é idempotente', async () => {
    const first = await seedActivity();
    const second = await seedActivity();
    const patient = await login(patientEmail);

    const responses = await Promise.all([
      patient.put(endpoint).send(activity(first.id)),
      patient.put(endpoint).send(activity(first.id)),
      patient.put(endpoint).send(activity(second.id)),
    ]);
    expect(responses.map((response) => response.status)).toEqual([204, 204, 204]);
    expect((await patient.get(endpoint)).body.records).toHaveLength(2);
    expect(await prisma.activity.findUnique({ where: { id: first.id } })).toEqual(first);
    expect(await prisma.sessionPriority.count()).toBe(2);

    expect((await patient.put(endpoint).send(activity(first.id, false))).status).toBe(204);
    expect((await patient.get(endpoint)).body.records).toEqual([expect.objectContaining({ id: second.id })]);
    await prisma.activity.delete({ where: { id: second.id } });
    expect((await patient.get(endpoint)).body.records).toEqual([]);
  });

  it('recusa escrita sem sessão, por profissional, de registro alheio e pelo prefixo de leitura', async () => {
    const other = await createConfirmedUser({ email: 'pauta-outra@faisca.test' });
    const own = await seedActivity();
    const foreign = await seedActivity(other.id);
    const patient = await login(patientEmail);
    const therapist = await login(therapistEmail);
    expect((await request(app).get(endpoint)).status).toBe(401);
    expect((await therapist.get(endpoint)).status).toBe(403);
    expect((await request(app).put(endpoint).send(activity(own.id))).status).toBe(401);
    expect((await therapist.put(endpoint).send(activity(own.id))).status).toBe(403);
    expect((await therapist.put(therapistPath()).send(activity(own.id))).status).toBe(403);
    expect((await patient.put(endpoint).send(activity(foreign.id))).status).toBe(403);
    expect((await patient.put(endpoint).send({ ...activity(own.id), userId: other.id })).status).toBe(400);
    expect(await prisma.sessionPriority.count()).toBe(0);
  });

  it('confere área, os dois aceites e vínculo a cada leitura', async () => {
    const thought = await seedThought();
    const patient = await login(patientEmail);
    const therapist = await login(therapistEmail);
    expect((await patient.put(endpoint).send({ type: 'THOUGHT_RECORD', id: thought.id, marked: true })).status).toBe(204);
    expect((await therapist.get(therapistPath())).body.records).toEqual([expect.objectContaining({ id: thought.id })]);

    await prisma.therapistLink.update({ where: { id: linkId }, data: { sharedAreas: ['ACTIVITIES'] } });
    expect((await therapist.get(therapistPath())).body.records).toEqual([]);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { sharedAreas: ['THOUGHT_RECORDS'] } });

    const patientVersion = (await prisma.user.findUniqueOrThrow({ where: { id: patientId } })).privacyVersion;
    await prisma.user.update({ where: { id: patientId }, data: { privacyVersion: null } });
    expect((await therapist.get(therapistPath())).body.records).toEqual([]);
    expect((await patient.put(endpoint).send({ type: 'THOUGHT_RECORD', id: thought.id, marked: true })).status).toBe(403);
    await prisma.user.update({ where: { id: patientId }, data: { privacyVersion: patientVersion } });
    await prisma.user.update({ where: { id: therapistId }, data: { privacyVersion: null } });
    expect((await therapist.get(therapistPath())).body.records).toEqual([]);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { revokedAt: new Date() } });
    expect((await therapist.get(therapistPath())).status).toBe(403);
  });

  it('o Lido da psicóloga conserva a pauta e não cria um destaque de Atividades', async () => {
    const target = await seedActivity();
    const patient = await login(patientEmail);
    const therapist = await login(therapistEmail);
    const marks = `/therapist/read-marks/${patientId}`;
    const body = { items: [{ type: 'ACTIVITY', id: target.id }] };
    expect((await therapist.put(marks).send(body)).status).toBe(403);
    expect((await patient.put(endpoint).send(activity(target.id))).status).toBe(204);
    expect((await therapist.put(marks).send(body)).status).toBe(200);
    expect((await therapist.get(therapistPath())).body.records[0]).toMatchObject({ id: target.id, readStatus: 'LIDO' });
    expect((await patient.get(endpoint)).body.records[0]).not.toHaveProperty('readStatus');
    expect(await prisma.activityReadRequest.count()).toBe(0);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { kind: 'PSIQUIATRIA' } });
    expect((await therapist.get(therapistPath())).status).toBe(403);
    expect((await therapist.put(marks).send(body)).status).toBe(403);
  });

  it('arquiva, permite remarcar e só mostra a data com agenda liberada', async () => {
    const target = await seedActivity();
    const sessionDay = addDays(todayInAppZone(), -1);
    await prisma.appointment.create({
      data: { userId: patientId, appointmentDate: dateOnlyToDate(sessionDay), appointmentTime: timeOnlyToDate('15:00') },
    });
    const old = await prisma.sessionPriority.create({
      data: { userId: patientId, activityId: target.id, markedAt: startOfDayInAppZone(sessionDay) },
    });
    const patient = await login(patientEmail);
    const therapist = await login(therapistEmail);
    expect((await therapist.get(therapistPath())).body).toMatchObject({ records: [], history: [{ id: old.id, date: sessionDay }] });
    expect((await patient.put(endpoint).send(activity(target.id))).status).toBe(204);
    expect((await therapist.get(therapistPath())).body.records).toHaveLength(1);
    expect((await patient.put(endpoint).send(activity(target.id, false))).status).toBe(204);
    expect((await patient.get(endpoint).query({ archive: old.id })).body.records).toHaveLength(1);

    await prisma.therapistLink.update({ where: { id: linkId }, data: { sharedAreas: ['ACTIVITIES'] } });
    expect((await therapist.get(therapistPath())).body.history).toEqual([{ id: old.id, date: null }]);
    expect((await therapist.get(therapistPath()).query({ archive: old.id })).body.records).toHaveLength(1);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { sharedAreas: ['APPOINTMENTS'] } });
    expect((await therapist.get(therapistPath())).body.history).toEqual([]);
  });
});
