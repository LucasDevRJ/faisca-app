import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { reportFontRuns } from '../../lib/pdf-document.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import * as renderer from './cycle-report-pdf.js';
import { collectReportRecords } from './cycle-report-records.js';

const password = 'senha-ficticia-123';
const today = todayInAppZone();
const from = addDays(today, -3);
const to = addDays(today, 3);
const own = '/records/cycle-report';
let app: ReturnType<typeof createApp>;
let patientId: string;
let therapistId: string;
let otherId: string;
let linkId: string;
let professional: string;

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer() });
  patientId = (await createConfirmedUser({ name: 'Alex Fictício', email: 'pdf@faisca.test' })).id;
  otherId = (await createConfirmedUser({ email: 'outra-pessoa-pdf@faisca.test' })).id;
  therapistId = (await createConfirmedUser({ email: 'psicologa-pdf@faisca.test', patient: false, therapist: true })).id;
  linkId = (await createTestLink({ patientId, therapistId })).id;
  professional = `/therapist/patients/${patientId}/records/cycle-report`;
  await prisma.appointment.createMany({ data: [from, to].map((day) => ({ userId: patientId, appointmentDate: dateOnlyToDate(day) })) });
});
afterEach(() => vi.restoreAllMocks());

async function login(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/auth/login').send({ email, password })).status).toBe(200);
  return agent;
}

async function activity(day: string, name: string, userId = patientId) {
  return prisma.activity.create({ data: { userId, activityDate: dateOnlyToDate(day), name, status: 'PLANEJADA' } });
}

async function thought() {
  return prisma.thoughtRecord.create({ data: {
    userId: patientId, situationDate: dateOnlyToDate(today), situation: 'Situação fictícia', automaticThought: 'Pensamento fictício',
    beliefLevel: 6, behavior: 'Comportamento fictício', consequence: 'Consequência fictícia',
    emotions: { create: [{ emotion: 'TRISTEZA', intensity: 5 }] },
  } });
}

function pdfRequest(agent: Awaited<ReturnType<typeof login>>, path: string, revision: string, areas: string) {
  return agent.get(`${path}/pdf`).query({ revision, areas });
}

