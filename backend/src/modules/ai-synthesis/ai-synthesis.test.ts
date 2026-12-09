import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { dateOnlyToDate } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';

// Síntese do período com IA (DEC-152): o consentimento do paciente e a leitura da psicóloga, com as
// verificações da regra 1. Dados fictícios (regra 5).
const PASSWORD = 'senha-ficticia-123';
const VERSION = '2026-12.1';
const OLD_VERSION = '2026-11.16';
const PATIENT = 'paciente@faisca.test';
const OTHER_PATIENT = 'outra-paciente@faisca.test';
const PSYCHOLOGIST = 'psicologa@faisca.test';
const PSYCHIATRIST = 'psiquiatra@faisca.test';
const OUTSIDER = 'outra-psicologa@faisca.test';

let app: ReturnType<typeof createApp>;
let patientId: string;
let otherPatientId: string;
let psychologistLinkId: string;
let psychiatristLinkId: string;
let otherLinkId: string;

const CONTENT = {
  sections: [{ key: 'MAIS_APARECE', items: [{ kind: 'TEMA', text: 'Um tema fictício.', sources: [] }] }],
  sensitive: [],
};

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer(), aiSynthesisEnabled: true });
  patientId = (await createConfirmedUser({ email: PATIENT, privacyVersion: VERSION })).id;
  otherPatientId = (await createConfirmedUser({ email: OTHER_PATIENT, privacyVersion: VERSION })).id;
  const professional = (email: string, professionalKind: 'PSICOLOGIA' | 'PSIQUIATRIA') =>
    createConfirmedUser({ email, patient: false, therapist: true, privacyVersion: VERSION, professionalKind });
  const psychologistId = (await professional(PSYCHOLOGIST, 'PSICOLOGIA')).id;
  const psychiatristId = (await professional(PSYCHIATRIST, 'PSIQUIATRIA')).id;
  const outsiderId = (await professional(OUTSIDER, 'PSICOLOGIA')).id;
  psychologistLinkId = (await createTestLink({ patientId, therapistId: psychologistId })).id;
  psychiatristLinkId = (await createTestLink({ patientId, therapistId: psychiatristId, kind: 'PSIQUIATRIA' })).id;
  otherLinkId = (await createTestLink({ patientId: otherPatientId, therapistId: outsiderId })).id;
});

