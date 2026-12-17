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

// Link de qualquer site e tipo do link (DEC-180, #512). Domínios fictícios ou de exemplo.
describe('link de qualquer site e tipo do link (DEC-180)', () => {
  const NEWS = 'https://noticias.example.com/materia-ficticia?id=7&utm_source=zap&fbclid=abc#topo';
  const NEWS_SAVED = 'https://noticias.example.com/materia-ficticia?id=7';

  it('guarda link de site qualquer, sem rastreio, com o tipo escolhido, nas duas áreas', async () => {
    const agent = await loginAgent(PATIENT);

    const thought = await agent
      .post('/thought-records')
      .send(thoughtBody({ externalVideoUrl: NEWS, externalLinkKind: 'NOTICIA' }));
    expect(thought.status).toBe(201);
    expect(thought.body.thoughtRecord).toMatchObject({ externalVideoUrl: NEWS_SAVED, externalLinkKind: 'NOTICIA' });

    const tension = await agent
      .post('/tension-episodes')
      .send(tensionBody({ externalVideoUrl: 'https://musica.example.com/faixa/1?si=x', externalLinkKind: 'MUSICA' }));
    expect(tension.status).toBe(201);
    expect(tension.body.tensionEpisode).toMatchObject({
      externalVideoUrl: 'https://musica.example.com/faixa/1',
      externalLinkKind: 'MUSICA',
    });

    // Sem tipo, o campo vem null.
    const plain = await agent.post('/thought-records').send(thoughtBody({ externalVideoUrl: NEWS }));
    expect(plain.body.thoughtRecord.externalLinkKind).toBeNull();
  });

  it('na edição troca só o tipo, e apagar o link apaga o tipo', async () => {
    const agent = await loginAgent(PATIENT);
    const created = await agent
      .post('/thought-records')
      .send(thoughtBody({ externalVideoUrl: NEWS, externalLinkKind: 'NOTICIA' }));
    const id = created.body.thoughtRecord.id;

    const onlyKind = await agent.patch(`/thought-records/${id}`).send({ externalLinkKind: 'POST' });
    expect(onlyKind.status).toBe(200);
    expect(onlyKind.body.thoughtRecord).toMatchObject({ externalVideoUrl: NEWS_SAVED, externalLinkKind: 'POST' });

    const otherLink = await agent.patch(`/thought-records/${id}`).send({ externalVideoUrl: 'https://outro.example.com/' });
    expect(otherLink.body.thoughtRecord).toMatchObject({ externalVideoUrl: 'https://outro.example.com/', externalLinkKind: 'POST' });

    const cleared = await agent.patch(`/thought-records/${id}`).send({ externalVideoUrl: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.thoughtRecord).toMatchObject({ externalVideoUrl: null, externalLinkKind: null });

    const tension = await agent
      .post('/tension-episodes')
      .send(tensionBody({ externalVideoUrl: NEWS, externalLinkKind: 'NOTICIA' }));
    const tensionCleared = await agent
      .patch(`/tension-episodes/${tension.body.tensionEpisode.id}`)
      .send({ externalLinkKind: null });
    expect(tensionCleared.body.tensionEpisode).toMatchObject({ externalVideoUrl: NEWS_SAVED, externalLinkKind: null });
  });

  it('tipo sem link, tipo fora da lista e link de rede local são 400, e nada é gravado', async () => {
    const agent = await loginAgent(PATIENT);

    const kindAlone = await agent.post('/thought-records').send(thoughtBody({ externalLinkKind: 'NOTICIA' }));
    expect(kindAlone.status).toBe(400);
    expect(kindAlone.body.error.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'externalLinkKind' })]),
    );
    const unknownKind = await agent
      .post('/tension-episodes')
      .send(tensionBody({ externalVideoUrl: NEWS, externalLinkKind: 'FOFOCA' }));
    expect(unknownKind.status).toBe(400);
    const localLink = await agent
      .post('/thought-records')
      .send(thoughtBody({ externalVideoUrl: 'https://192.168.0.10/painel' }));
    expect(localLink.status).toBe(400);
    expect(await prisma.thoughtRecord.count()).toBe(0);
    expect(await prisma.tensionEpisode.count()).toBe(0);

    const noLink = await agent.post('/tension-episodes').send(tensionBody());
    const kindOnEmpty = await agent
      .patch(`/tension-episodes/${noLink.body.tensionEpisode.id}`)
      .send({ externalLinkKind: 'POST' });
    expect(kindOnEmpty.status).toBe(400);
    expect(kindOnEmpty.body.error.code).toBe('LINK_KIND_WITHOUT_LINK');
    expect((await prisma.tensionEpisode.findUniqueOrThrow({ where: { id: noLink.body.tensionEpisode.id } })).externalLinkKind).toBeNull();
  });

  it('edições ao mesmo tempo (apagar o link e escolher o tipo) nunca dão 500', async () => {
    const agent = await loginAgent(PATIENT);
    for (let round = 0; round < 5; round += 1) {
      const created = await agent
        .post('/thought-records')
        .send(thoughtBody({ externalVideoUrl: NEWS, externalLinkKind: 'NOTICIA' }));
      const id = created.body.thoughtRecord.id;
      const [clear, kind] = await Promise.all([
        agent.patch(`/thought-records/${id}`).send({ externalVideoUrl: null }),
        agent.patch(`/thought-records/${id}`).send({ externalLinkKind: 'POST' }),
      ]);
      expect(clear.status).toBe(200);
      expect([200, 400]).toContain(kind.status);
      const saved = await prisma.thoughtRecord.findUniqueOrThrow({ where: { id } });
      expect(saved.externalLinkKind === null || saved.externalVideoUrl !== null).toBe(true);
    }
  });

  it('o banco recusa tipo sem link (CHECK)', async () => {
    await expect(
      prisma.thoughtRecord.create({
        data: {
          userId: patientId,
          situationDate: dateOnlyToDate(today()),
          situation: 'Situação',
          automaticThought: 'Pensamento',
          beliefLevel: 5,
          behavior: 'Comportamento',
          consequence: 'Consequência',
          externalLinkKind: 'NOTICIA',
        },
      }),
    ).rejects.toThrow();
  });

  it('imutabilidade (regra 2): trocar o tipo depois do dia é 409', async () => {
    const agent = await loginAgent(PATIENT);
    const old = await prisma.tensionEpisode.create({
      data: {
        userId: patientId,
        episodeDate: dateOnlyToDate(today()),
        situation: 'Situação antiga',
        externalVideoUrl: NEWS_SAVED,
        externalLinkKind: 'NOTICIA',
        tensionLevel: 6,
        vocalizeUrge: 4,
        behavior: 'Comportamento',
        consequence: 'Consequência',
        createdAt: yesterday(),
      },
    });
    const res = await agent.patch(`/tension-episodes/${old.id}`).send({ externalLinkKind: 'POST' });
    expect(res.status).toBe(409);
    expect((await prisma.tensionEpisode.findUniqueOrThrow({ where: { id: old.id } })).externalLinkKind).toBe('NOTICIA');
  });

  it('autorização (regra 1): a profissional lê link e tipo só com vínculo e área, e não altera', async () => {
    const patientAgent = await loginAgent(PATIENT);
    const created = await patientAgent
      .post('/thought-records')
      .send(thoughtBody({ externalVideoUrl: NEWS, externalLinkKind: 'NOTICIA' }));
    await prisma.therapistLink.create({
      data: { patientId, therapistId, method: 'CODE', kind: 'PSICOLOGIA', sharedAreas: ['THOUGHT_RECORDS'] },
    });
    const range = { from: today(), to: today() };

    const therapistAgent = await loginAgent(THERAPIST);
    const allowed = await therapistAgent.get(`/therapist/patients/${patientId}/thought-records`).query(range);
    expect(allowed.status).toBe(200);
    expect(allowed.body.thoughtRecords[0]).toMatchObject({ externalVideoUrl: NEWS_SAVED, externalLinkKind: 'NOTICIA' });

    const otherAgent = await loginAgent(OTHER_THERAPIST);
    const denied = await otherAgent.get(`/therapist/patients/${patientId}/thought-records`).query(range);
    expect(denied.status).toBe(403);

    const write = await therapistAgent
      .patch(`/therapist/patients/${patientId}/thought-records/${created.body.thoughtRecord.id}`)
      .send({ externalLinkKind: 'POST' });
    expect(write.status).toBe(403);
    const ownRoute = await therapistAgent
      .patch(`/thought-records/${created.body.thoughtRecord.id}`)
      .send({ externalLinkKind: 'POST' });
    expect(ownRoute.status).toBe(403);
    expect((await prisma.thoughtRecord.findUniqueOrThrow({ where: { id: created.body.thoughtRecord.id } })).externalLinkKind).toBe('NOTICIA');
  });
});