describe('PDF do ciclo (#223)', () => {
  it('preserva emojis em fonte local e representa caracteres raros sem glifo', async () => {
    const parts = reportFontRuns('Alegria 😊 漢', 'Body');
    expect(parts.runs).toContainEqual({ font: 'Emoji', value: '😊' });
    expect(parts.runs.map((run) => run.value).join('')).toContain('[U+6F22]');
    expect(parts.unsupported).toBe(true);
    const pdf = await renderer.renderCycleReport({ from, to, sessionDate: to, sessionTime: null, truncated: false }, 'Alex', [
      { key: '1', area: 'ACTIVITIES', date: from, title: 'Atividade 😊', fields: [['Comentário', 'Relato fictício 😊 漢']], related: [] },
    ]);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
  it('exige sessão, perfil de paciente, vínculo ativo e área da agenda', async () => {
    expect((await request(app).get(own)).status).toBe(401);
    expect((await request(app).get(professional)).status).toBe(401);
    expect((await request(app).get(`${own}/pdf`)).status).toBe(401);
    expect((await request(app).get(`${professional}/pdf`)).status).toBe(401);
    const patient = await login('pdf@faisca.test');
    const therapist = await login('psicologa-pdf@faisca.test');
    expect((await therapist.get(own)).status).toBe(403);
    expect((await therapist.get(`${own}/pdf`)).status).toBe(403);
    expect((await patient.get(professional)).status).toBe(403);
    expect((await therapist.get(`/therapist/patients/${otherId}/records/cycle-report`)).status).toBe(403);
    expect((await therapist.get(`/therapist/patients/${otherId}/records/cycle-report/pdf`)).status).toBe(403);
    expect((await therapist.get('/therapist/patients/invalido/records/cycle-report')).status).toBe(403);
    expect((await therapist.post(professional).send({})).status).toBe(403);
    expect((await therapist.get(professional)).status).toBe(200);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { sharedAreas: ['ACTIVITIES'] } });
    expect((await therapist.get(professional)).status).toBe(403);
    expect((await therapist.get(`${professional}/pdf`)).status).toBe(403);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { sharedAreas: ['APPOINTMENTS', 'ACTIVITIES'], revokedAt: new Date() } });
    expect((await therapist.get(professional)).status).toBe(403);
  });

  it('entrega PDF privado só com registros próprios, do ciclo e das áreas escolhidas', async () => {
    const first = await activity(from, 'Primeiro registro fictício');
    await activity(to, 'Último registro fictício');
    await activity(addDays(from, -1), 'Antes do ciclo');
    await activity(addDays(to, 1), 'Depois do ciclo');
    await activity(today, 'Registro de outra pessoa', otherId);
    const linked = await thought();
    await prisma.recordLink.create({ data: { userId: patientId, sourceType: 'ACTIVITY', sourceId: first.id, targetType: 'THOUGHT_RECORD', targetId: linked.id } });
    const patient = await login('pdf@faisca.test');
    const options = await patient.get(own);
    expect(options.status).toBe(200);
    expect(options.headers['cache-control']).toBe('no-store');
    expect(options.body.period).toMatchObject({ from, to, sessionDate: to });
    const spy = vi.spyOn(renderer, 'renderCycleReport');
    const pdf = await pdfRequest(patient, own, options.body.revision, 'ACTIVITIES');
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toMatch(/^application\/pdf/);
    expect(pdf.headers['content-disposition']).toContain('faisca-registros-ciclo.pdf');
    expect(pdf.headers['cache-control']).toBe('no-store');
    expect(spy.mock.calls[0]![1]).toBe('Alex');
    expect(spy.mock.calls[0]![2].map((record) => record.title)).toEqual(['Primeiro registro fictício', 'Último registro fictício']);
    expect(spy.mock.calls[0]![2].every((record) => record.related.length === 0)).toBe(true);
    const withLink = await pdfRequest(patient, own, options.body.revision, 'THOUGHT_RECORDS,ACTIVITIES');
    expect(withLink.status).toBe(200);
    const records = spy.mock.calls[1]![2];
    expect(records.find((record) => record.key === `ACTIVITY:${first.id}`)?.related).toEqual([`THOUGHT_RECORD:${linked.id}`]);
    expect(records.find((record) => record.key === `THOUGHT_RECORD:${linked.id}`)?.related).toEqual([`ACTIVITY:${first.id}`]);
  });

  it('filtra aceites das duas contas e impede seleção forjada ou revogada', async () => {
    await activity(today, 'Atividade de teste');
    await thought();
    const therapist = await login('psicologa-pdf@faisca.test');
    const options = await therapist.get(professional);
    expect(options.body.areas.map((area: { id: string }) => area.id)).toContain('THOUGHT_RECORDS');
    await prisma.therapistLink.update({ where: { id: linkId }, data: { sharedAreas: ['APPOINTMENTS', 'ACTIVITIES', 'THOUGHT_RECORDS'] } });
    await prisma.user.update({ where: { id: patientId }, data: { privacyVersion: '2026-10' } });
    const updated = await therapist.get(professional);
    expect(updated.body.areas).toEqual([{ id: 'ACTIVITIES', label: 'Atividades' }]);
    expect((await pdfRequest(therapist, professional, options.body.revision, 'THOUGHT_RECORDS')).status).toBe(403);
    expect((await pdfRequest(therapist, professional, options.body.revision, 'ACTIVITIES')).status).toBe(409);
    const spy = vi.spyOn(renderer, 'renderCycleReport');
    expect((await pdfRequest(therapist, professional, updated.body.revision, 'ACTIVITIES')).status).toBe(200);
    expect(spy.mock.calls[0]![2].map((record) => record.area)).toEqual(['ACTIVITIES']);
    await prisma.user.update({ where: { id: patientId }, data: { privacyVersion: '2026-10.2' } });
    await prisma.user.update({ where: { id: therapistId }, data: { privacyVersion: '2026-10' } });
    expect((await therapist.get(professional)).body.areas).toEqual([{ id: 'ACTIVITIES', label: 'Atividades' }]);
  });

  it('recusa a psiquiatra, mesmo com vínculo, agenda e consentimentos', async () => {
    const psychiatrist = await createConfirmedUser({ email: 'psiquiatra-pdf@faisca.test', therapist: true, patient: false, professionalKind: 'PSIQUIATRIA' });
    await createTestLink({ patientId, therapistId: psychiatrist.id, kind: 'PSIQUIATRIA' });
    const agent = await login('psiquiatra-pdf@faisca.test');
    expect((await agent.get(professional)).status).toBe(403);
  });

  it('não entrega arquivo se a área for revogada durante a montagem', async () => {
    await activity(today, 'Registro fictício');
    const therapist = await login('psicologa-pdf@faisca.test');
    const options = await therapist.get(professional);
    vi.spyOn(renderer, 'renderCycleReport').mockImplementationOnce(async () => {
      await prisma.therapistLink.update({ where: { id: linkId }, data: { revokedAt: new Date() } });
      return Buffer.from('%PDF-1.7');
    });
    expect((await pdfRequest(therapist, professional, options.body.revision, 'ACTIVITIES')).status).toBe(403);
  });

  it('não entrega arquivo se a sessão foi revogada durante a montagem', async () => {
    await activity(today, 'Registro fictício');
    const patient = await login('pdf@faisca.test');
    const options = await patient.get(own);
    vi.spyOn(renderer, 'renderCycleReport').mockImplementationOnce(async () => {
      await prisma.user.update({ where: { id: patientId }, data: { sessionVersion: { increment: 1 } } });
      return Buffer.from('%PDF-1.7');
    });
    expect((await pdfRequest(patient, own, options.body.revision, 'ACTIVITIES')).status).toBe(401);
  });

  it('um erro ao montar fica no log só com o nome dele, sem levar o registro para lá nem para a resposta (regra 7)', async () => {
    await activity(today, 'Registro fictício');
    const patient = await login('pdf@faisca.test');
    const options = await patient.get(own);
    const logs = (['info', 'warn', 'error'] as const).map((level) => vi.spyOn(logger, level).mockImplementation(() => undefined).mock);
    vi.spyOn(renderer, 'renderCycleReport').mockRejectedValueOnce(new Error('falhou em: Registro fictício'));
    const { status, body } = await pdfRequest(patient, own, options.body.revision, 'ACTIVITIES');
    expect([status, body.error.code]).toEqual([500, 'REPORT_GENERATION_FAILED']);
    expect(JSON.stringify([body, logs.map(({ calls }) => calls)])).not.toContain('Registro fictício');
    expect(logs[2]!.calls).toEqual([[{ errName: 'Error', errCode: undefined }, 'Falha ao montar um PDF']]);
  });

  it('orienta ciclo vazio e recalcula o período se a consulta mudar', async () => {
    const patient = await login('pdf@faisca.test');
    const options = await patient.get(own);
    expect((await pdfRequest(patient, own, options.body.revision, 'ACTIVITIES')).body.error.code).toBe('REPORT_EMPTY');
    await prisma.appointment.deleteMany({ where: { userId: patientId, appointmentDate: dateOnlyToDate(to) } });
    expect((await pdfRequest(patient, own, options.body.revision, 'ACTIVITIES')).body.error.code).toBe('REPORT_CHANGED');
    const open = await patient.get(own);
    expect(open.body.period).toMatchObject({ from, to: today, sessionDate: null });
    await prisma.appointment.deleteMany({ where: { userId: patientId } });
    expect((await patient.get(own)).body.error.code).toBe('REPORT_NO_CYCLE');
  });

  it('separa sono de remédio e inclui somente acontecimentos datados no histórico de remédios', async () => {
    await prisma.dailyCheckIn.create({ data: { userId: patientId, checkInDate: dateOnlyToDate(today), mood: 0, moodWord: 'Frase fictícia', medication: 'TOMOU' } });
    const medication = await prisma.medication.create({ data: { userId: patientId, name: 'Remédio fictício' } });
    await prisma.medicationChange.createMany({ data: [
      { medicationId: medication.id, kind: 'COMECOU', changeDate: dateOnlyToDate(addDays(from, -1)), dose: 'Dose antiga fictícia' },
      { medicationId: medication.id, kind: 'MUDOU_DOSE', changeDate: dateOnlyToDate(today), dose: 'Dose de teste' },
    ] });
    const records = await prisma.$transaction((db) => collectReportRecords(db, patientId, ['SLEEP_MOOD', 'MEDICATIONS'], from, to));
    expect(records.map((record) => record.area)).toEqual(['SLEEP_MOOD', 'MEDICATIONS']);
    expect(records[0]!.fields).toContainEqual(['Humor', '0/10']);
    expect(JSON.stringify(records)).not.toContain('Dose antiga fictícia');
    expect(JSON.stringify(records)).not.toContain('Tomou o remédio');
    expect(records[1]!.fields).toContainEqual(['Dose', 'Dose de teste']);
  });
});