async function loginAgent(email: string, appToUse = app) {
  const agent = request.agent(appToUse);
  const res = await agent.post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

const consentPath = (linkId: string) => `/link/${linkId}/ai-synthesis`;
const readPath = (id = patientId) => `/therapist/patients/${id}/ai-synthesis`;

async function consent(linkId = psychologistLinkId) {
  await prisma.therapistLink.update({ where: { id: linkId }, data: { aiSynthesisConsentAt: new Date() } });
}

function seedSynthesis(linkId: string, periodTo: string, status: 'PRONTA' | 'GERANDO' | 'BASE_INSUFICIENTE' = 'PRONTA') {
  return prisma.aiSynthesis.create({
    data: {
      linkId,
      periodFrom: dateOnlyToDate('2026-10-01'),
      periodTo: dateOnlyToDate(periodTo),
      status,
      base: { from: '2026-10-01', to: periodTo, records: 30, weeks: 6, areas: ['THOUGHT_RECORDS', 'SLEEP_MOOD'] },
      ...(status === 'PRONTA' && { content: CONTENT, generatedAt: new Date() }),
    },
  });
}

const countSyntheses = (linkId = psychologistLinkId) => prisma.aiSynthesis.count({ where: { linkId } });
const consentOf = async (linkId = psychologistLinkId) =>
  (await prisma.therapistLink.findUniqueOrThrow({ where: { id: linkId } })).aiSynthesisConsentAt;

describe('autorização (regra 1): consentimento do paciente', () => {
  it('sem sessão: 401', async () => {
    const res = await request(app).put(consentPath(psychologistLinkId)).send({ consent: true });
    expect(res.status).toBe(401);
  });

  it('conta só de terapeuta: 403, nada gravado', async () => {
    const agent = await loginAgent(PSYCHOLOGIST);
    const res = await agent.put(consentPath(psychologistLinkId)).send({ consent: true });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PATIENT_PROFILE_REQUIRED');
    expect(await consentOf()).toBeNull();
  });

  it('vínculo de outra pessoa: 404 e o banco continua igual', async () => {
    const agent = await loginAgent(PATIENT);
    const res = await agent.put(consentPath(otherLinkId)).send({ consent: true });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('LINK_NOT_FOUND');
    expect(await consentOf(otherLinkId)).toBeNull();
  });

  it('campo a mais no corpo: 400', async () => {
    const agent = await loginAgent(PATIENT);
    const res = await agent.put(consentPath(psychologistLinkId)).send({ consent: true, patientId: otherPatientId });
    expect(res.status).toBe(400);
    expect(await consentOf()).toBeNull();
  });

  it('liga com a psicóloga e o vínculo passa a mostrar o consentimento', async () => {
    const agent = await loginAgent(PATIENT);
    const res = await agent.put(consentPath(psychologistLinkId)).send({ consent: true });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ aiSynthesis: 'ON', aiSynthesisPatientVisible: false });
    expect(await consentOf()).not.toBeNull();

    const status = await agent.get('/link');
    const links = status.body.links as { id: string; aiSynthesis?: string }[];
    expect(links.find((l) => l.id === psychologistLinkId)!.aiSynthesis).toBe('ON');
    // Com a psiquiatra, o campo nem vem.
    expect(links.find((l) => l.id === psychiatristLinkId)).not.toHaveProperty('aiSynthesis');
  });

  it('com a psiquiatra: 409, nada gravado', async () => {
    const agent = await loginAgent(PATIENT);
    const res = await agent.put(consentPath(psychiatristLinkId)).send({ consent: true });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('AI_SYNTHESIS_PSYCHOLOGY_ONLY');
    expect(await consentOf(psychiatristLinkId)).toBeNull();
  });

  it('sem o aceite da versão que cita a síntese: ligar é 403, desligar vale', async () => {
    await prisma.user.update({ where: { id: patientId }, data: { privacyVersion: OLD_VERSION } });
    await consent();
    const agent = await loginAgent(PATIENT);
    const on = await agent.put(consentPath(psychologistLinkId)).send({ consent: true });
    expect(on.status).toBe(403);
    expect(on.body.error.code).toBe('PRIVACY_CONSENT_REQUIRED');
    const off = await agent.put(consentPath(psychologistLinkId)).send({ consent: false });
    expect(off.status).toBe(200);
    expect(await consentOf()).toBeNull();
  });

  it('desligar zera o consentimento e apaga as sínteses do vínculo na hora', async () => {
    await consent();
    await seedSynthesis(psychologistLinkId, '2026-11-30');
    await seedSynthesis(psychologistLinkId, '2026-11-23');
    const agent = await loginAgent(PATIENT);
    const res = await agent.put(consentPath(psychologistLinkId)).send({ consent: false });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ aiSynthesis: 'OFF', aiSynthesisPatientVisible: false });
    expect(await consentOf()).toBeNull();
    expect(await countSyntheses()).toBe(0);
  });

  it('funcionalidade desligada: ligar é 409, desligar vale e o vínculo não mostra o campo', async () => {
    const off = createApp({ mailer: new FakeMailer(), aiSynthesisEnabled: false });
    await consent();
    const agent = await loginAgent(PATIENT, off);
    const on = await agent.put(consentPath(psychologistLinkId)).send({ consent: true });
    expect(on.status).toBe(409);
    expect(on.body.error.code).toBe('AI_SYNTHESIS_UNAVAILABLE');
    const status = await agent.get('/link');
    expect(status.body.links[0]).not.toHaveProperty('aiSynthesis');
    expect((await agent.put(consentPath(psychologistLinkId)).send({ consent: false })).status).toBe(200);
    expect(await consentOf()).toBeNull();
  });
});

