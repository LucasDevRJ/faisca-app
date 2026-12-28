import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { env } from '../../config/env.js';
import type { ProfessionalKind } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, todayInAppZone } from '../../lib/dates.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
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

describe('agenda e convites do Consultório (DEC-175)', () => {
  const practice = '/practice/consultations';
  const inbox = '/appointments/invitations';
  const day = () => addDays(todayInAppZone(), 4);

  async function setup(withLink = true) {
    const owner = await signIn(PSYCHOLOGIST, 'PSICOLOGIA', 'email');
    await owner.agent.put('/practice/privacy').send(acceptedNotice).expect(204);
    const patient = await signIn(PATIENT);
    const link = withLink ? await createTestLink({ therapistId: owner.id, patientId: patient.id, sharedAreas: [] }) : null;
    const { body: { id: practicePatientId } } = await owner.agent.post('/practice/patients')
      .send({ name: 'Ficha Fictícia', contact: 'contato@faisca.test', observation: 'Observação privada' }).expect(201);
    if (link) await owner.agent.put(`/practice/patients/${practicePatientId}/link`).send({ linkId: link.id }).expect(204);
    return { owner, patient, link, practicePatientId, slot: { date: day(), time: '14:00', duration: 50 } };
  }

  async function viewInvites(patient: Awaited<ReturnType<typeof signIn>>) {
    const { body } = await patient.agent.get(inbox).expect('Cache-Control', 'no-store').expect(200);
    return body.invitations as { id: string; status: string; startsAt: string; professionalName: string }[];
  }

  async function viewConsultations(owner: Awaited<ReturnType<typeof signIn>>) {
    const { body } = await owner.agent.get(practice).query({ from: day(), to: addDays(day(), 25) }).expect(200);
    return body.consultations as { id: string; revision: number; status: string }[];
  }

  function response(patient: Awaited<ReturnType<typeof signIn>>, id: string, decision: 'ACCEPT' | 'DECLINE' = 'ACCEPT') {
    return patient.agent.put(`${inbox}/${id}`).send({ decision });
  }

  it('aceita só pelo paciente do vínculo e só então a consulta entra na agenda e no ciclo', async () => {
    const { owner, patient, practicePatientId, slot } = await setup();
    const other = await signIn('outro-paciente-agenda@faisca.test');
    await request(app).get(inbox).expect(401);
    await owner.agent.get(inbox).expect(403);
    await patient.agent.post(practice).send({ ...slot, practicePatientId }).expect(403);
    await owner.agent.post(practice).send({ ...slot, practicePatientId, patientId: other.id }).expect(400);
    await owner.agent.post(practice).send({ ...slot, practicePatientId }).expect(201);
    expect(await viewInvites(other)).toHaveLength(0);
    const [invite] = await viewInvites(patient);
    expect(invite).toEqual({
      id: expect.any(String), status: 'PENDING', startsAt: `${slot.date}T17:00:00.000Z`,
      professionalName: 'Pessoa Fictícia',
    });
    await response(other, invite!.id).expect(403);
    expect((await patient.agent.get('/appointments').expect(200)).body.sessions).toHaveLength(0);
    expect((await patient.agent.get('/appointments/cycle').expect(200)).body.cycle).toBeNull();
    await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: null } });
    await response(patient, invite!.id).expect(403);
    await prisma.user.update({ where: { id: patient.id }, data: { privacyVersion: '2026-12.9' } });
    await response(patient, invite!.id).expect(204);
    await response(patient, invite!.id).expect(204);
    const agenda = await patient.agent.get('/appointments').expect(200);
    expect(agenda.body.sessions).toEqual([expect.objectContaining({ date: slot.date, time: slot.time, status: 'AGENDADA' })]);
    expect((await patient.agent.get('/appointments/cycle').expect(200)).body.cycle).not.toBeNull();
    expect(await viewConsultations(owner)).toEqual([expect.objectContaining({ status: 'ACCEPTED' })]);
    expect(await viewInvites(patient)).toHaveLength(0);
  });

  it('gera recorrência sem convite para ficha sem vínculo e rejeita sobreposição em todo o lote', async () => {
    const { owner, patient, practicePatientId, slot } = await setup(false);
    const other = await signIn(PSYCHIATRIST, 'PSIQUIATRIA', 'totp');
    await other.agent.put('/practice/privacy').send(acceptedNotice).expect(204);
    await other.agent.post(practice).send({ ...slot, practicePatientId }).expect(403);
    await owner.agent.post(practice).send({
      ...slot, practicePatientId, recurrence: { frequency: 'SEMANAL', until: addDays(slot.date, 14) },
    }).expect(201, { count: 3 });
    expect(await viewConsultations(other)).toHaveLength(0);
    expect(await viewInvites(patient)).toHaveLength(0);
    await owner.agent.post(practice).send({
      ...slot, date: addDays(slot.date, -14), time: '14:15', practicePatientId,
      recurrence: { frequency: 'QUINZENAL', until: slot.date },
    }).expect(400);
    await owner.agent.post(practice).send({
      ...slot, date: addDays(slot.date, 7), time: '14:15', practicePatientId,
      recurrence: { frequency: 'QUINZENAL', until: addDays(slot.date, 21) },
    }).expect(409);
    const items = await viewConsultations(owner);
    expect(items).toHaveLength(3);
    expect(items.every(({ status }) => status === 'PRIVATE')).toBe(true);
    await other.agent.patch(`${practice}/${items[0]!.id}`).send({ ...slot, revision: 1 }).expect(403);
    await other.agent.put(`${practice}/${items[0]!.id}/cancel`).send({ revision: 1 }).expect(403);
  });

  it('na ficha arquivada não marca consulta nova; as já marcadas ainda mudam, sem mandar convite novo (DEC-201)', async () => {
    const { owner, patient, practicePatientId, slot } = await setup();
    await owner.agent.post(practice).send({
      ...slot, practicePatientId, recurrence: { frequency: 'SEMANAL', until: addDays(slot.date, 7) },
    }).expect(201, { count: 2 });
    for (const { id } of await viewInvites(patient)) await response(patient, id).expect(204);
    expect(await prisma.appointment.count({ where: { userId: patient.id } })).toBe(2);

    await owner.agent.put(`/practice/patients/${practicePatientId}/archive`).expect(204);
    const refused = await owner.agent.post(practice).send({ ...slot, date: addDays(slot.date, 1), practicePatientId }).expect(409);
    expect(refused.body.error.code).toBe('PRACTICE_PATIENT_ARCHIVED');
    // Para outra profissional, a ficha continua inexistente: o 409 contaria que ela existe.
    const other = await signIn(PSYCHIATRIST, 'PSIQUIATRIA', 'totp');
    await other.agent.put('/practice/privacy').send(acceptedNotice).expect(204);
    await other.agent.post(practice).send({ ...slot, practicePatientId }).expect(403);
    const [first, second] = await viewConsultations(owner);
    await owner.agent.patch(`${practice}/${first!.id}`).send({ ...slot, time: '16:00', revision: 1 }).expect(204);
    await owner.agent.put(`${practice}/${second!.id}/cancel`).send({ revision: 1 }).expect(204);
    expect(await viewConsultations(owner)).toEqual([expect.objectContaining({ id: first!.id, revision: 2, status: 'PRIVATE' })]);
    expect(await prisma.appointment.count({ where: { userId: patient.id } })).toBe(0);
    expect((await viewInvites(patient)).filter(({ status }) => status === 'PENDING')).toEqual([]);
  });

  it('preserva a agenda pessoal em conflito e registra uma recusa sem criar consulta', async () => {
    const { owner, patient, practicePatientId, slot } = await setup();
    await owner.agent.post(practice).send({ ...slot, practicePatientId }).expect(201);
    const [invite] = await viewInvites(patient);
    await patient.agent.post('/appointments').send({ appointmentDate: slot.date, appointmentTime: '09:00' }).expect(201);
    await response(patient, invite!.id).expect(409);
    expect(await viewInvites(patient)).toHaveLength(1);
    await response(patient, invite!.id, 'DECLINE').expect(204);
    expect(await viewConsultations(owner)).toEqual([expect.objectContaining({ status: 'DECLINED' })]);
    expect(await prisma.appointment.count({ where: { userId: patient.id } })).toBe(1);
  });

  it('remarca, exige novo aceite e desmarca somente a consulta originada do convite', async () => {
    const { owner, patient, practicePatientId, slot } = await setup();
    await owner.agent.post(practice).send({ ...slot, practicePatientId }).expect(201);
    const [item] = await viewConsultations(owner);
    const [original] = await viewInvites(patient);
    await response(patient, original!.id).expect(204);
    await owner.agent.patch(`${practice}/${item!.id}`).send({ ...slot, time: '15:00', revision: item!.revision }).expect(204);
    expect(await prisma.appointment.count({ where: { userId: patient.id } })).toBe(0);
    await response(patient, original!.id).expect(409);
    const [replacement] = await viewInvites(patient);
    expect(replacement!.id).not.toBe(original!.id);
    await response(patient, replacement!.id).expect(204);
    await owner.agent.put(`${practice}/${item!.id}/cancel`).send({ revision: 1 }).expect(409);
    await owner.agent.put(`${practice}/${item!.id}/cancel`).send({ revision: 2 }).expect(204);
    expect(await prisma.appointment.count({ where: { userId: patient.id } })).toBe(0);
    expect(await viewInvites(patient)).toEqual([expect.objectContaining({ status: 'WITHDRAWN' })]);
  });

  it('mantém a consulta alterada pelo paciente mesmo após desmarcar no Consultório', async () => {
    const { owner, patient, practicePatientId, slot } = await setup();
    await owner.agent.post(practice).send({ ...slot, practicePatientId }).expect(201);
    const [item] = await viewConsultations(owner);
    const [invite] = await viewInvites(patient);
    await response(patient, invite!.id).expect(204);
    const appointment = await prisma.appointment.findFirstOrThrow({ where: { userId: patient.id } });
    await patient.agent.patch(`/appointments/${appointment.id}`).send({ appointmentDate: slot.date, appointmentTime: '16:00' }).expect(200);
    await owner.agent.put(`${practice}/${item!.id}/cancel`).send({ revision: 1 }).expect(204);
    expect(await prisma.appointment.count({ where: { userId: patient.id } })).toBe(1);
  });

  it('expira pendentes após revogação e preserva horário que o paciente aceitou', async () => {
    const { owner, patient, link, practicePatientId, slot } = await setup();
    await owner.agent.post(practice).send({
      ...slot, practicePatientId, recurrence: { frequency: 'SEMANAL', until: addDays(slot.date, 7) },
    }).expect(201, { count: 2 });
    const [first, second] = await viewInvites(patient);
    await response(patient, first!.id).expect(204);
    await prisma.therapistLink.update({ where: { id: link!.id }, data: { revokedAt: new Date() } });
    expect(await viewInvites(patient)).toHaveLength(0);
    await response(patient, second!.id).expect(403);
    const [accepted, pending] = await viewConsultations(owner);
    expect(pending?.status).toBe('EXPIRED');
    await owner.agent.put(`${practice}/${accepted!.id}/cancel`).send({ revision: 1 }).expect(204);
    expect(await prisma.appointment.count({ where: { userId: patient.id } })).toBe(1);
  });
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
    expect((await agent.get('/auth/me').expect(200)).body.user.isPracticeInvited).toBe(true);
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

