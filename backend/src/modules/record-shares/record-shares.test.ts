import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { addDays, dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';

const EMAIL = {
  patient: 'paciente-compartilhamento@faisca.test',
  other: 'outra-pessoa-compartilhamento@faisca.test',
  psychologist: 'psicologa-compartilhamento@faisca.test',
  psychiatrist: 'psiquiatra-compartilhamento@faisca.test',
};
let app: ReturnType<typeof createApp>;
let patientId: string;
let otherId: string;
let psychologistId: string;
let psychiatristId: string;
let entry: { recordType: 'ACTIVITY'; recordId: string; linkId: string };
let date: string;

async function login(role: keyof typeof EMAIL) {
  const agent = request.agent(app);
  expect((await agent.post('/auth/login').send({ email: EMAIL[role], password: 'senha-ficticia-123' })).status).toBe(200);
  return agent;
}

function recipients(recordType: string, recordId: string) {
  return `/record-shares/recipients?recordType=${recordType}&recordId=${recordId}`;
}

async function createShare(agent: Awaited<ReturnType<typeof login>>, input: { recordType: string; recordId: string; linkId: string } = entry) {
  const created = await agent.post('/record-shares').send(input);
  expect(created.status).toBe(201);
  expect(created.body).toEqual({ id: expect.any(String) });
  return `/record-shares/${created.body.id as string}`;
}

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer() });
  const [patient, other, psychologist, psychiatrist] = await Promise.all([
    createConfirmedUser({ email: EMAIL.patient }),
    createConfirmedUser({ email: EMAIL.other }),
    createConfirmedUser({ email: EMAIL.psychologist, name: 'Psicóloga Fictícia', patient: false, therapist: true }),
    createConfirmedUser({ email: EMAIL.psychiatrist, name: 'Psiquiatra Fictícia', patient: false, therapist: true, professionalKind: 'PSIQUIATRIA' }),
  ]);
  patientId = patient.id;
  otherId = other.id;
  psychologistId = psychologist.id;
  psychiatristId = psychiatrist.id;
  date = todayInAppZone();
  const [activity, link] = await Promise.all([
    prisma.activity.create({ data: { userId: patientId, name: 'Registro fictício', activityDate: dateOnlyToDate(date), status: 'PLANEJADA' } }),
    createTestLink({ patientId, therapistId: psychologistId }),
  ]);
  entry = { recordType: 'ACTIVITY', recordId: activity.id, linkId: link.id };
});

