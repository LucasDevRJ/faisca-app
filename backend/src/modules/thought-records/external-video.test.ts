import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';

// Vídeos externos em Pensamentos e Episódios de tensão (DEC-176, #333).
// Dados fictícios (regra 5 do AGENTS.md).
const PASSWORD = 'senha-ficticia-123';
const PATIENT = 'paciente@faisca.test';
const THERAPIST = 'psicologa@faisca.test';
const OTHER_THERAPIST = 'outra-psicologa@faisca.test';

let app: ReturnType<typeof createApp>;
let patientId: string;
let therapistId: string;

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer() });
  patientId = (await createConfirmedUser({ email: PATIENT })).id;
  therapistId = (await createConfirmedUser({ email: THERAPIST, patient: false, therapist: true })).id;
  await createConfirmedUser({ email: OTHER_THERAPIST, patient: false, therapist: true });
});

async function loginAgent(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

const today = () => todayInAppZone();
const DAY_MS = 24 * 60 * 60 * 1000;
const yesterday = () => new Date(Date.now() - DAY_MS - 60_000);

function thoughtBody(overrides: Record<string, unknown> = {}) {
  return {
    situationDate: today(),
    situation: 'Vi um vídeo curto antes de dormir',
    automaticThought: 'Pensamento fictício',
    beliefLevel: 7,
    emotions: [{ emotion: 'ANSIEDADE', intensity: 8 }],
    behavior: 'Fechei o aplicativo',
    consequence: 'Fiquei inquieto',
    ...overrides,
  };
}

function tensionBody(overrides: Record<string, unknown> = {}) {
  return {
    episodeDate: today(),
    episodeTime: '00:05',
    situation: 'Assistindo a um vídeo curto no celular',
    tensionLevel: 7,
    vocalizeUrge: 5,
    behavior: 'Respirei fundo',
    consequence: 'A tensão baixou aos poucos',
    ...overrides,
  };
}

describe('vídeos externos em Pensamentos e Tensão (DEC-176)', () => {
  it('cria, normaliza, edita e remove externalVideoUrl em Pensamentos e Tensão', async () => {
    const agent = await loginAgent(PATIENT);

    const createdThought = await agent
      .post('/thought-records')
      .send(thoughtBody({ externalVideoUrl: 'https://www.instagram.com/reel/C8xExemplo123/?igsh=rastreio' }));
    expect(createdThought.status).toBe(201);
    expect(createdThought.body.thoughtRecord.externalVideoUrl).toBe('https://www.instagram.com/reel/C8xExemplo123/');

    const clearedThought = await agent
      .patch(`/thought-records/${createdThought.body.thoughtRecord.id}`)
      .send({ externalVideoUrl: null });
    expect(clearedThought.status).toBe(200);
    expect(clearedThought.body.thoughtRecord.externalVideoUrl).toBeNull();

    const createdTension = await agent
      .post('/tension-episodes')
      .send(tensionBody({ externalVideoUrl: 'https://www.tiktok.com/@perfil/video/7390123456789012345?_t=xyz' }));
    expect(createdTension.status).toBe(201);
    expect(createdTension.body.tensionEpisode.externalVideoUrl).toBe(
      'https://www.tiktok.com/@perfil/video/7390123456789012345',
    );

    const updatedTension = await agent
      .patch(`/tension-episodes/${createdTension.body.tensionEpisode.id}`)
      .send({ externalVideoUrl: 'https://vm.tiktok.com/ZMExemplo12/' });
    expect(updatedTension.status).toBe(200);
    expect(updatedTension.body.tensionEpisode.externalVideoUrl).toBe('https://vm.tiktok.com/ZMExemplo12/');
  });

  it('rejeita URL inválida com 400 VALIDATION_ERROR', async () => {
    const agent = await loginAgent(PATIENT);

    const resThought = await agent
      .post('/thought-records')
      .send(thoughtBody({ externalVideoUrl: 'https://site-invalido.test/video' }));
    expect(resThought.status).toBe(400);
    expect(resThought.body.error.code).toBe('VALIDATION_ERROR');
    expect(resThought.body.error.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'externalVideoUrl' })]),
    );

    const resTension = await agent
      .post('/tension-episodes')
      .send(tensionBody({ externalVideoUrl: 'javascript:alert(1)' }));
    expect(resTension.status).toBe(400);
    expect(resTension.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('imutabilidade (regra 2): retorna 409 ao alterar externalVideoUrl depois do dia', async () => {
    const agent = await loginAgent(PATIENT);
    const oldThought = await prisma.thoughtRecord.create({
      data: {
        userId: patientId,
        situationDate: dateOnlyToDate(today()),
        situation: 'Situação antiga',
        automaticThought: 'Pensamento antigo',
        beliefLevel: 5,
        behavior: 'Comportamento',
        consequence: 'Consequência',
        createdAt: yesterday(),
        emotions: { create: [{ emotion: 'TRISTEZA', intensity: 6 }] },
      },
    });
    const oldTension = await prisma.tensionEpisode.create({
      data: {
        userId: patientId,
        episodeDate: dateOnlyToDate(today()),
        situation: 'Situação antiga',
        tensionLevel: 6,
        vocalizeUrge: 4,
        behavior: 'Comportamento',
        consequence: 'Consequência',
        createdAt: yesterday(),
      },
    });

    const patchThought = await agent
      .patch(`/thought-records/${oldThought.id}`)
      .send({ externalVideoUrl: 'https://youtu.be/dQw4w9WgXcQ' });
    expect(patchThought.status).toBe(409);

    const patchTension = await agent
      .patch(`/tension-episodes/${oldTension.id}`)
      .send({ externalVideoUrl: 'https://youtu.be/dQw4w9WgXcQ' });
    expect(patchTension.status).toBe(409);
  });

  it('autorização (regra 1): profissional só lê externalVideoUrl com vínculo ativo e área liberada', async () => {
    const patientAgent = await loginAgent(PATIENT);
    await patientAgent
      .post('/thought-records')
      .send(thoughtBody({ externalVideoUrl: 'https://www.instagram.com/reel/C8xExemplo123/' }));
    await patientAgent
      .post('/tension-episodes')
      .send(tensionBody({ externalVideoUrl: 'https://youtu.be/dQw4w9WgXcQ' }));

    // Vínculo ativo apenas com THOUGHT_RECORDS liberado (sem TENSION_EPISODES).
    await prisma.therapistLink.create({
      data: {
        patientId,
        therapistId,
        method: 'CODE',
        kind: 'PSICOLOGIA',
        sharedAreas: ['THOUGHT_RECORDS'],
      },
    });

    const therapistAgent = await loginAgent(THERAPIST);
    const range = { from: today(), to: today() };

    const allowedThoughts = await therapistAgent
      .get(`/therapist/patients/${patientId}/thought-records`)
      .query(range);
    expect(allowedThoughts.status).toBe(200);
    expect(allowedThoughts.body.thoughtRecords[0].externalVideoUrl).toBe(
      'https://www.instagram.com/reel/C8xExemplo123/',
    );

    // Área TENSION_EPISODES não liberada -> 403.
    const deniedTension = await therapistAgent
      .get(`/therapist/patients/${patientId}/tension-episodes`)
      .query(range);
    expect(deniedTension.status).toBe(403);

    // Outra profissional sem vínculo -> 403.
    const otherTherapistAgent = await loginAgent(OTHER_THERAPIST);
    const deniedNoLink = await otherTherapistAgent
      .get(`/therapist/patients/${patientId}/thought-records`)
      .query(range);
    expect(deniedNoLink.status).toBe(403);

    // Profissional nunca escreve -> 403.
    const deniedWrite = await therapistAgent
      .post(`/therapist/patients/${patientId}/thought-records`)
      .send(thoughtBody({ externalVideoUrl: 'https://youtu.be/dQw4w9WgXcQ' }));
    expect(deniedWrite.status).toBe(403);
  });
});