describe('autorização (regra 1): leitura da psicóloga', () => {
  beforeEach(async () => {
    await consent();
  });

  it('vínculo ativo, consentimento e os dois aceites: 200, as prontas, sem as que estão gerando', async () => {
    await seedSynthesis(psychologistLinkId, '2026-11-23');
    await seedSynthesis(psychologistLinkId, '2026-11-30', 'BASE_INSUFICIENTE');
    await seedSynthesis(psychologistLinkId, '2026-12-07', 'GERANDO');
    const agent = await loginAgent(PSYCHOLOGIST);
    const res = await agent.get(readPath());
    expect(res.status).toBe(200);
    expect(res.body.syntheses.map((s: { periodTo: string; status: string }) => [s.periodTo, s.status])).toEqual([
      ['2026-11-30', 'BASE_INSUFICIENTE'],
      ['2026-11-23', 'PRONTA'],
    ]);
    expect(res.body.syntheses[1].content).toEqual(CONTENT);
    expect(res.body.syntheses[0].content).toBeNull();
    expect(JSON.stringify(res.body)).not.toContain(psychologistLinkId);
  });

  it('esconde a síntese que usou uma área que não está mais liberada', async () => {
    await seedSynthesis(psychologistLinkId, '2026-11-23');
    const link = await prisma.therapistLink.findUniqueOrThrow({ where: { id: psychologistLinkId } });
    // Direto no banco, sem o apagamento do links.service: a leitura também protege.
    await prisma.therapistLink.update({
      where: { id: psychologistLinkId },
      data: { sharedAreas: link.sharedAreas.filter((area) => area !== 'THOUGHT_RECORDS') },
    });
    const agent = await loginAgent(PSYCHOLOGIST);
    const res = await agent.get(readPath());
    expect(res.status).toBe(200);
    expect(res.body.syntheses).toEqual([]);
  });

  it('esconde o item que cita um registro que o paciente apagou, e só ele', async () => {
    const thought = (situation: string) =>
      prisma.thoughtRecord.create({
        data: {
          userId: patientId,
          situationDate: dateOnlyToDate('2026-11-10'),
          situation,
          automaticThought: 'Pensamento fictício',
          beliefLevel: 6,
          behavior: 'Comportamento fictício',
          consequence: 'Consequência fictícia',
        },
      });
    const kept = await thought('Situação fictícia que fica');
    const deleted = await thought('Situação fictícia apagada');
    const checkIn = await prisma.dailyCheckIn.create({
      data: { userId: patientId, checkInDate: dateOnlyToDate('2026-11-10'), mood: 5 },
    });
    // O registro de outra pessoa não conta como existente para este paciente.
    const foreign = await prisma.thoughtRecord.create({
      data: {
        userId: otherPatientId,
        situationDate: dateOnlyToDate('2026-11-10'),
        situation: 'Situação fictícia de outra pessoa',
        automaticThought: 'Pensamento fictício',
        beliefLevel: 6,
        behavior: 'Comportamento fictício',
        consequence: 'Consequência fictícia',
      },
    });
    const ref = (area: string, id: string) => ({ area, id, date: '2026-11-10' });
    const content = {
      sections: [
        {
          key: 'MAIS_APARECE',
          items: [
            { kind: 'TEMA', text: 'Item que fica.', sources: [ref('THOUGHT_RECORDS', kept.id), ref('SLEEP_MOOD', checkIn.id)] },
            { kind: 'TEMA', text: 'Item que sai.', sources: [ref('THOUGHT_RECORDS', kept.id), ref('THOUGHT_RECORDS', deleted.id)] },
            { kind: 'TEMA', text: 'Item de outra pessoa.', sources: [ref('THOUGHT_RECORDS', foreign.id)] },
          ],
        },
        { key: 'NAO_DA_PARA_CONCLUIR', items: [{ kind: 'LIMITE', text: 'Limite fictício.', sources: [] }] },
      ],
      sensitive: [ref('THOUGHT_RECORDS', kept.id), ref('THOUGHT_RECORDS', deleted.id)],
    };
    const synthesis = await seedSynthesis(psychologistLinkId, '2026-11-23');
    await prisma.aiSynthesis.update({ where: { id: synthesis.id }, data: { content } });
    await prisma.thoughtRecord.delete({ where: { id: deleted.id } });

    const agent = await loginAgent(PSYCHOLOGIST);
    const res = await agent.get(readPath());
    expect(res.status).toBe(200);
    const shown = res.body.syntheses[0].content;
    expect(shown.sections[0].items.map((item: { text: string }) => item.text)).toEqual(['Item que fica.']);
    expect(shown.sections[1].items).toHaveLength(1);
    expect(shown.sensitive).toEqual([ref('THOUGHT_RECORDS', kept.id)]);
    expect(JSON.stringify(res.body)).not.toContain(deleted.id);
    // O guardado não muda: a próxima síntese do job já nasce sem o registro apagado.
    const stored = await prisma.aiSynthesis.findUniqueOrThrow({ where: { id: synthesis.id } });
    expect(JSON.stringify(stored.content)).toContain(deleted.id);
  });

  it('tira da série de Sono e humor o dia que o paciente apagou; as médias ficam', async () => {
    const day = (date: string, mood: number) =>
      prisma.dailyCheckIn.create({ data: { userId: patientId, checkInDate: dateOnlyToDate(date), mood } });
    const deleted = await day('2026-11-10', 2);
    await day('2026-11-11', 5);
    const synthesis = await seedSynthesis(psychologistLinkId, '2026-11-23');
    const metrics = {
      thoughtRecords: null,
      sleepMood: {
        current: { avgMood: 3.5, series: [{ date: '2026-11-10', mood: 2 }, { date: '2026-11-11', mood: 5 }] },
        previous: { avgMood: null, series: [] },
      },
    };
    await prisma.aiSynthesis.update({ where: { id: synthesis.id }, data: { metrics } });
    await prisma.dailyCheckIn.delete({ where: { id: deleted.id } });

    const agent = await loginAgent(PSYCHOLOGIST);
    const res = await agent.get(readPath());
    expect(res.status).toBe(200);
    expect(res.body.syntheses[0].metrics).toEqual({
      thoughtRecords: null,
      sleepMood: {
        current: { avgMood: 3.5, series: [{ date: '2026-11-11', mood: 5 }] },
        previous: { avgMood: null, series: [] },
      },
    });
  });

  it('sem achados depois de tirar os apagados: volta como base insuficiente, sem conteúdo', async () => {
    const thought = await prisma.thoughtRecord.create({
      data: {
        userId: patientId,
        situationDate: dateOnlyToDate('2026-11-10'),
        situation: 'Situação fictícia apagada',
        automaticThought: 'Pensamento fictício',
        beliefLevel: 6,
        behavior: 'Comportamento fictício',
        consequence: 'Consequência fictícia',
      },
    });
    const content = {
      sections: [
        {
          key: 'MAIS_APARECE',
          items: [
            { kind: 'TEMA', text: 'Item do registro apagado.', sources: [{ area: 'THOUGHT_RECORDS', id: thought.id, date: '2026-11-10' }] },
            // Fontes fora do formato contam como inexistentes, sem quebrar a leitura.
            { kind: 'TEMA', text: 'Item com fonte inválida.', sources: [{ area: 'THOUGHT_RECORDS', id: 'nao-e-uuid', date: '2026-11-10' }] },
            { kind: 'TEMA', text: 'Item com área inválida.', sources: [{ area: 'OUTRA_AREA', id: thought.id, date: '2026-11-10' }] },
          ],
        },
        { key: 'NAO_DA_PARA_CONCLUIR', items: [{ kind: 'LIMITE', text: 'Limite fictício.', sources: [] }] },
      ],
      sensitive: [],
    };
    const synthesis = await seedSynthesis(psychologistLinkId, '2026-11-23');
    await prisma.aiSynthesis.update({ where: { id: synthesis.id }, data: { content } });
    await prisma.thoughtRecord.delete({ where: { id: thought.id } });

    const agent = await loginAgent(PSYCHOLOGIST);
    const res = await agent.get(readPath());
    expect(res.status).toBe(200);
    expect(res.body.syntheses[0]).toMatchObject({ status: 'BASE_INSUFICIENTE', content: null });
    expect(JSON.stringify(res.body)).not.toContain(thought.id);
  });

  it('sem vínculo, vínculo revogado ou paciente de outra pessoa: 403', async () => {
    const outsider = await loginAgent(OUTSIDER);
    expect((await outsider.get(readPath())).status).toBe(403);
    const psychologist = await loginAgent(PSYCHOLOGIST);
    expect((await psychologist.get(readPath(otherPatientId))).status).toBe(403);
    await prisma.therapistLink.update({ where: { id: psychologistLinkId }, data: { revokedAt: new Date() } });
    expect((await psychologist.get(readPath())).status).toBe(403);
  });

  it('psiquiatra com vínculo ativo e consentimento: 403', async () => {
    await consent(psychiatristLinkId);
    const agent = await loginAgent(PSYCHIATRIST);
    const res = await agent.get(readPath());
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('sem o consentimento do paciente: 403', async () => {
    await prisma.therapistLink.update({ where: { id: psychologistLinkId }, data: { aiSynthesisConsentAt: null } });
    const agent = await loginAgent(PSYCHOLOGIST);
    expect((await agent.get(readPath())).status).toBe(403);
  });

  it('paciente sem o aceite da versão que cita a síntese: 403', async () => {
    await prisma.user.update({ where: { id: patientId }, data: { privacyVersion: OLD_VERSION } });
    const agent = await loginAgent(PSYCHOLOGIST);
    expect((await agent.get(readPath())).status).toBe(403);
  });

  it('psicóloga sem o aceite dela: 403 pedindo o aceite', async () => {
    const psychologist = await prisma.user.findUniqueOrThrow({ where: { email: PSYCHOLOGIST } });
    await prisma.user.update({ where: { id: psychologist.id }, data: { privacyVersion: OLD_VERSION } });
    const agent = await loginAgent(PSYCHOLOGIST);
    const res = await agent.get(readPath());
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PRIVACY_CONSENT_REQUIRED');
  });

  it('funcionalidade desligada: 403', async () => {
    const off = createApp({ mailer: new FakeMailer(), aiSynthesisEnabled: false });
    const agent = await loginAgent(PSYCHOLOGIST, off);
    expect((await agent.get(readPath())).status).toBe(403);
  });

  it('POST, PUT ou DELETE no caminho: 403, mesmo com vínculo ativo', async () => {
    await seedSynthesis(psychologistLinkId, '2026-11-23');
    const agent = await loginAgent(PSYCHOLOGIST);
    expect((await agent.post(readPath()).send({})).status).toBe(403);
    expect((await agent.put(readPath()).send({})).status).toBe(403);
    expect((await agent.delete(readPath())).status).toBe(403);
    expect(await countSyntheses()).toBe(1);
  });

  it('sem sessão: GET é 401 e escrita é 403', async () => {
    expect((await request(app).get(readPath())).status).toBe(401);
    expect((await request(app).post(readPath()).send({})).status).toBe(403);
  });

  it('patientId que não é UUID e conta sem perfil de terapeuta: 403', async () => {
    const psychologist = await loginAgent(PSYCHOLOGIST);
    expect((await psychologist.get('/therapist/patients/nao-e-uuid/ai-synthesis')).status).toBe(403);
    const patient = await loginAgent(PATIENT);
    expect((await patient.get(readPath())).status).toBe(403);
  });
});

describe('o que apaga as sínteses', () => {
  beforeEach(async () => {
    await consent();
    await seedSynthesis(psychologistLinkId, '2026-11-30');
  });

  it('desfazer o vínculo apaga as sínteses e zera o consentimento', async () => {
    const agent = await loginAgent(PATIENT);
    const res = await agent.post('/link/revoke').send({ linkId: psychologistLinkId });
    expect(res.status).toBeLessThan(300);
    expect(await countSyntheses()).toBe(0);
    expect(await consentOf()).toBeNull();
  });

  it('tirar uma área que vai para a síntese apaga; tirar outra não', async () => {
    const agent = await loginAgent(PATIENT);
    const link = await prisma.therapistLink.findUniqueOrThrow({ where: { id: psychologistLinkId } });
    const withoutAppointments = link.sharedAreas.filter((area) => area !== 'APPOINTMENTS');
    expect((await agent.put(`/link/${psychologistLinkId}/areas`).send({ areas: withoutAppointments })).status).toBe(200);
    expect(await countSyntheses()).toBe(1);
    const withoutThoughts = withoutAppointments.filter((area) => area !== 'THOUGHT_RECORDS');
    expect((await agent.put(`/link/${psychologistLinkId}/areas`).send({ areas: withoutThoughts })).status).toBe(200);
    expect(await countSyntheses()).toBe(0);
    // O consentimento continua: a próxima síntese usa só as áreas liberadas.
    expect(await consentOf()).not.toBeNull();
  });

  it('excluir a conta do paciente apaga as sínteses junto com o vínculo', async () => {
    await prisma.user.delete({ where: { id: patientId } });
    expect(await prisma.aiSynthesis.count()).toBe(0);
  });
});

// DEC-157: a lista de pacientes diz à psicóloga se a síntese está liberada, para a tela só pedir a
// síntese quando a leitura responde 200 (sem 403 que contam no alerta da DEC-141).
describe('autorização (regra 1): a síntese na lista de pacientes', () => {
  async function listed(email = PSYCHOLOGIST, appToUse = app) {
    const res = await (await loginAgent(email, appToUse)).get('/links/patients');
    expect(res.status).toBe(200);
    return res.body.patients.find((patient: { id: string }) => patient.id === patientId);
  }

  async function setVersion(email: string, privacyVersion: string) {
    await prisma.user.update({ where: { email }, data: { privacyVersion } });
  }

  // 'ON' na lista se e só se a leitura da síntese responde 200 para ela.
  async function expectListMatchesRead(expected: 'ON' | 'OFF') {
    expect((await listed()).aiSynthesis).toBe(expected);
    const read = await (await loginAgent(PSYCHOLOGIST)).get(readPath());
    expect(read.status).toBe(expected === 'ON' ? 200 : 403);
  }

  it('com o consentimento e o aceite das duas pessoas: ON, e a leitura responde 200', async () => {
    await consent();
    await expectListMatchesRead('ON');
  });

  it('a resposta não leva a versão do aviso do paciente', async () => {
    await consent();
    const patient = await listed();
    expect(patient).not.toHaveProperty('privacyVersion');
    expect(Object.keys(patient).sort()).toEqual(
      ['aiSynthesis', 'avatarVersion', 'email', 'id', 'linkedAt', 'name', 'readReceipts', 'unreadCount'].sort(),
    );
  });

  it('sem o consentimento: OFF, e a leitura responde 403', async () => {
    await expectListMatchesRead('OFF');
  });

  it('paciente sem o aceite da versão que cita a síntese: OFF', async () => {
    await consent();
    await prisma.user.update({ where: { email: PATIENT }, data: { privacyVersion: OLD_VERSION } });
    await expectListMatchesRead('OFF');
  });

  it('psicóloga sem o aceite dela: OFF', async () => {
    await consent();
    await setVersion(PSYCHOLOGIST, OLD_VERSION);
    await expectListMatchesRead('OFF');
  });

  it('o paciente desliga: volta a OFF na hora', async () => {
    await consent();
    expect((await listed()).aiSynthesis).toBe('ON');
    const patient = await loginAgent(PATIENT);
    expect((await patient.put(consentPath(psychologistLinkId)).send({ consent: false })).status).toBe(200);
    await expectListMatchesRead('OFF');
  });

  it('psiquiatra: o campo não vem, mesmo com o consentimento no vínculo da psicóloga', async () => {
    await consent();
    await consent(psychiatristLinkId);
    expect(await listed(PSYCHIATRIST)).not.toHaveProperty('aiSynthesis');
  });

  it('funcionalidade desligada: o campo não vem', async () => {
    await consent();
    const off = createApp({ mailer: new FakeMailer(), aiSynthesisEnabled: false });
    expect(await listed(PSYCHOLOGIST, off)).not.toHaveProperty('aiSynthesis');
  });

  it('o valor é de cada vínculo: um paciente ON e outro OFF na mesma lista', async () => {
    await consent();
    const psychologist = await prisma.user.findUniqueOrThrow({ where: { email: PSYCHOLOGIST } });
    const thirdId = (await createConfirmedUser({ email: 'terceira-paciente@faisca.test', privacyVersion: VERSION })).id;
    await createTestLink({ patientId: thirdId, therapistId: psychologist.id });
    const res = await (await loginAgent(PSYCHOLOGIST)).get('/links/patients');
    const byId = new Map(res.body.patients.map((p: { id: string; aiSynthesis: string }) => [p.id, p.aiSynthesis]));
    expect(byId.get(patientId)).toBe('ON');
    expect(byId.get(thirdId)).toBe('OFF');
  });

  it('outra psicóloga não vê o paciente nem o estado da síntese dele', async () => {
    await consent();
    expect(await listed(OUTSIDER)).toBeUndefined();
  });

  it('conta só de paciente: 403 ao listar', async () => {
    expect((await (await loginAgent(PATIENT)).get('/links/patients')).status).toBe(403);
  });
});

describe('síntese curta opcional para o paciente (Fase 2, DEC-169)', () => {
  const FULL_CONTENT = {
    sections: [
      { key: 'MAIS_APARECE', items: [{ kind: 'TEMA', text: 'Tema fictício recorrente.', sources: [] }] },
      { key: 'MUDOU', items: [{ kind: 'TENDENCIA', text: 'Tendência fictícia de melhora.', sources: [] }] },
      { key: 'AJUDA', items: [{ kind: 'EXPLICACAO_ALTERNATIVA', text: 'Explicação alternativa ajudou.', sources: [] }] },
      { key: 'HIPOTESES', items: [{ kind: 'HIPOTESE', text: 'Talvez uma hipótese clínica.', sources: [] }] },
      { key: 'PERGUNTAS', items: [{ kind: 'PERGUNTA', text: 'Pergunta para a sessão?', sources: [] }] },
      { key: 'NAO_DA_PARA_CONCLUIR', items: [{ kind: 'LIMITE', text: 'Limite fictício.', sources: [] }] },
    ],
    sensitive: [{ area: 'THOUGHT_RECORDS', id: '00000000-0000-4000-8000-000000000001', date: '2026-11-10' }],
  };

  async function seedFull(linkId = psychologistLinkId, status: 'PRONTA' | 'BASE_INSUFICIENTE' | 'FALHOU' | 'GERANDO' = 'PRONTA', content: object = FULL_CONTENT) {
    return prisma.aiSynthesis.create({
      data: {
        linkId,
        periodFrom: dateOnlyToDate('2026-10-01'),
        periodTo: dateOnlyToDate('2026-11-26'),
        status,
        generatedAt: new Date('2026-11-26T06:00:00Z'),
        base: { from: '2026-10-01', to: '2026-11-26', records: 24, weeks: 5, areas: ['ACTIVITIES'] },
        metrics: { sleepMood: { current: { avgMood: 7 } } },
        ...(status === 'PRONTA' ? { content } : {}),
      },
    });
  }

  it('exige sessão (401) e perfil de paciente (403 para conta só de terapeuta)', async () => {
    expect((await request(app).get('/ai-synthesis')).status).toBe(401);
    const psy = await loginAgent(PSYCHOLOGIST);
    expect((await psy.get('/ai-synthesis')).status).toBe(403);
  });

  it('por padrão não mostra ao paciente; ao ligar patientVisible, devolve só MAIS_APARECE, MUDOU e AJUDA', async () => {
    await consent();
    await seedFull();
    const patient = await loginAgent(PATIENT);

    // Padrão: desligado para o paciente.
    expect((await patient.get('/ai-synthesis')).body).toEqual({ syntheses: [] });

    // Liga patientVisible no vínculo.
    const on = await patient.put(consentPath(psychologistLinkId)).send({ consent: true, patientVisible: true });
    expect(on.status).toBe(200);
    expect(on.body).toEqual({ aiSynthesis: 'ON', aiSynthesisPatientVisible: true });

    const linksRes = await patient.get('/link');
    expect(linksRes.body.links[0]).toMatchObject({ aiSynthesis: 'ON', aiSynthesisPatientVisible: true });

    const res = await patient.get('/ai-synthesis');
    expect(res.status).toBe(200);
    expect(res.body.syntheses).toHaveLength(1);
    const [item] = res.body.syntheses;
    expect(item.content.sections.map((s: { key: string }) => s.key)).toEqual(['MAIS_APARECE', 'MUDOU', 'AJUDA']);
    expect(item.content).not.toHaveProperty('sensitive');
    expect(item).not.toHaveProperty('metrics');
  });

  it('isolamento (regra 1): outro paciente não vê as sínteses deste paciente', async () => {
    await consent();
    await prisma.therapistLink.update({ where: { id: psychologistLinkId }, data: { aiSynthesisPatientVisible: true } });
    await seedFull();

    const other = await loginAgent(OTHER_PATIENT);
    const res = await other.get('/ai-synthesis');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ syntheses: [] });
  });

  it('esconde BASE_INSUFICIENTE, FALHOU, GERANDO e síntese sem itens nas 3 seções do paciente', async () => {
    await consent();
    await prisma.therapistLink.update({ where: { id: psychologistLinkId }, data: { aiSynthesisPatientVisible: true } });
    await seedFull(psychologistLinkId, 'BASE_INSUFICIENTE');
    await prisma.aiSynthesis.create({
      data: {
        linkId: psychologistLinkId,
        periodFrom: dateOnlyToDate('2026-09-01'),
        periodTo: dateOnlyToDate('2026-10-26'),
        status: 'FALHOU',
      },
    });
    await prisma.aiSynthesis.create({
      data: {
        linkId: psychologistLinkId,
        periodFrom: dateOnlyToDate('2026-08-01'),
        periodTo: dateOnlyToDate('2026-09-26'),
        status: 'PRONTA',
        generatedAt: new Date('2026-09-26T06:00:00Z'),
        base: { from: '2026-08-01', to: '2026-09-26', records: 24, weeks: 5, areas: ['ACTIVITIES'] },
        content: {
          sections: [{ key: 'HIPOTESES', items: [{ kind: 'HIPOTESE', text: 'Só hipótese.', sources: [] }] }],
          sensitive: [],
        },
      },
    });

    const patient = await loginAgent(PATIENT);
    expect((await patient.get('/ai-synthesis')).body).toEqual({ syntheses: [] });
  });

  it('desligar patientVisible esconde do paciente sem apagar da psicóloga; desligar consent apaga e zera a flag', async () => {
    await consent();
    await prisma.therapistLink.update({ where: { id: psychologistLinkId }, data: { aiSynthesisPatientVisible: true } });
    await seedFull();
    const patient = await loginAgent(PATIENT);

    // Desliga só para o paciente: psicóloga continua vendo.
    const hide = await patient.put(consentPath(psychologistLinkId)).send({ consent: true, patientVisible: false });
    expect(hide.status).toBe(200);
    expect(hide.body).toEqual({ aiSynthesis: 'ON', aiSynthesisPatientVisible: false });
    expect((await patient.get('/ai-synthesis')).body).toEqual({ syntheses: [] });
    const psy = await loginAgent(PSYCHOLOGIST);
    expect((await psy.get(readPath())).body.syntheses).toHaveLength(1);

    // Liga de novo, depois revoga consent: zera patientVisible e apaga sínteses.
    await patient.put(consentPath(psychologistLinkId)).send({ consent: true, patientVisible: true });
    const off = await patient.put(consentPath(psychologistLinkId)).send({ consent: false });
    expect(off.status).toBe(200);
    expect(off.body).toEqual({ aiSynthesis: 'OFF', aiSynthesisPatientVisible: false });
    expect(await prisma.aiSynthesis.count({ where: { linkId: psychologistLinkId } })).toBe(0);
  });

  it('funcionalidade desligada ou sem aceite do aviso: devolve lista vazia', async () => {
    await consent();
    await prisma.therapistLink.update({ where: { id: psychologistLinkId }, data: { aiSynthesisPatientVisible: true } });
    await seedFull();

    const off = createApp({ mailer: new FakeMailer(), aiSynthesisEnabled: false });
    const patientOff = await loginAgent(PATIENT, off);
    expect((await patientOff.get('/ai-synthesis')).body).toEqual({ syntheses: [] });

    await prisma.user.update({ where: { email: PATIENT }, data: { privacyVersion: OLD_VERSION } });
    const patientOld = await loginAgent(PATIENT);
    expect((await patientOld.get('/ai-synthesis')).body).toEqual({ syntheses: [] });
  });
});