describe('fichas do Consultório (DEC-172)', () => {
  const input = { name: 'Paciente Fictícia', contact: 'ficha@faisca.test', observation: 'Prefere confirmar por mensagem.' };

  async function professional(email = PSYCHOLOGIST, kind: ProfessionalKind = 'PSICOLOGIA') {
    const account = await signIn(email, kind, 'email');
    await account.agent.put('/practice/privacy').send(acceptedNotice).expect(204);
    return account;
  }

  it('exige convite, 2FA e o aceite da versão das fichas', async () => {
    const { agent, id } = await signIn(PSYCHOLOGIST, 'PSICOLOGIA', 'email');
    await prisma.practicePrivacyAcceptance.create({
      data: { professionalId: id, version: '2026-12.7' },
    });
    await agent.get('/practice/links').expect(403);
    const denied = await agent.post('/practice/patients').send(input).expect(403);
    expect(denied.body.error.code).toBe('PRACTICE_PRIVACY_REQUIRED');
    await request(app).get('/practice/patients').expect(401);
    const patient = await signIn(PATIENT, undefined, 'email');
    await patient.agent.get('/practice/patients').expect(403);
    const outside = await signIn(OUTSIDE, 'PSICOLOGIA', 'email');
    expect((await outside.agent.get('/auth/me').expect(200)).body.user.isPracticeInvited).toBe(false);
    await outside.agent.post('/practice/patients').send(input).expect(403);
    expect(await prisma.practicePatient.count()).toBe(0);
  });

  it('cria sem conta, valida entrada, edita e arquiva sem expor fichas a outra profissional', async () => {
    const owner = await professional();
    const other = await professional(PSYCHIATRIST, 'PSIQUIATRIA');
    const patient = await signIn(PATIENT, undefined, 'email');
    await owner.agent.post('/practice/patients').send({ ...input, professionalId: other.id }).expect(400);
    await owner.agent.post('/practice/patients').send({ name: ' ' }).expect(400);
    await owner.agent.post('/practice/patients').send({ name: 'Pessoa\0Fictícia' }).expect(400);
    await owner.agent.post('/practice/patients').send({ name: 'a'.repeat(121) }).expect(400);
    await owner.agent.post('/practice/patients').send({ name: 'Fictícia', contact: 'a'.repeat(161) }).expect(400);
    await owner.agent.post('/practice/patients').send({ name: 'Fictícia', observation: 'a'.repeat(301) }).expect(400);
    const created = await owner.agent.post('/practice/patients').send({ ...input, contact: 'a'.repeat(160) }).expect(201);
    const path = `/practice/patients/${created.body.id}`;
    const list = await owner.agent.get('/practice/patients').expect('Cache-Control', 'no-store').expect(200);
    expect(list.body.patients).toEqual([{ id: created.body.id, name: input.name, archivedAt: null, linkStatus: 'UNLINKED' }]);
    expect(await prisma.user.count()).toBe(3);
    expect((await other.agent.get('/practice/patients').expect(200)).body.patients).toEqual([]);
    for (const { agent } of [other, patient]) {
      await agent.get(path).expect(403);
      await agent.patch(path).send({ name: 'Outro nome' }).expect(403);
      await agent.put(`${path}/archive`).expect(403);
      await agent.delete(`${path}/archive`).expect(403);
      await agent.put(`${path}/link`).send({ linkId: null }).expect(403);
    }
    await owner.agent.patch(path).send({}).expect(400);
    await owner.agent.patch(path).send({ observation: 'Observação\0fictícia' }).expect(400);
    await owner.agent.patch(path).send({ name: 'Apelido', contact: null }).expect(204);
    expect((await owner.agent.get(path).expect(200)).body).toMatchObject({
      name: 'Apelido', contact: null, observation: input.observation, linkStatus: 'UNLINKED', linkedPatientId: null,
    });
    await owner.agent.put(`${path}/archive`).expect(204);
    const archived = await prisma.practicePatient.findUniqueOrThrow({ where: { id: created.body.id } });
    await owner.agent.put(`${path}/archive`).expect(204);
    expect((await prisma.practicePatient.findUniqueOrThrow({ where: { id: created.body.id } })).archivedAt)
      .toEqual(archived.archivedAt);
    expect((await owner.agent.get('/practice/patients').expect(200)).body.patients).toEqual([]);
    await prisma.user.delete({ where: { id: owner.id } });
    expect(await prisma.practicePatient.count()).toBe(0);
  });

  it('a ficha arquivada aparece no filtro, só se lê e volta como estava ao ser reativada (DEC-201)', async () => {
    const owner = await professional();
    const other = await professional(PSYCHIATRIST, 'PSIQUIATRIA');
    const patient = await signIn(PATIENT);
    const link = await createTestLink({ patientId: patient.id, therapistId: owner.id });
    const { body: { id } } = await owner.agent.post('/practice/patients').send(input).expect(201);
    const path = `/practice/patients/${id}`;
    await owner.agent.put(`${path}/link`).send({ linkId: link.id }).expect(204);
    const before = (await owner.agent.get(path).expect(200)).body;
    expect(before).toMatchObject({ archivedAt: null, sessionNotes: false, sessionNotesReadOnly: false });
    await owner.agent.put(`${path}/archive`).expect(204);

    const names = async (archived: boolean, { agent } = owner) =>
      (await agent.get('/practice/patients').query(archived ? { archived } : {}).expect(200)).body.patients as object[];
    const archivedAt = expect.any(String);
    expect(await names(false)).toEqual([]);
    expect(await names(true)).toEqual([{ id, name: input.name, archivedAt, linkStatus: 'ACTIVE' }]);
    expect(await names(true, other)).toEqual([]);
    for (const query of [{ archived: 'false' }, { archived: true, name: input.name }]) {
      await owner.agent.get('/practice/patients').query(query).expect(400);
    }
    expect((await owner.agent.get(path).expect(200)).body).toEqual({ ...before, archivedAt });
    for (const call of [owner.agent.patch(path).send({ name: 'Nova' }), owner.agent.put(`${path}/link`).send({ linkId: null })]) {
      expect((await call.expect(409)).body.error.code).toBe('PRACTICE_PATIENT_ARCHIVED');
    }

    await other.agent.delete(`${path}/archive`).expect(403);
    expect(await names(true)).toHaveLength(1);
    // Repetir não muda nada.
    for (let attempt = 0; attempt < 2; attempt += 1) await owner.agent.delete(`${path}/archive`).expect(204);
    expect([await names(false), await names(true)]).toEqual([[{ id, name: input.name, archivedAt: null, linkStatus: 'ACTIVE' }], []]);
    expect((await owner.agent.get(path).expect(200)).body).toEqual(before);
    await owner.agent.patch(path).send({ name: 'Nova' }).expect(204);
  });

  it('associa o vínculo exato da profissional sem alterar permissões e mantém a ficha após revogação', async () => {
    const owner = await professional();
    const other = await professional(PSYCHIATRIST, 'PSIQUIATRIA');
    const patient = await signIn(PATIENT);
    const link = await createTestLink({ patientId: patient.id, therapistId: owner.id, sharedAreas: [] });
    const foreign = await createTestLink({ patientId: patient.id, therapistId: other.id, kind: 'PSIQUIATRIA' });
    const created = await owner.agent.post('/practice/patients').send(input).expect(201);
    const path = `/practice/patients/${created.body.id}`;
    expect((await owner.agent.get('/practice/links').expect(200)).body.links)
      .toEqual([{ id: link.id, name: 'Pessoa Fictícia' }]);
    await owner.agent.put(`${path}/link`).send({ linkId: foreign.id }).expect(403);
    await owner.agent.put(`${path}/link`).send({ linkId: link.id }).expect(204);
    expect((await owner.agent.get(path).expect(200)).body)
      .toMatchObject({ linkStatus: 'ACTIVE', linkedPatientId: patient.id });
    await owner.agent.get(`/therapist/patients/${patient.id}/activities`).expect(403);
    await owner.agent.put(`${path}/link`).send({ linkId: null }).expect(204);
    expect(await prisma.therapistLink.findUnique({ where: { id: link.id } })).toEqual(link);
    await owner.agent.put(`${path}/link`).send({ linkId: link.id }).expect(204);
    await prisma.therapistLink.update({ where: { id: link.id }, data: { revokedAt: new Date() } });
    await owner.agent.get(`/therapist/patients/${patient.id}`).expect(403);
    const after = await owner.agent.get(path).expect(200);
    expect(after.body).toMatchObject({ ...input, linkStatus: 'ENDED', linkedPatientId: null });
    expect((await owner.agent.get('/practice/links').expect(200)).body.links).toEqual([]);
    await owner.agent.put(`${path}/link`).send({ linkId: link.id }).expect(403);
    await prisma.user.delete({ where: { id: patient.id } });
    expect((await owner.agent.get(path).expect(200)).body)
      .toMatchObject({ ...input, linkStatus: 'UNLINKED', linkedPatientId: null });
  });
});