describe('compartilhamento protegido de registros', () => {
  it('reutiliza a referência e só resolve para a destinatária escolhida', async () => {
    const second = await createTestLink({ patientId, therapistId: psychiatristId, kind: 'PSIQUIATRIA' });
    const [patient, psychologist, psychiatrist] = await Promise.all([login('patient'), login('psychologist'), login('psychiatrist')]);
    const list = await patient.get(recipients(entry.recordType, entry.recordId));
    expect(list.status).toBe(200);
    expect(list.body.recipients).toEqual(expect.arrayContaining([
      { linkId: entry.linkId, name: 'Psicóloga Fictícia', kind: 'PSICOLOGIA', blockedReason: null },
      { linkId: second.id, name: 'Psiquiatra Fictícia', kind: 'PSIQUIATRIA', blockedReason: null },
    ]));
    expect(list.body.recipients).toHaveLength(2);
    const path = await createShare(patient);
    expect(await createShare(patient)).toBe(path);
    const resolved = await psychologist.get(path);
    expect(resolved.status).toBe(200);
    expect(resolved.headers['cache-control']).toBe('no-store');
    expect(resolved.body).toEqual({ patientId, record: { type: 'ACTIVITY', id: entry.recordId, date } });
    const forwarded = await psychiatrist.get(path);
    expect(forwarded.status).toBe(403);
    expect(forwarded.body).toEqual((await psychiatrist.get(`/record-shares/${randomUUID()}`)).body);
    expect((await psychiatrist.get(await createShare(patient, { ...entry, linkId: second.id }))).status).toBe(200);
  });

  it('exige sessão, perfil e registro e vínculo do paciente autenticado', async () => {
    const list = recipients(entry.recordType, entry.recordId);
    const path = await createShare(await login('patient'));
    const [other, psychologist] = await Promise.all([login('other'), login('psychologist')]);
    expect((await request(app).get(list)).status).toBe(401);
    expect((await request(app).post('/record-shares').send(entry)).status).toBe(401);
    expect((await request(app).get(path)).status).toBe(401);
    expect((await other.get(list)).status).toBe(403);
    expect((await other.get(path)).status).toBe(403);
    expect((await other.post('/record-shares').send(entry)).status).toBe(403);
    expect((await psychologist.get(list)).status).toBe(403);
    expect((await psychologist.post('/record-shares').send(entry)).status).toBe(403);
    const otherLink = await createTestLink({ patientId: otherId, therapistId: psychologistId });
    expect((await other.post('/record-shares').send({ ...entry, linkId: otherLink.id })).status).toBe(403);
  });

  it('só oferece à psiquiatra registros dentro do seu período de leitura', async () => {
    const second = await createTestLink({ patientId, therapistId: psychiatristId, kind: 'PSIQUIATRIA' });
    const [patient, psychiatrist] = await Promise.all([login('patient'), login('psychiatrist')]);
    const path = await createShare(patient, { ...entry, linkId: second.id });
    await prisma.activity.update({ where: { id: entry.recordId }, data: { activityDate: dateOnlyToDate(addDays(date, 1)) } });
    const list = await patient.get(recipients(entry.recordType, entry.recordId));
    expect(list.body.recipients).toEqual(expect.arrayContaining([
      expect.objectContaining({ linkId: entry.linkId, blockedReason: null }),
      expect.objectContaining({ linkId: second.id, blockedReason: 'OUTSIDE_PERIOD' }),
    ]));
    expect((await patient.post('/record-shares').send({ ...entry, linkId: second.id })).status).toBe(403);
    expect((await psychiatrist.get(path)).status).toBe(403);
    await createShare(patient);
  });

  it('reconfere a área, o vínculo exato e a exclusão do registro', async () => {
    const [patient, psychologist] = await Promise.all([login('patient'), login('psychologist')]);
    const path = await createShare(patient);
    await prisma.therapistLink.update({ where: { id: entry.linkId }, data: { sharedAreas: ['TASKS'] } });
    expect((await patient.get(recipients(entry.recordType, entry.recordId))).body.recipients[0].blockedReason).toBe('AREA_NOT_SHARED');
    expect((await patient.post('/record-shares').send(entry)).status).toBe(403);
    expect((await psychologist.get(path)).status).toBe(403);
    expect((await patient.post('/link/revoke').send({ linkId: entry.linkId })).status).toBe(204);
    expect((await patient.get(recipients(entry.recordType, entry.recordId))).body.recipients).toEqual([]);
    expect(await prisma.recordShare.count()).toBe(0);
    const newLink = await createTestLink({ patientId, therapistId: psychologistId });
    expect((await psychologist.get(path)).status).toBe(403);
    const newPath = await createShare(patient, { ...entry, linkId: newLink.id });
    expect((await patient.delete(`/activities/${entry.recordId}`)).status).toBe(204);
    expect((await psychologist.get(newPath)).status).toBe(403);
    expect(await prisma.recordShare.count()).toBe(0);
  });

  it('reconfere o aceite de ambas as pessoas e separa as duas caixas do dia', async () => {
    const [patient, psychologist] = await Promise.all([login('patient'), login('psychologist')]);
    const day = await prisma.dailyCheckIn.create({ data: { userId: patientId, checkInDate: dateOnlyToDate(date), mood: 0 } });
    const input = { ...entry, recordId: day.id, recordType: 'SLEEP_MOOD' };
    const created = await patient.post('/record-shares').send(input);
    expect(created.status).toBe(201);
    const path = `/record-shares/${created.body.id as string}`;
    expect((await psychologist.get(path)).status).toBe(200);
    expect((await patient.post('/record-shares').send({ ...input, recordType: 'MEDICATION' })).status).toBe(403);
    for (const id of [patientId, psychologistId]) {
      const previous = await prisma.user.findUniqueOrThrow({ where: { id }, select: { privacyVersion: true } });
      await prisma.user.update({ where: { id }, data: { privacyVersion: '2026-11.6' } });
      expect((await patient.get(recipients(input.recordType, day.id))).body.recipients[0].blockedReason).toBe('PRIVACY_REQUIRED');
      expect((await patient.post('/record-shares').send(input)).status).toBe(403);
      expect((await psychologist.get(path)).status).toBe(403);
      await prisma.user.update({ where: { id }, data: previous });
    }
    expect((await patient.put(`/daily-check-ins/${date}`).send({ medication: 'TOMOU' })).status).toBe(200);
    expect((await psychologist.get(path)).status).toBe(403);
    const medication = await patient.post('/record-shares').send({ ...input, recordType: 'MEDICATION' });
    expect(medication.status).toBe(201);
    expect((await psychologist.get(`/record-shares/${medication.body.id as string}`)).body.record).toEqual({ type: 'MEDICATION', id: day.id, date });
    expect((await patient.put(`/daily-check-ins/${date}`).send({ mood: 5, medication: 'TOMOU' })).status).toBe(200);
    expect((await psychologist.get(path)).status).toBe(403);
    expect(await createShare(patient, input)).not.toBe(path);
  });
});
