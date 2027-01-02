import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { dateOnlyToDate, timeOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';

const PASSWORD = 'senha-ficticia-123';
let app: ReturnType<typeof createApp>;
let patientId: string;
let otherPatientId: string;
let therapistId: string;
let records: { id: string }[];

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer() });
  patientId = (await createConfirmedUser({ email: 'ligacoes@faisca.test' })).id;
  otherPatientId = (await createConfirmedUser({ email: 'outra-ligacoes@faisca.test' })).id;
  therapistId = (await createConfirmedUser({ email: 'profissional-ligacoes@faisca.test', patient: false, therapist: true })).id;
  records = await Promise.all([patientId, patientId, otherPatientId].map((userId, index) => prisma.activity.create({
    data: {
      userId,
      name: `Atividade fictícia ${index}`,
      activityDate: dateOnlyToDate(todayInAppZone()),
      status: index === 0 ? 'CONCLUIDA' : 'PLANEJADA',
      ...(index === 0 && { wantBefore: 5, pleasure: 6, achievement: 7, observation: 'Anotação opcional fictícia.' }),
    },
    select: { id: true },
  })));
});

async function login(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/auth/login').send({ email, password: PASSWORD })).status).toBe(200);
  return agent;
}
const query = (id: string) => `/record-links?recordType=ACTIVITY&recordId=${id}`;
const thoughtBody = {
  situationDate: todayInAppZone(), situation: 'Situação fictícia', automaticThought: 'Pensamento fictício',
  beliefLevel: 6, emotions: [{ emotion: 'ANSIEDADE', intensity: 7 }], behavior: 'Ação fictícia', consequence: 'Desfecho fictício',
};
const tensionBody = {
  episodeDate: todayInAppZone(), situation: 'Situação fictícia de tensão', tensionLevel: 8,
  vocalizeUrge: 5, behavior: 'Ação fictícia', consequence: 'Desfecho fictício',
};

