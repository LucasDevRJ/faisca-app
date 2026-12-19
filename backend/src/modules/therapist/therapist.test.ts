import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { addDays, dateOnlyToDate, timeOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { highlightWindow } from './therapist.service.js';

// Dados fictícios (regra 5 do AGENTS.md).
const PASSWORD = 'senha-ficticia-123';
const PATIENT = 'paciente@faisca.test';
const OTHER_PATIENT = 'outra-paciente@faisca.test';
const THERAPIST = 'terapeuta@faisca.test';
const OTHER_THERAPIST = 'outra-terapeuta@faisca.test';

let app: ReturnType<typeof createApp>;
let patientId: string;
let otherPatientId: string;
let therapistId: string;

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer() });
  patientId = (await createConfirmedUser({ name: 'Paula Fictícia', email: PATIENT })).id;
  otherPatientId = (await createConfirmedUser({ email: OTHER_PATIENT })).id;
  therapistId = (await createConfirmedUser({ email: THERAPIST, patient: false, therapist: true })).id;
  await createConfirmedUser({ email: OTHER_THERAPIST, patient: false, therapist: true });
  await createTestLink({ patientId, therapistId, method: 'CODE' });
});

async function loginAgent(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

const today = () => todayInAppZone();
const week = () => ({ from: addDays(today(), -6), to: today() });

function seedActivity(userId: string, name: string, activityDate = today()) {
  return prisma.activity.create({
    data: {
      userId,
      name,
      activityDate: dateOnlyToDate(activityDate),
      status: 'CONCLUIDA',
      wantBefore: 3,
      pleasure: 7,
      achievement: 8,
      observation: 'Observação fictícia',
    },
  });
}

function seedAppointment(userId: string, appointmentDate: string) {
  return prisma.appointment.create({ data: { userId, appointmentDate: dateOnlyToDate(appointmentDate) } });
}

const base = (id = patientId) => `/therapist/patients/${id}`;

describe('autorização (regra 1)', () => {
  it('terapeuta com vínculo ativo lê resumo, atividades e consultas', async () => {
    await seedActivity(patientId, 'Caminhada fictícia');
    await seedAppointment(patientId, addDays(today(), -3));
    const agent = await loginAgent(THERAPIST);

    const summary = await agent.get(base());
    const activities = await agent.get(`${base()}/activities`).query(week());
    const appointments = await agent.get(`${base()}/appointments`);

    expect(summary.status).toBe(200);
    expect(summary.body.patient).toEqual(expect.objectContaining({ id: patientId, name: 'Paula Fictícia', email: PATIENT }));
    expect(activities.status).toBe(200);
    // Nada é privado (SPEC): notas, observação e as duas datas.
    expect(activities.body.activities).toEqual([
      expect.objectContaining({
        name: 'Caminhada fictícia',
        pleasure: 7,
        achievement: 8,
        observation: 'Observação fictícia',
        activityDate: today(),
        createdAt: expect.any(String),
      }),
    ]);
    expect(activities.body.activities[0]).not.toHaveProperty('userId');
    expect(appointments.status).toBe(200);
    expect(appointments.body.sessions).toHaveLength(1);
  });

  it('qualquer método de escrita é 403 antes de tudo: sem sessão, com vínculo e em caminho inexistente', async () => {
    const { id: activityId } = await seedActivity(patientId, 'Caminhada fictícia');
    const agent = await loginAgent(THERAPIST);

    const calls = [
      request(app).post(`${base()}/activities`).send({ name: 'x' }),
      agent.post(`${base()}/activities`).send({ name: 'Invasão', activityDate: today(), status: 'PLANEJADA' }),
      agent.patch(`${base()}/activities/${activityId}`).send({ name: 'Mudado' }),
      agent.put(base()).send({}),
      agent.delete(`${base()}/activities/${activityId}`),
      agent.delete(`${base()}/appointments`),
      agent.post(`${base()}/qualquer/coisa`),
    ];
    for (const res of await Promise.all(calls)) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
    const activity = await prisma.activity.findUniqueOrThrow({ where: { id: activityId } });
    expect(activity.name).toBe('Caminhada fictícia');
    expect(await prisma.activity.count()).toBe(1);
  });

  it('sem sessão, a leitura é 401', async () => {
    expect((await request(app).get(base())).status).toBe(401);
  });

  it('conta sem perfil de terapeuta: 403', async () => {
    // O próprio paciente também não entra pela porta da terapeuta.
    const agent = await loginAgent(PATIENT);

    const res = await agent.get(base());

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('THERAPIST_PROFILE_REQUIRED');
  });

  it('paciente sem vínculo com esta terapeuta: 403 em todas as leituras', async () => {
    await seedActivity(otherPatientId, 'Registro da outra');
    const agent = await loginAgent(THERAPIST);

    for (const path of [base(otherPatientId), `${base(otherPatientId)}/activities`, `${base(otherPatientId)}/appointments`]) {
      const res = await agent.get(path).query(week());
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(JSON.stringify(res.body)).not.toContain('Registro da outra');
    }
  });

  it('paciente de outra terapeuta: 403', async () => {
    const res = await (await loginAgent(OTHER_THERAPIST)).get(base());

    expect(res.status).toBe(403);
  });

  it('vínculo revogado: o acesso cai na hora', async () => {
    const agent = await loginAgent(THERAPIST);
    expect((await agent.get(base())).status).toBe(200);

    await prisma.therapistLink.updateMany({ data: { revokedAt: new Date() } });

    expect((await agent.get(base())).status).toBe(403);
    expect((await agent.get(`${base()}/activities`).query(week())).status).toBe(403);
  });

  it('id inválido ou inexistente: o mesmo 403, sem dizer se a pessoa existe', async () => {
    const agent = await loginAgent(THERAPIST);

    const invalid = await agent.get(base('nao-e-uuid'));
    const unknown = await agent.get(base('00000000-0000-4000-8000-000000000999'));

    expect(invalid.status).toBe(403);
    expect(unknown.status).toBe(403);
    expect(invalid.body).toEqual(unknown.body);
  });

  it('a terapeuta vê só as atividades do paciente vinculado', async () => {
    await seedActivity(patientId, 'Do paciente');
    await seedActivity(otherPatientId, 'De outra pessoa');

    const res = await (await loginAgent(THERAPIST)).get(`${base()}/activities`).query(week());

    expect(res.body.activities.map((a: { name: string }) => a.name)).toEqual(['Do paciente']);
  });
});

describe('atividades da terapeuta', () => {
  it('aceita até 92 dias e recusa 93', async () => {
    const agent = await loginAgent(THERAPIST);

    const ok = await agent.get(`${base()}/activities`).query({ from: addDays(today(), -91), to: today() });
    const tooLong = await agent.get(`${base()}/activities`).query({ from: addDays(today(), -92), to: today() });

    expect(ok.status).toBe(200);
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('o paciente continua com o limite de 42 dias', async () => {
    const res = await (await loginAgent(PATIENT)).get('/activities').query({ from: addDays(today(), -60), to: today() });

    expect(res.status).toBe(400);
  });
});

describe('resumo e destaque', () => {
  it('com próxima consulta: destaca os 7 dias antes dela', async () => {
    const next = addDays(today(), 3);
    await seedAppointment(patientId, addDays(today(), -10));
    await seedAppointment(patientId, next);

    const res = await (await loginAgent(THERAPIST)).get(base());

    expect(res.body.today).toBe(today());
    expect(res.body.lastAppointment.date).toBe(addDays(today(), -10));
    expect(res.body.nextAppointment.date).toBe(next);
    expect(res.body.highlight).toEqual({ from: addDays(next, -7), to: addDays(next, -1), reason: 'NEXT_APPOINTMENT' });
  });

  it('sem próxima consulta: destaca os últimos 7 dias até hoje', async () => {
    const res = await (await loginAgent(THERAPIST)).get(base());

    expect(res.body.nextAppointment).toBeNull();
    expect(res.body.highlight).toEqual({ from: addDays(today(), -6), to: today(), reason: 'LAST_7_DAYS' });
    expect(res.body.agendaStatus).toBe('SEM_AGENDA');
  });

  it('situação da agenda e pausa, para o selo da lista (DEC-045), sem os motivos', async () => {
    const schedule = await prisma.appointmentSchedule.create({
      data: {
        userId: patientId,
        startDate: dateOnlyToDate(addDays(today(), 1)),
        time: timeOnlyToDate('14:00'),
        frequency: 'SEMANAL',
      },
    });
    await prisma.appointmentException.create({
      data: {
        scheduleId: schedule.id,
        originalDate: dateOnlyToDate(addDays(today(), 1)),
        type: 'DESMARCADA',
        reason: 'Motivo fictício',
      },
    });
    // A próxima sessão é uma remarcada: o motivo dela também não vai no resumo.
    await prisma.appointmentException.create({
      data: {
        scheduleId: schedule.id,
        originalDate: dateOnlyToDate(addDays(today(), 22)),
        type: 'REMARCADA',
        newDate: dateOnlyToDate(addDays(today(), 23)),
        newTime: timeOnlyToDate('10:00'),
        reason: 'Remarcação fictícia',
      },
    });
    await prisma.therapyPause.create({
      data: { userId: patientId, startDate: dateOnlyToDate(today()), returnDate: dateOnlyToDate(addDays(today(), 20)) },
    });

    const res = await (await loginAgent(THERAPIST)).get(base());

    expect(res.body.agendaStatus).toBe('PAUSADA');
    expect(res.body.pause).toEqual({ startDate: today(), returnDate: addDays(today(), 20) });
    expect(res.body.nextAppointment).toEqual({ date: addDays(today(), 23), time: '10:00', kind: 'RECORRENTE' });
    expect(JSON.stringify(res.body)).not.toContain('Motivo fictício');
    expect(JSON.stringify(res.body)).not.toContain('Remarcação fictícia');
  });
});

describe('agenda da terapeuta (DEC-045)', () => {
  it('lê as sessões com os motivos; sem o aceite da 2026-10.4, 403', async () => {
    const schedule = await prisma.appointmentSchedule.create({
      data: {
        userId: patientId,
        startDate: dateOnlyToDate(addDays(today(), 1)),
        time: timeOnlyToDate('14:00'),
        frequency: 'SEMANAL',
      },
    });
    await prisma.appointmentException.create({
      data: {
        scheduleId: schedule.id,
        originalDate: dateOnlyToDate(addDays(today(), 1)),
        type: 'DESMARCADA',
        reason: 'Motivo fictício',
      },
    });
    const oldTherapistId = (
      await createConfirmedUser({
        email: 'terapeuta-aviso-antigo@faisca.test',
        patient: false,
        therapist: true,
        privacyVersion: '2026-10.3',
      })
    ).id;
    await createTestLink({ patientId: otherPatientId, therapistId: oldTherapistId, method: 'CODE' });

    const allowed = await (await loginAgent(THERAPIST)).get(`${base()}/appointments`);
    const oldConsent = await (await loginAgent('terapeuta-aviso-antigo@faisca.test')).get(`${base(otherPatientId)}/appointments`);

    expect(allowed.status).toBe(200);
    expect(allowed.body.upcoming[0]).toEqual(
      expect.objectContaining({ status: 'DESMARCADA', reason: 'Motivo fictício' }),
    );
    expect(oldConsent.status).toBe(403);
    expect(oldConsent.body.error.code).toBe('PRIVACY_CONSENT_REQUIRED');
  });

  it('as rotas de escrita da agenda não existem pela porta da terapeuta: 403', async () => {
    const agent = await loginAgent(THERAPIST);

    const calls = [
      agent.put(`${base()}/appointments/schedule`).send({ startDate: today(), time: '14:00', frequency: 'SEMANAL' }),
      agent.post(`${base()}/appointments/pause`).send({ startDate: today() }),
      agent.post(`${base()}/appointments/sessions/${today()}/cancel`).send({ reason: 'x' }),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(403);
    expect(await prisma.appointmentSchedule.count()).toBe(0);
    expect(await prisma.therapyPause.count()).toBe(0);
  });
});

describe('highlightWindow', () => {
  it('consulta amanhã: a semana termina hoje', () => {
    expect(highlightWindow('2026-10-01', '2026-09-30')).toEqual({
      from: '2026-09-24',
      to: '2026-09-30',
      reason: 'NEXT_APPOINTMENT',
    });
  });

  it('atravessa a virada de mês e de ano', () => {
    expect(highlightWindow('2027-01-03', '2026-12-20')).toMatchObject({ from: '2026-12-27', to: '2027-01-02' });
  });

  it('sem próxima consulta: hoje e os 6 dias antes', () => {
    expect(highlightWindow(null, '2026-03-02')).toEqual({ from: '2026-02-24', to: '2026-03-02', reason: 'LAST_7_DAYS' });
  });
});

describe('Registro de Pensamentos da terapeuta (DEC-039)', () => {
  function seedThoughtRecord(userId: string, situation: string) {
    return prisma.thoughtRecord.create({
      data: {
        userId,
        situationDate: dateOnlyToDate(today()),
        situation,
        automaticThought: 'Pensamento fictício',
        beliefLevel: 6,
        behavior: 'Comportamento fictício',
        consequence: 'Consequência fictícia',
        emotions: { create: [{ emotion: 'OUTRA', intensity: 4, otherLabel: 'Inquietação' }] },
      },
    });
  }

  const path = (id = patientId) => `${base(id)}/thought-records`;

  it('com vínculo ativo: lê tudo, só do paciente vinculado, sem userId', async () => {
    await seedThoughtRecord(patientId, 'Situação do paciente');
    await seedThoughtRecord(otherPatientId, 'Situação de outra pessoa');

    const res = await (await loginAgent(THERAPIST)).get(path()).query(week());

    expect(res.status).toBe(200);
    // Nada é privado (SPEC): todos os campos e as duas datas.
    expect(res.body.thoughtRecords).toEqual([
      expect.objectContaining({
        situation: 'Situação do paciente',
        automaticThought: 'Pensamento fictício',
        beliefLevel: 6,
        emotions: [{ emotion: 'OUTRA', intensity: 4, intensityAfter: null, otherLabel: 'Inquietação' }],
        alternativeExplanation: null,
        behavior: 'Comportamento fictício',
        consequence: 'Consequência fictícia',
        situationDate: today(),
        createdAt: expect.any(String),
      }),
    ]);
    expect(res.body.thoughtRecords[0]).not.toHaveProperty('userId');
  });

  it('escrita é 403 mesmo com vínculo ativo, e nada muda', async () => {
    const record = await seedThoughtRecord(patientId, 'Situação do paciente');
    const agent = await loginAgent(THERAPIST);

    const calls = [
      agent.post(path()).send({ situation: 'Invasão' }),
      agent.patch(`${path()}/${record.id}`).send({ beliefLevel: 0 }),
      agent.delete(`${path()}/${record.id}`),
      // Nem pela rota do paciente: a terapeuta não tem perfil de paciente.
      agent.patch(`/thought-records/${record.id}`).send({ beliefLevel: 0 }),
      agent.delete(`/thought-records/${record.id}`),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(403);
    expect(await prisma.thoughtRecord.findUniqueOrThrow({ where: { id: record.id } })).toEqual(record);
  });

  it('sem sessão: GET 401 e escrita 403', async () => {
    expect((await request(app).get(path()).query(week())).status).toBe(401);
    expect((await request(app).post(path()).send({})).status).toBe(403);
  });

  it('sem vínculo, vínculo revogado, outra terapeuta ou id inválido: 403', async () => {
    await seedThoughtRecord(otherPatientId, 'Situação de outra pessoa');
    const agent = await loginAgent(THERAPIST);

    const noLink = await agent.get(path(otherPatientId)).query(week());
    const invalid = await agent.get(path('nao-e-uuid')).query(week());
    const otherTherapist = await (await loginAgent(OTHER_THERAPIST)).get(path()).query(week());
    await prisma.therapistLink.updateMany({ data: { revokedAt: new Date() } });
    const revoked = await agent.get(path()).query(week());

    for (const res of [noLink, invalid, otherTherapist, revoked]) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(JSON.stringify(res.body)).not.toContain('Situação de outra pessoa');
    }
  });

  it('conta sem perfil de terapeuta: 403', async () => {
    const res = await (await loginAgent(PATIENT)).get(path()).query(week());

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('THERAPIST_PROFILE_REQUIRED');
  });

  it('terapeuta sem o aceite de uma versão do aviso que cite o RPD: 403, e o resto da visão funciona', async () => {
    await prisma.user.update({ where: { id: therapistId }, data: { privacyVersion: '2026-10' } });
    const agent = await loginAgent(THERAPIST);

    const records = await agent.get(path()).query(week());

    expect(records.status).toBe(403);
    expect(records.body.error.code).toBe('PRIVACY_CONSENT_REQUIRED');
    expect((await agent.get(`${base()}/activities`).query(week())).status).toBe(200);
  });

  it('aceita até 92 dias e recusa 93', async () => {
    const agent = await loginAgent(THERAPIST);

    expect((await agent.get(path()).query({ from: addDays(today(), -91), to: today() })).status).toBe(200);
    expect((await agent.get(path()).query({ from: addDays(today(), -92), to: today() })).status).toBe(400);
  });
});

describe('Episódios de tensão da terapeuta (DEC-042)', () => {
  function seedTensionEpisode(userId: string, situation: string) {
    return prisma.tensionEpisode.create({
      data: {
        userId,
        episodeDate: dateOnlyToDate(today()),
        episodeTime: timeOnlyToDate('09:40'),
        situation,
        tensionLevel: 7,
        vocalizeUrge: 5,
        behavior: 'Comportamento fictício',
        consequence: 'Consequência fictícia',
      },
    });
  }

  const path = (id = patientId) => `${base(id)}/tension-episodes`;

  it('com vínculo ativo: lê tudo, só do paciente vinculado, sem userId', async () => {
    await seedTensionEpisode(patientId, 'Situação do paciente');
    await seedTensionEpisode(otherPatientId, 'Situação de outra pessoa');

    const res = await (await loginAgent(THERAPIST)).get(path()).query(week());

    expect(res.status).toBe(200);
    // Nada é privado (SPEC): todos os campos e as duas datas.
    expect(res.body.tensionEpisodes).toEqual([
      expect.objectContaining({
        episodeDate: today(),
        episodeTime: '09:40',
        situation: 'Situação do paciente',
        tensionLevel: 7,
        vocalizeUrge: 5,
        behavior: 'Comportamento fictício',
        consequence: 'Consequência fictícia',
        createdAt: expect.any(String),
      }),
    ]);
    expect(res.body.tensionEpisodes[0]).not.toHaveProperty('userId');
  });

  it('escrita é 403 mesmo com vínculo ativo, e nada muda', async () => {
    const episode = await seedTensionEpisode(patientId, 'Situação do paciente');
    const agent = await loginAgent(THERAPIST);

    const calls = [
      agent.post(path()).send({ situation: 'Invasão' }),
      agent.patch(`${path()}/${episode.id}`).send({ tensionLevel: 0 }),
      agent.delete(`${path()}/${episode.id}`),
      // Nem pela rota do paciente: a terapeuta não tem perfil de paciente.
      agent.patch(`/tension-episodes/${episode.id}`).send({ tensionLevel: 0 }),
      agent.delete(`/tension-episodes/${episode.id}`),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(403);
    expect(await prisma.tensionEpisode.findUniqueOrThrow({ where: { id: episode.id } })).toEqual(episode);
  });

  it('sem sessão: GET 401 e escrita 403', async () => {
    expect((await request(app).get(path()).query(week())).status).toBe(401);
    expect((await request(app).post(path()).send({})).status).toBe(403);
  });

  it('sem vínculo, vínculo revogado, outra terapeuta ou id inválido: 403', async () => {
    await seedTensionEpisode(otherPatientId, 'Situação de outra pessoa');
    const agent = await loginAgent(THERAPIST);

    const noLink = await agent.get(path(otherPatientId)).query(week());
    const invalid = await agent.get(path('nao-e-uuid')).query(week());
    const otherTherapist = await (await loginAgent(OTHER_THERAPIST)).get(path()).query(week());
    await prisma.therapistLink.updateMany({ data: { revokedAt: new Date() } });
    const revoked = await agent.get(path()).query(week());

    for (const res of [noLink, invalid, otherTherapist, revoked]) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(JSON.stringify(res.body)).not.toContain('Situação de outra pessoa');
    }
  });

  it('conta sem perfil de terapeuta: 403', async () => {
    const res = await (await loginAgent(PATIENT)).get(path()).query(week());

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('THERAPIST_PROFILE_REQUIRED');
  });

  it('terapeuta que só aceitou a versão do RPD: 403 nos episódios, e o RPD segue liberado', async () => {
    await prisma.user.update({ where: { id: therapistId }, data: { privacyVersion: '2026-10.2' } });
    const agent = await loginAgent(THERAPIST);

    const episodes = await agent.get(path()).query(week());

    expect(episodes.status).toBe(403);
    expect(episodes.body.error.code).toBe('PRIVACY_CONSENT_REQUIRED');
    expect((await agent.get(`${base()}/thought-records`).query(week())).status).toBe(200);
  });

  it('aceita até 92 dias e recusa 93', async () => {
    const agent = await loginAgent(THERAPIST);

    expect((await agent.get(path()).query({ from: addDays(today(), -91), to: today() })).status).toBe(200);
    expect((await agent.get(path()).query({ from: addDays(today(), -92), to: today() })).status).toBe(400);
  });
});

describe('ciclo da consulta da terapeuta (DEC-049)', () => {
  beforeEach(() =>
    prisma.appointmentSchedule.create({
      data: {
        userId: patientId,
        startDate: dateOnlyToDate(addDays(today(), 2)),
        time: timeOnlyToDate('14:00'),
        frequency: 'SEMANAL',
      },
    }),
  );

  it('vínculo ativo: lê o ciclo do paciente, mesmo sem o aceite da agenda', async () => {
    const oldTherapistId = (
      await createConfirmedUser({
        email: 'terapeuta-ciclo@faisca.test',
        patient: false,
        therapist: true,
        privacyVersion: '2026-10.3',
      })
    ).id;
    await prisma.therapistLink.update({
      where: { id: (await prisma.therapistLink.findFirstOrThrow({ where: { patientId } })).id },
      data: { therapistId: oldTherapistId },
    });

    const res = await (await loginAgent('terapeuta-ciclo@faisca.test')).get(`${base()}/cycle`);

    expect(res.status).toBe(200);
    expect(res.body.cycle).toEqual(
      expect.objectContaining({ from: addDays(today(), -4), to: addDays(today(), 2) }),
    );
  });

  it('a visão da psicóloga também vira o ciclo 2 horas depois do horário da sessão (DEC-182)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-10-14T17:30:00.000Z')); // 14:30 em São Paulo (durante a sessão das 14:00).
      await prisma.appointmentSchedule.updateMany({
        where: { userId: patientId },
        data: { startDate: dateOnlyToDate('2026-10-07'), time: timeOnlyToDate('14:00') },
      });
      const agent = await loginAgent(THERAPIST);
      const during = await agent.get(`${base()}/cycle`);
      expect(during.body.cycle).toMatchObject({
        from: '2026-10-07',
        to: '2026-10-14',
        isCurrent: true,
        nextChangeAt: '2026-10-14T19:00:00.000Z',
      });

      vi.setSystemTime(new Date('2026-10-14T19:00:00.000Z')); // 16:00 em São Paulo (2h depois da sessão).
      const after = await agent.get(`${base()}/cycle`);
      expect(after.body.cycle).toMatchObject({
        from: '2026-10-14',
        to: '2026-10-21',
        isCurrent: true,
        completedSessionToday: { time: '14:00' },
        nextChangeAt: null,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('sem vínculo com o paciente: 403; escrita no caminho: 403', async () => {
    const agent = await loginAgent(THERAPIST);

    const other = await agent.get(`${base(otherPatientId)}/cycle`);
    const write = await agent.post(`${base()}/cycle`).send({});

    expect(other.status).toBe(403);
    expect(other.body.error.code).toBe('FORBIDDEN');
    expect(write.status).toBe(403);
  });
});

describe('Ação da terapeuta (DEC-051)', () => {
  beforeEach(() =>
    prisma.behavioralAction.create({
      data: {
        userId: patientId,
        actionDate: dateOnlyToDate(today()),
        name: 'Ação fictícia',
        category: 'CONEXAO',
        status: 'AVALIADA',
        expectation: 3,
        pleasure: 7,
        achievement: 6,
        observation: 'Observação fictícia',
      },
    }),
  );

  it('vínculo ativo e aceite: lê as ações com as notas e a observação', async () => {
    const res = await (await loginAgent(THERAPIST)).get(`${base()}/actions`).query(week());

    expect(res.status).toBe(200);
    expect(res.body.actions).toEqual([
      expect.objectContaining({ name: 'Ação fictícia', category: 'CONEXAO', expectation: 3, pleasure: 7 }),
    ]);
    expect(res.body.actions[0]).not.toHaveProperty('userId');
  });

  it('sem vínculo: 403; sem o aceite da 2026-10.5: 403 PRIVACY_CONSENT_REQUIRED; escrita: 403', async () => {
    const agent = await loginAgent(THERAPIST);
    const other = await agent.get(`${base(otherPatientId)}/actions`).query(week());
    const write = await agent.post(`${base()}/actions`).send({});

    await createConfirmedUser({
      email: 'terapeuta-acao@faisca.test',
      patient: false,
      therapist: true,
      privacyVersion: '2026-10.4',
    }).then((t) => createTestLink({ patientId: otherPatientId, therapistId: t.id, method: 'CODE' }));
    const oldConsent = await (await loginAgent('terapeuta-acao@faisca.test')).get(`${base(otherPatientId)}/actions`).query(week());

    expect(other.status).toBe(403);
    expect(other.body.error.code).toBe('FORBIDDEN');
    expect(write.status).toBe(403);
    expect(oldConsent.status).toBe(403);
    expect(oldConsent.body.error.code).toBe('PRIVACY_CONSENT_REQUIRED');
    expect(await prisma.behavioralAction.count()).toBe(1);
  });
});