describe('aviso de conteúdo sensível no link (DEC-181)', () => {
  const LINK = 'https://noticias.example.com/materia-ficticia';

  it('guarda aviso e motivo nas duas áreas; motivo em branco vira null', async () => {
    const agent = await loginAgent(PATIENT);

    const thought = await agent.post('/thought-records').send(
      thoughtBody({ externalVideoUrl: LINK, externalLinkSensitive: true, externalLinkSensitiveReason: '  Morte ou luto  ' }),
    );
    expect(thought.status).toBe(201);
    expect(thought.body.thoughtRecord).toMatchObject({
      externalLinkSensitive: true,
      externalLinkSensitiveReason: 'Morte ou luto',
    });

    const tension = await agent
      .post('/tension-episodes')
      .send(tensionBody({ externalVideoUrl: LINK, externalLinkSensitive: true, externalLinkSensitiveReason: '   ' }));
    expect(tension.status).toBe(201);
    expect(tension.body.tensionEpisode).toMatchObject({ externalLinkSensitive: true, externalLinkSensitiveReason: null });

    const plain = await agent.post('/thought-records').send(thoughtBody({ externalVideoUrl: LINK }));
    expect(plain.body.thoughtRecord).toMatchObject({ externalLinkSensitive: false, externalLinkSensitiveReason: null });
  });

  it('na edição: liga, troca o motivo, desliga (apaga o motivo) e apagar o link apaga tudo', async () => {
    const agent = await loginAgent(PATIENT);
    const created = await agent.post('/tension-episodes').send(tensionBody({ externalVideoUrl: LINK }));
    const id = created.body.tensionEpisode.id;

    const on = await agent
      .patch(`/tension-episodes/${id}`)
      .send({ externalLinkSensitive: true, externalLinkSensitiveReason: 'Violência' });
    expect(on.status).toBe(200);
    expect(on.body.tensionEpisode).toMatchObject({ externalLinkSensitive: true, externalLinkSensitiveReason: 'Violência' });

    const reason = await agent.patch(`/tension-episodes/${id}`).send({ externalLinkSensitiveReason: 'Cena forte' });
    expect(reason.body.tensionEpisode.externalLinkSensitiveReason).toBe('Cena forte');

    const off = await agent.patch(`/tension-episodes/${id}`).send({ externalLinkSensitive: false });
    expect(off.body.tensionEpisode).toMatchObject({ externalLinkSensitive: false, externalLinkSensitiveReason: null });

    await agent.patch(`/tension-episodes/${id}`).send({ externalLinkSensitive: true, externalLinkSensitiveReason: 'Luto' });
    const cleared = await agent.patch(`/tension-episodes/${id}`).send({ externalVideoUrl: null });
    expect(cleared.body.tensionEpisode).toMatchObject({
      externalVideoUrl: null,
      externalLinkSensitive: false,
      externalLinkSensitiveReason: null,
    });
  });

  it('aviso sem link, motivo sem aviso e motivo longo são 400, e nada é gravado', async () => {
    const agent = await loginAgent(PATIENT);

    const noLink = await agent.post('/thought-records').send(thoughtBody({ externalLinkSensitive: true }));
    expect(noLink.status).toBe(400);
    expect(noLink.body.error.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'externalLinkSensitive' })]),
    );
    const reasonAlone = await agent
      .post('/thought-records')
      .send(thoughtBody({ externalVideoUrl: LINK, externalLinkSensitiveReason: 'Violência' }));
    expect(reasonAlone.status).toBe(400);
    const tooLong = await agent.post('/tension-episodes').send(
      tensionBody({ externalVideoUrl: LINK, externalLinkSensitive: true, externalLinkSensitiveReason: 'a'.repeat(101) }),
    );
    expect(tooLong.status).toBe(400);
    const notBoolean = await agent
      .post('/tension-episodes')
      .send(tensionBody({ externalVideoUrl: LINK, externalLinkSensitive: 'sim' }));
    expect(notBoolean.status).toBe(400);
    expect(await prisma.thoughtRecord.count()).toBe(0);
    expect(await prisma.tensionEpisode.count()).toBe(0);

    const empty = await agent.post('/thought-records').send(thoughtBody());
    const onEmpty = await agent.patch(`/thought-records/${empty.body.thoughtRecord.id}`).send({ externalLinkSensitive: true });
    expect(onEmpty.status).toBe(400);
    expect(onEmpty.body.error.code).toBe('SENSITIVE_WITHOUT_LINK');
    const withLink = await agent.post('/thought-records').send(thoughtBody({ externalVideoUrl: LINK }));
    const reasonNoWarning = await agent
      .patch(`/thought-records/${withLink.body.thoughtRecord.id}`)
      .send({ externalLinkSensitiveReason: 'Violência' });
    expect(reasonNoWarning.status).toBe(400);
    expect(reasonNoWarning.body.error.code).toBe('SENSITIVE_REASON_WITHOUT_WARNING');
  });

  it('edições ao mesmo tempo (apagar o link ou tirar o aviso e trocar o motivo) nunca dão 500', async () => {
    const agent = await loginAgent(PATIENT);
    for (let round = 0; round < 4; round += 1) {
      const created = await agent.post('/thought-records').send(
        thoughtBody({ externalVideoUrl: LINK, externalLinkSensitive: true, externalLinkSensitiveReason: 'Luto' }),
      );
      const id = created.body.thoughtRecord.id;
      const undo = round % 2 === 0 ? { externalVideoUrl: null } : { externalLinkSensitive: false };
      const [first, second] = await Promise.all([
        agent.patch(`/thought-records/${id}`).send(undo),
        agent.patch(`/thought-records/${id}`).send({ externalLinkSensitiveReason: 'Violência' }),
      ]);
      expect(first.status).toBe(200);
      expect([200, 400]).toContain(second.status);
      const saved = await prisma.thoughtRecord.findUniqueOrThrow({ where: { id } });
      expect(saved.externalLinkSensitiveReason === null || saved.externalLinkSensitive).toBe(true);
      expect(!saved.externalLinkSensitive || saved.externalVideoUrl !== null).toBe(true);
    }
  });

  it('edições ao mesmo tempo começando sem aviso (ligar ou escrever o motivo contra apagar ou desligar) nunca dão 500', async () => {
    const agent = await loginAgent(PATIENT);
    for (let round = 0; round < 6; round += 1) {
      const startWarned = round % 2 === 1;
      const created = await agent.post('/tension-episodes').send(
        tensionBody({ externalVideoUrl: LINK, ...(startWarned ? { externalLinkSensitive: true } : {}) }),
      );
      const id = created.body.tensionEpisode.id;
      const add = startWarned ? { externalLinkSensitiveReason: 'Violência' } : { externalLinkSensitive: true, externalLinkKind: 'POST' };
      const undo = round % 3 === 0 ? { externalVideoUrl: null } : { externalLinkSensitive: false };
      const [first, second] = await Promise.all([
        agent.patch(`/tension-episodes/${id}`).send(add),
        agent.patch(`/tension-episodes/${id}`).send(undo),
      ]);
      expect([200, 400]).toContain(first.status);
      expect(second.status).toBe(200);
      const saved = await prisma.tensionEpisode.findUniqueOrThrow({ where: { id } });
      expect(saved.externalLinkSensitiveReason === null || saved.externalLinkSensitive).toBe(true);
      expect(!saved.externalLinkSensitive || saved.externalVideoUrl !== null).toBe(true);
    }
  });

  it('o banco recusa aviso sem link e motivo sem aviso (CHECK)', async () => {
    const row = {
      userId: patientId,
      situationDate: dateOnlyToDate(today()),
      situation: 'Situação',
      automaticThought: 'Pensamento',
      beliefLevel: 5,
      behavior: 'Comportamento',
      consequence: 'Consequência',
    };
    await expect(prisma.thoughtRecord.create({ data: { ...row, externalLinkSensitive: true } })).rejects.toThrow();
    await expect(
      prisma.thoughtRecord.create({ data: { ...row, externalVideoUrl: LINK, externalLinkSensitiveReason: 'Luto' } }),
    ).rejects.toThrow();
    await expect(
      prisma.thoughtRecord.create({
        data: { ...row, externalVideoUrl: LINK, externalLinkSensitive: true, externalLinkSensitiveReason: 'a'.repeat(101) },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.thoughtRecord.create({
        data: { ...row, externalVideoUrl: LINK, externalLinkSensitive: true, externalLinkSensitiveReason: 'Luto' },
      }),
    ).resolves.toBeTruthy();
  });

  it('imutabilidade (regra 2): mudar o aviso depois do dia é 409', async () => {
    const agent = await loginAgent(PATIENT);
    const old = await prisma.tensionEpisode.create({
      data: {
        userId: patientId,
        episodeDate: dateOnlyToDate(today()),
        situation: 'Situação antiga',
        externalVideoUrl: LINK,
        externalLinkSensitive: true,
        externalLinkSensitiveReason: 'Luto',
        tensionLevel: 6,
        vocalizeUrge: 4,
        behavior: 'Comportamento',
        consequence: 'Consequência',
        createdAt: yesterday(),
      },
    });
    const res = await agent.patch(`/tension-episodes/${old.id}`).send({ externalLinkSensitive: false });
    expect(res.status).toBe(409);
    const saved = await prisma.tensionEpisode.findUniqueOrThrow({ where: { id: old.id } });
    expect(saved).toMatchObject({ externalLinkSensitive: true, externalLinkSensitiveReason: 'Luto' });
  });

  it('autorização (regra 1): a profissional lê aviso e motivo só com vínculo e área, e não altera', async () => {
    const patientAgent = await loginAgent(PATIENT);
    const created = await patientAgent
      .post('/tension-episodes')
      .send(tensionBody({ externalVideoUrl: LINK, externalLinkSensitive: true, externalLinkSensitiveReason: 'Luto' }));
    const link = await prisma.therapistLink.create({
      data: { patientId, therapistId, method: 'CODE', kind: 'PSICOLOGIA', sharedAreas: ['TENSION_EPISODES'] },
    });
    const range = { from: today(), to: today() };

    const therapistAgent = await loginAgent(THERAPIST);
    const allowed = await therapistAgent.get(`/therapist/patients/${patientId}/tension-episodes`).query(range);
    expect(allowed.status).toBe(200);
    expect(allowed.body.tensionEpisodes[0]).toMatchObject({ externalLinkSensitive: true, externalLinkSensitiveReason: 'Luto' });

    // Área desmarcada pelo paciente fecha na hora.
    await prisma.therapistLink.update({ where: { id: link.id }, data: { sharedAreas: ['THOUGHT_RECORDS'] } });
    const closed = await therapistAgent.get(`/therapist/patients/${patientId}/tension-episodes`).query(range);
    expect(closed.status).toBe(403);

    const otherAgent = await loginAgent(OTHER_THERAPIST);
    const denied = await otherAgent.get(`/therapist/patients/${patientId}/tension-episodes`).query(range);
    expect(denied.status).toBe(403);

    const write = await therapistAgent
      .patch(`/tension-episodes/${created.body.tensionEpisode.id}`)
      .send({ externalLinkSensitive: false });
    expect(write.status).toBe(403);
    const saved = await prisma.tensionEpisode.findUniqueOrThrow({ where: { id: created.body.tensionEpisode.id } });
    expect(saved).toMatchObject({ externalLinkSensitive: true, externalLinkSensitiveReason: 'Luto' });
  });
});