describe('ligações entre registros', () => {
  it('grava várias menções no texto numa única ligação e só as mostra com acesso às duas áreas', async () => {
    const patient = await login('ligacoes@faisca.test');
    const mention = { field: 'situation', offset: 8, targetType: 'ACTIVITY', targetId: records[0]!.id };
    const created = await patient.post('/thought-records').send({
      ...thoughtBody, mentions: [mention, { ...mention, offset: 15 }],
    });
    expect(created.status).toBe(201);
    const id = created.body.thoughtRecord.id;
    const path = `/record-links?recordType=THOUGHT_RECORD&recordId=${id}`;
    const response = await patient.get(path);
    expect(response.status).toBe(200);
    expect(response.body.links).toHaveLength(1);
    const link = response.body.links[0];
    expect(link.mentions).toEqual([
      { field: 'situation', offset: 8, order: 0 },
      { field: 'situation', offset: 15, order: 1 },
    ]);
    expect((await patient.get(query(records[0]!.id))).body.links[0]).not.toHaveProperty('mentions');
    expect(created.body.thoughtRecord.situation).toBe(thoughtBody.situation);

    const therapist = await login('profissional-ligacoes@faisca.test');
    const professionalPath = `/therapist/patients/${patientId}${path}`;
    expect((await therapist.get(professionalPath)).status).toBe(403);
    const connection = await createTestLink({ patientId, therapistId, sharedAreas: ['ACTIVITIES', 'THOUGHT_RECORDS'] });
    expect((await therapist.get(professionalPath)).body.links[0].mentions).toEqual(link.mentions);
    await prisma.therapistLink.update({ where: { id: connection.id }, data: { sharedAreas: ['THOUGHT_RECORDS'] } });
    expect((await therapist.get(professionalPath)).body.links).toEqual([]);

    // Clientes antigos podem editar outros campos e o texto sem deixar coordenadas incorretas.
    expect((await patient.patch(`/thought-records/${id}`).send({ behavior: 'Outro texto fictício' })).status).toBe(200);
    expect((await patient.get(path)).body.links[0].mentions).toEqual(link.mentions);
    expect((await patient.patch(`/thought-records/${id}`).send({ situation: 'Texto modificado' })).status).toBe(200);
    expect((await patient.get(path)).body.links[0]).not.toHaveProperty('mentions');
    expect(await prisma.recordLink.count({ where: { userId: patientId } })).toBe(1);
  });

  it('rejeita referências alheias e posições inválidas sem gravar parcialmente', async () => {
    const patient = await login('ligacoes@faisca.test');
    const mention = { field: 'situation', offset: 0, targetType: 'ACTIVITY', targetId: records[2]!.id };
    expect((await patient.post('/thought-records').send({ ...thoughtBody, mentions: [mention] })).status).toBe(404);
    expect((await patient.post('/thought-records').send({
      ...thoughtBody, mentions: [{ ...mention, targetId: records[0]!.id, offset: 1000 }],
    })).status).toBe(400);
    expect(await prisma.thoughtRecord.count({ where: { userId: patientId } })).toBe(0);
    expect(await prisma.recordMention.count()).toBe(0);
  });

  it('aplica o limite ao registro inteiro mesmo em edições parciais', async () => {
    const patient = await login('ligacoes@faisca.test');
    const target = { targetType: 'ACTIVITY', targetId: records[0]!.id };
    const created = await patient.post('/thought-records').send({
      ...thoughtBody, mentions: Array.from({ length: 50 }, () => ({ ...target, field: 'situation', offset: 0 })),
    });
    expect(created.status).toBe(201);
    const id = created.body.thoughtRecord.id;
    expect((await patient.patch(`/thought-records/${id}`).send({
      behavior: 'Outro relato fictício', mentions: [{ ...target, field: 'behavior', offset: 0 }],
    })).status).toBe(400);
    expect(await prisma.recordMention.count({ where: { sourceId: id } })).toBe(50);
  });

  it('não oferece uma caixa vazia do dia como destino da menção', async () => {
    const checkIn = await prisma.dailyCheckIn.create({ data: {
      userId: patientId, checkInDate: dateOnlyToDate(todayInAppZone()), mood: 7,
    } });
    const patient = await login('ligacoes@faisca.test');
    const candidates = await patient.get(`/record-links/candidates?recordType=ACTIVITY&recordId=${records[0]!.id}`);
    expect(candidates.status).toBe(200);
    const summaries = candidates.body.records.filter((candidate: { id: string }) => candidate.id === checkIn.id);
    expect(summaries).toHaveLength(1);
    expect(summaries[0].type).toBe('SLEEP_MOOD');
  });

  it('grava menções nos relatos das outras áreas e preserva os campos de uma tarefa ao responder', async () => {
    const patient = await login('ligacoes@faisca.test');
    const date = todayInAppZone();
    const mention = (field: string) => ({
      field, offset: 0, targetType: 'ACTIVITY', targetId: records[0]!.id,
    });

    const activity = await patient.post('/activities').send({
      status: 'CONCLUIDA', name: 'Atividade fictícia', activityDate: date,
      wantBefore: 4, pleasure: 5, achievement: 6, observation: 'Comentário fictício',
      mentions: [mention('observation')],
    });
    expect(activity.status).toBe(201);
    const action = await patient.post('/actions').send({
      status: 'AVALIADA', name: 'Ação fictícia', actionDate: date, category: 'PRAZER',
      expectation: 4, pleasure: 5, achievement: 6, observation: 'Comentário fictício',
      mentions: [mention('observation')],
    });
    expect(action.status).toBe(201);
    const tension = await patient.post('/tension-episodes').send({
      ...tensionBody, mentions: [mention('consequence')],
    });
    expect(tension.status).toBe(201);
    const task = await patient.post('/tasks').send({ description: 'Tarefa fictícia', mentions: [mention('description')] });
    expect(task.status).toBe(201);
    const reply = await patient.put(`/tasks/${task.body.task.id}/response`).send({
      responseStatus: 'RESPONDIDA', responseText: 'Resposta fictícia', mentions: [mention('responseText')],
    });
    expect(reply.status).toBe(200);
    const plan = await patient.post('/plans').send({ title: 'Plano fictício', questions: ['O que aconteceu?'] });
    expect(plan.status).toBe(201);
    const entry = await patient.post(`/plans/${plan.body.plan.id}/entries`).send({
      entryDate: date, answers: ['Resposta fictícia'], mentions: [mention('answer:0')],
    });
    expect(entry.status).toBe(201);
    const day = await patient.put(`/daily-check-ins/${date}`).send({
      moodWord: 'Dia fictício', mentions: [mention('moodWord')],
    });
    expect(day.status).toBe(200);

    const references = await prisma.recordMention.findMany({ where: { link: { userId: patientId } } });
    expect(references).toHaveLength(7);
    expect(references.map(({ sourceType, field }) => `${sourceType}:${field}`).sort()).toEqual([
      'ACTION:observation', 'ACTIVITY:observation', 'PLAN_ENTRY:answer:0', 'SLEEP_MOOD:moodWord',
      'TASK:description', 'TASK:responseText', 'TENSION_EPISODE:consequence',
    ]);
  });

  it('retira a menção sem desligar; desligar ou apagar o destino elimina as referências', async () => {
    const patient = await login('ligacoes@faisca.test');
    const mention = { field: 'situation', offset: 0, targetType: 'ACTIVITY', targetId: records[1]!.id };
    const created = await patient.post('/thought-records').send({ ...thoughtBody, mentions: [mention] });
    expect(created.status).toBe(201);
    const id = created.body.thoughtRecord.id;
    const path = `/record-links?recordType=THOUGHT_RECORD&recordId=${id}`;
    const linkId = (await patient.get(path)).body.links[0].id;
    expect((await patient.patch(`/thought-records/${id}`).send({ situation: thoughtBody.situation, mentions: [] })).status).toBe(200);
    expect((await patient.get(path)).body.links[0]).not.toHaveProperty('mentions');
    expect((await patient.patch(`/thought-records/${id}`).send({ situation: thoughtBody.situation, mentions: [mention] })).status).toBe(200);
    expect((await patient.delete(`/record-links/${linkId}`)).status).toBe(204);
    expect(await prisma.recordMention.count()).toBe(0);
    expect((await patient.patch(`/thought-records/${id}`).send({ situation: thoughtBody.situation, mentions: [mention] })).status).toBe(200);
    expect((await patient.delete(`/activities/${records[1]!.id}`)).status).toBe(204);
    expect((await patient.get(path)).body.links).toEqual([]);
    expect(await prisma.recordMention.count()).toBe(0);
  });

  it('o paciente liga e desliga apenas registros próprios', async () => {
    const patient = await login('ligacoes@faisca.test');
    const created = await patient.post('/record-links').send({
      sourceType: 'ACTIVITY', sourceId: records[0]!.id, targetType: 'ACTIVITY', targetId: records[1]!.id,
    });
    expect(created.status).toBe(201);
    expect(created.body.link).not.toHaveProperty('userId');
    expect((await patient.get(query(records[0]!.id))).body.links).toHaveLength(1);
    expect((await patient.delete(`/record-links/${created.body.link.id}`)).status).toBe(204);
  });

  it('não expõe ligações de áreas sem aceite de privacidade', async () => {
    // Versão anterior à que cita sono, humor e remédio (2026-11.7, DEC-108): sem esse aceite.
    await prisma.user.update({ where: { id: patientId }, data: { privacyVersion: '2026-11.6' } });
    const patient = await login('ligacoes@faisca.test');
    const checkIn = await prisma.dailyCheckIn.create({ data: {
      userId: patientId, checkInDate: dateOnlyToDate(todayInAppZone()), sleepQuality: 4, mood: 3,
    } });
    const candidates = await patient.get(`/record-links/candidates?recordType=ACTIVITY&recordId=${records[0]!.id}`);
    expect(candidates.status).toBe(200);
    expect(candidates.body.records).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'SLEEP_MOOD', id: checkIn.id }),
      expect.objectContaining({ type: 'MEDICATION', id: checkIn.id }),
    ]));
    const create = await patient.post('/record-links').send({
      sourceType: 'ACTIVITY', sourceId: records[0]!.id, targetType: 'SLEEP_MOOD', targetId: checkIn.id,
    });
    expect(create.status).toBe(403);
    expect(create.body.error.code).toBe('PRIVACY_CONSENT_REQUIRED');
  });

  it('nega sem sessão, registro de outra pessoa e ligações duplicadas', async () => {
    expect((await request(app).get(query(records[0]!.id))).status).toBe(401);
    const patient = await login('ligacoes@faisca.test');
    expect((await patient.post('/record-links').send({
      sourceType: 'ACTIVITY', sourceId: records[0]!.id, targetType: 'ACTIVITY', targetId: records[2]!.id,
    })).status).toBe(404);
    const body = { sourceType: 'ACTIVITY', sourceId: records[0]!.id, targetType: 'ACTIVITY', targetId: records[1]!.id };
    expect((await patient.post('/record-links').send(body)).status).toBe(201);
    expect((await patient.post('/record-links').send({ ...body, sourceId: body.targetId, targetId: body.sourceId })).status).toBe(409);
  });

  it('a profissional só lê ligações se as duas áreas estiverem liberadas', async () => {
    const patient = await login('ligacoes@faisca.test');
    const thought = await prisma.thoughtRecord.create({ data: {
      userId: patientId, situationDate: dateOnlyToDate(todayInAppZone()), situation: 'Situação fictícia',
      automaticThought: 'Pensamento fictício', beliefLevel: 4, behavior: 'Ação fictícia', consequence: 'Desfecho fictício',
      emotions: { create: [{ emotion: 'ANSIEDADE', intensity: 5 }] },
    } });
    expect((await patient.post('/record-links').send({
      sourceType: 'ACTIVITY', sourceId: records[0]!.id, targetType: 'THOUGHT_RECORD', targetId: thought.id,
    })).status).toBe(201);
    await createTestLink({ patientId, therapistId, sharedAreas: ['ACTIVITIES'] });
    const therapist = await login('profissional-ligacoes@faisca.test');
    const response = await therapist.get(`/therapist/patients/${patientId}/record-links?recordType=ACTIVITY&recordId=${records[0]!.id}`);
    expect(response.status).toBe(200);
    expect(response.body.links).toEqual([]);
  });

  it('a profissional lê ligações quando vínculo, áreas e aceites estão liberados', async () => {
    const patient = await login('ligacoes@faisca.test');
    const thought = await prisma.thoughtRecord.create({ data: {
      userId: patientId, situationDate: dateOnlyToDate(todayInAppZone()), situation: 'Situação fictícia',
      automaticThought: 'Pensamento fictício', beliefLevel: 4, behavior: 'Ação fictícia', consequence: 'Desfecho fictício',
    } });
    const create = await patient.post('/record-links').send({
      sourceType: 'ACTIVITY', sourceId: records[0]!.id, targetType: 'THOUGHT_RECORD', targetId: thought.id,
    });
    expect(create.status).toBe(201);
    await createTestLink({ patientId, therapistId, sharedAreas: ['ACTIVITIES', 'THOUGHT_RECORDS'] });
    const therapist = await login('profissional-ligacoes@faisca.test');
    const response = await therapist.get(`/therapist/patients/${patientId}/record-links?recordType=ACTIVITY&recordId=${records[0]!.id}`);
    expect(response.status).toBe(200);
    expect(response.body.links).toHaveLength(1);
    expect(response.body.links[0]).not.toHaveProperty('userId');
    expect(response.body.links[0].target).toMatchObject({ type: 'THOUGHT_RECORD', id: thought.id });
    const activitySummary = [response.body.links[0].source, response.body.links[0].target]
      .find((summary: { id: string }) => summary.id === records[0]!.id);
    expect(activitySummary).toMatchObject({ observation: 'Anotação opcional fictícia.' });
  });

  it('cria repetições independentes em RPD e Tensão e mantém a ligação com a raiz', async () => {
    const patient = await login('ligacoes@faisca.test');
    const thought = await patient.post('/thought-records').send(thoughtBody);
    expect(thought.status).toBe(201);
    const repeatedThought = await patient.post('/thought-records').send({ ...thoughtBody, repeatFromId: thought.body.thoughtRecord.id });
    expect(repeatedThought.status).toBe(201);
    const thoughtLink = await prisma.recordLink.findFirst({ where: { kind: 'REPETITION', targetId: repeatedThought.body.thoughtRecord.id } });
    expect(thoughtLink).toMatchObject({ sourceType: 'THOUGHT_RECORD', sourceId: thought.body.thoughtRecord.id });
    const thirdThought = await patient.post('/thought-records').send({ ...thoughtBody, repeatFromId: repeatedThought.body.thoughtRecord.id });
    expect(thirdThought.status).toBe(201);

    const tension = await patient.post('/tension-episodes').send(tensionBody);
    expect(tension.status).toBe(201);
    const repeatedTension = await patient.post('/tension-episodes').send({ ...tensionBody, repeatFromId: tension.body.tensionEpisode.id });
    expect(repeatedTension.status).toBe(201);
    const tensionLink = await prisma.recordLink.findFirst({ where: { kind: 'REPETITION', targetId: repeatedTension.body.tensionEpisode.id } });
    expect(tensionLink).toMatchObject({ sourceType: 'TENSION_EPISODE', sourceId: tension.body.tensionEpisode.id });
    expect((await patient.get(`/record-links?recordType=THOUGHT_RECORD&recordId=${thought.body.thoughtRecord.id}`)).body.links).toHaveLength(2);
    expect((await patient.delete(`/thought-records/${thought.body.thoughtRecord.id}`)).status).toBe(204);
    expect(await prisma.recordLink.findMany({ where: { kind: 'REPETITION', sourceType: 'THOUGHT_RECORD' } })).toMatchObject([
      { sourceId: repeatedThought.body.thoughtRecord.id, targetId: thirdThought.body.thoughtRecord.id },
    ]);
  });

  it('candidatos sem registro de origem (DEC-128): só com o período, e só os próprios', async () => {
    const patient = await login('ligacoes@faisca.test');
    const today = todayInAppZone();
    expect((await patient.get('/record-links/candidates')).status).toBe(400);
    expect((await patient.get(`/record-links/candidates?recordType=ACTIVITY&from=${today}&to=${today}`)).status).toBe(400);
    const res = await patient.get(`/record-links/candidates?from=${today}&to=${today}`);
    expect(res.status).toBe(200);
    const ids = res.body.records.map((record: { id: string }) => record.id);
    expect(ids).toEqual(expect.arrayContaining([records[0]!.id, records[1]!.id]));
    expect(ids).not.toContain(records[2]!.id);
    // Conta só de terapeuta: a lista é do próprio paciente (regra 1).
    const professional = await login('profissional-ligacoes@faisca.test');
    expect((await professional.get(`/record-links/candidates?from=${today}&to=${today}`)).status).toBe(403);
  });

  it('prévia completa do registro no seletor (DEC-209): só do próprio paciente e com aceite da área', async () => {
    const patient = await login('ligacoes@faisca.test');
    const professional = await login('profissional-ligacoes@faisca.test');

    // Sem sessão -> 401; profissional -> 403; parâmetros inválidos -> 400.
    expect((await request(app).get(`/record-links/preview?recordType=ACTIVITY&recordId=${records[0]!.id}`)).status).toBe(401);
    expect((await professional.get(`/record-links/preview?recordType=ACTIVITY&recordId=${records[0]!.id}`)).status).toBe(403);
    expect((await patient.get('/record-links/preview?recordType=ACTIVITY')).status).toBe(400);

    // Registro próprio (Atividade) -> 200 com conteúdo completo.
    const actRes = await patient.get(`/record-links/preview?recordType=ACTIVITY&recordId=${records[0]!.id}`);
    expect(actRes.status).toBe(200);
    expect(actRes.body.record).toMatchObject({
      type: 'ACTIVITY',
      id: records[0]!.id,
      title: 'Atividade fictícia 0',
      content: {
        name: 'Atividade fictícia 0',
        status: 'CONCLUIDA',
        observation: 'Anotação opcional fictícia.',
        wantBefore: 5,
        pleasure: 6,
        achievement: 7,
      },
    });

    // Registro de outro paciente -> 404 (nunca vaza dados de outra conta).
    expect((await patient.get(`/record-links/preview?recordType=ACTIVITY&recordId=${records[2]!.id}`)).status).toBe(404);

    // Pensamento com emoções e Sono e humor / Remédio do dia (caixa vazia -> 404).
    const thought = await patient.post('/thought-records').send(thoughtBody);
    expect(thought.status).toBe(201);
    const thoughtPreview = await patient.get(`/record-links/preview?recordType=THOUGHT_RECORD&recordId=${thought.body.thoughtRecord.id}`);
    expect(thoughtPreview.status).toBe(200);
    expect(thoughtPreview.body.record.content).toMatchObject({
      situation: 'Situação fictícia',
      automaticThought: 'Pensamento fictício',
      beliefLevel: 6,
      emotions: [{ emotion: 'ANSIEDADE', label: null, intensity: 7, intensityAfter: null }],
    });

    const checkIn = await prisma.dailyCheckIn.create({
      data: {
        userId: patientId,
        checkInDate: dateOnlyToDate(todayInAppZone()),
        bedTime: timeOnlyToDate('23:00'),
        wakeTime: timeOnlyToDate('07:00'),
        sleepQuality: 8,
        mood: 7,
        moodWord: 'calmo',
      },
    });
    const sleepPreview = await patient.get(`/record-links/preview?recordType=SLEEP_MOOD&recordId=${checkIn.id}`);
    expect(sleepPreview.status).toBe(200);
    expect(sleepPreview.body.record.content).toEqual({
      bedTime: '23:00',
      wakeTime: '07:00',
      sleepQuality: 8,
      mood: 7,
      moodWord: 'calmo',
    });
    // Mesma linha sem remédio preenchido não existe como registro de MEDICATION.
    expect((await patient.get(`/record-links/preview?recordType=MEDICATION&recordId=${checkIn.id}`)).status).toBe(404);

    // Sem aceite de privacidade da área -> 403.
    await prisma.user.update({ where: { id: patientId }, data: { privacyVersion: '1.0' } });
    expect((await patient.get(`/record-links/preview?recordType=THOUGHT_RECORD&recordId=${thought.body.thoughtRecord.id}`)).status).toBe(403);
  });
});
