import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { createLinkData } from '../../lib/record-external-links.js';
import { createConfirmedUser, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';

// Até 3 links por registro em Pensamentos e Tensão (DEC-185, #523), cada um com tipo e aviso próprios.
// Dados fictícios (regra 5 do AGENTS.md): só domínios de exemplo.
const PASSWORD = 'senha-ficticia-123';
const PATIENT = 'paciente@faisca.test';
const THERAPIST = 'psicologa@faisca.test';
const OTHER_THERAPIST = 'outra-psicologa@faisca.test';
const OTHER_PATIENT = 'outro-paciente@faisca.test';

const VIDEO = 'https://youtu.be/dQw4w9WgXcQ';
const VIDEO_SAVED = VIDEO;
const NEWS = 'https://noticias.example.com/materia-ficticia';
const POST = 'https://social.example.com/post/123';

let app: ReturnType<typeof createApp>;
let patientId: string;
let therapistId: string;

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer() });
  patientId = (await createConfirmedUser({ email: PATIENT })).id;
  therapistId = (await createConfirmedUser({ email: THERAPIST, patient: false, therapist: true })).id;
  await createConfirmedUser({ email: OTHER_THERAPIST, patient: false, therapist: true });
  await createConfirmedUser({ email: OTHER_PATIENT });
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
    situation: 'Vi um vídeo e depois a notícia',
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
    situation: 'Assistindo a vídeos no celular',
    tensionLevel: 7,
    vocalizeUrge: 5,
    behavior: 'Respirei fundo',
    consequence: 'A tensão baixou aos poucos',
    ...overrides,
  };
}

const threeLinks = [
  { url: VIDEO, kind: 'VIDEO' },
  { url: `${NEWS}?utm_source=app`, kind: 'NOTICIA', sensitive: true, sensitiveReason: ' Morte ou luto ' },
  { url: POST },
];

const threeSaved = [
  { url: VIDEO_SAVED, kind: 'VIDEO', sensitive: false, sensitiveReason: null },
  { url: NEWS, kind: 'NOTICIA', sensitive: true, sensitiveReason: 'Morte ou luto' },
  { url: POST, kind: null, sensitive: false, sensitiveReason: null },
];

function linksOf(where: { thoughtRecordId: string } | { tensionEpisodeId: string }) {
  return prisma.recordExternalLink.findMany({ where, orderBy: { position: 'asc' } });
}

describe('até 3 links por registro (DEC-185)', () => {
  it('cria com 3 links nas duas áreas, na ordem, e espelha o primeiro nos campos de um link só', async () => {
    const agent = await loginAgent(PATIENT);

    const thought = await agent.post('/thought-records').send(thoughtBody({ externalLinks: threeLinks }));
    expect(thought.status).toBe(201);
    expect(thought.body.thoughtRecord.externalLinks).toEqual(threeSaved);
    expect(thought.body.thoughtRecord).toMatchObject({
      externalVideoUrl: VIDEO_SAVED,
      externalLinkKind: 'VIDEO',
      externalLinkSensitive: false,
      externalLinkSensitiveReason: null,
    });
    const rows = await linksOf({ thoughtRecordId: thought.body.thoughtRecord.id });
    expect(rows.map((row) => row.position)).toEqual([0, 1, 2]);
    // As colunas antigas espelham o primeiro link, para a API antiga (deploy ou volta de versão).
    const saved = await prisma.thoughtRecord.findUniqueOrThrow({ where: { id: thought.body.thoughtRecord.id } });
    expect(saved).toMatchObject({ externalVideoUrl: VIDEO_SAVED, externalLinkKind: 'VIDEO', externalLinkSensitive: false });

    const tension = await agent.post('/tension-episodes').send(tensionBody({ externalLinks: threeLinks }));
    expect(tension.status).toBe(201);
    expect(tension.body.tensionEpisode.externalLinks).toEqual(threeSaved);

    const list = await agent.get('/tension-episodes').query({ from: today(), to: today() });
    expect(list.body.tensionEpisodes[0].externalLinks).toEqual(threeSaved);
    const one = await agent.get(`/thought-records/${thought.body.thoughtRecord.id}`);
    expect(one.body.thoughtRecord.externalLinks).toEqual(threeSaved);
  });

  it('recusa mais de 3, link repetido, motivo sem aviso e lista junto do formato de um link só, sem gravar', async () => {
    const agent = await loginAgent(PATIENT);
    const four = [...threeLinks, { url: 'https://example.com/quarto' }];

    const tooMany = await agent.post('/thought-records').send(thoughtBody({ externalLinks: four }));
    expect(tooMany.status).toBe(400);

    const repeated = await agent
      .post('/tension-episodes')
      .send(tensionBody({ externalLinks: [{ url: NEWS }, { url: `${NEWS}?fbclid=abc` }] }));
    expect(repeated.status).toBe(400);
    expect(repeated.body.error.issues).toContainEqual({ path: 'externalLinks.1.url', message: 'Esse link já está no registro.' });

    const reason = await agent
      .post('/tension-episodes')
      .send(tensionBody({ externalLinks: [{ url: NEWS, sensitiveReason: 'Violência' }] }));
    expect(reason.status).toBe(400);

    const mixed = await agent
      .post('/thought-records')
      .send(thoughtBody({ externalLinks: [{ url: NEWS }], externalVideoUrl: POST }));
    expect(mixed.status).toBe(400);
    expect(mixed.body.error.issues).toContainEqual({ path: 'externalLinks', message: 'Mande os links só na lista de links.' });

    expect(await prisma.thoughtRecord.count()).toBe(0);
    expect(await prisma.tensionEpisode.count()).toBe(0);
    expect(await prisma.recordExternalLink.count()).toBe(0);
  });

  it('na edição, a lista substitui a guardada inteira; [] apaga todos', async () => {
    const agent = await loginAgent(PATIENT);
    const created = await agent.post('/tension-episodes').send(tensionBody({ externalLinks: threeLinks }));
    const id = created.body.tensionEpisode.id;
    const before = created.body.tensionEpisode.updatedAt;

    const reordered = await agent
      .patch(`/tension-episodes/${id}`)
      .send({ externalLinks: [{ url: POST, kind: 'POST' }, { url: VIDEO, kind: 'VIDEO' }] });
    expect(reordered.status).toBe(200);
    expect(reordered.body.tensionEpisode.externalLinks).toEqual([
      { url: POST, kind: 'POST', sensitive: false, sensitiveReason: null },
      { url: VIDEO_SAVED, kind: 'VIDEO', sensitive: false, sensitiveReason: null },
    ]);
    // Mudar só os links também conta como alteração do registro (marca de leitura, DEC-057).
    expect(reordered.body.tensionEpisode.updatedAt > before).toBe(true);

    const cleared = await agent.patch(`/tension-episodes/${id}`).send({ externalLinks: [] });
    expect(cleared.status).toBe(200);
    expect(cleared.body.tensionEpisode.externalLinks).toEqual([]);
    expect(cleared.body.tensionEpisode.externalVideoUrl).toBeNull();
    expect(await linksOf({ tensionEpisodeId: id })).toEqual([]);

    // Editar outro campo não mexe nos links.
    await agent.patch(`/tension-episodes/${id}`).send({ externalLinks: [{ url: NEWS }] });
    const other = await agent.patch(`/tension-episodes/${id}`).send({ situation: 'Outra situação fictícia' });
    expect(other.body.tensionEpisode.externalLinks).toEqual([
      { url: NEWS, kind: null, sensitive: false, sensitiveReason: null },
    ]);
  });

  it('app ainda não atualizado: o formato de um link só muda só o primeiro e mantém os outros', async () => {
    const agent = await loginAgent(PATIENT);
    const created = await agent.post('/thought-records').send(thoughtBody({ externalLinks: threeLinks }));
    const id = created.body.thoughtRecord.id;

    const warned = await agent
      .patch(`/thought-records/${id}`)
      .send({ externalLinkSensitive: true, externalLinkSensitiveReason: 'Cena forte' });
    expect(warned.status).toBe(200);
    expect(warned.body.thoughtRecord.externalLinks).toEqual([
      { ...threeSaved[0], sensitive: true, sensitiveReason: 'Cena forte' },
      threeSaved[1],
      threeSaved[2],
    ]);

    const repeated = await agent.patch(`/thought-records/${id}`).send({ externalVideoUrl: NEWS });
    expect(repeated.status).toBe(400);
    expect(repeated.body.error.code).toBe('EXTERNAL_LINK_DUPLICATE');

    // Apagar "o link" apaga o primeiro e sobe os outros.
    const removed = await agent.patch(`/thought-records/${id}`).send({ externalVideoUrl: null });
    expect(removed.status).toBe(200);
    expect(removed.body.thoughtRecord.externalLinks).toEqual([threeSaved[1], threeSaved[2]]);
    expect((await linksOf({ thoughtRecordId: id })).map((row) => row.position)).toEqual([0, 1]);

    // Criação no formato antigo vira uma lista de um.
    const single = await agent
      .post('/tension-episodes')
      .send(tensionBody({ externalVideoUrl: NEWS, externalLinkKind: 'NOTICIA' }));
    expect(single.status).toBe(201);
    expect(single.body.tensionEpisode.externalLinks).toEqual([
      { url: NEWS, kind: 'NOTICIA', sensitive: false, sensitiveReason: null },
    ]);
  });

  it('link ainda só nas colunas antigas aparece na lista e passa para a tabela na primeira edição', async () => {
    const agent = await loginAgent(PATIENT);
    const legacy = await prisma.tensionEpisode.create({
      data: {
        userId: patientId,
        episodeDate: dateOnlyToDate(today()),
        situation: 'Gravado bem na hora da troca',
        externalVideoUrl: NEWS,
        externalLinkKind: 'NOTICIA',
        externalLinkSensitive: true,
        externalLinkSensitiveReason: 'Luto',
        tensionLevel: 6,
        vocalizeUrge: 4,
        behavior: 'Comportamento',
        consequence: 'Consequência',
      },
    });

    const read = await agent.get(`/tension-episodes/${legacy.id}`);
    expect(read.body.tensionEpisode.externalLinks).toEqual([
      { url: NEWS, kind: 'NOTICIA', sensitive: true, sensitiveReason: 'Luto' },
    ]);

    const added = await agent.patch(`/tension-episodes/${legacy.id}`).send({ externalLinkKind: 'POST' });
    expect(added.status).toBe(200);
    expect(added.body.tensionEpisode.externalLinks).toEqual([
      { url: NEWS, kind: 'POST', sensitive: true, sensitiveReason: 'Luto' },
    ]);
    const saved = await prisma.tensionEpisode.findUniqueOrThrow({ where: { id: legacy.id } });
    expect(saved).toMatchObject({
      externalVideoUrl: NEWS,
      externalLinkKind: 'POST',
      externalLinkSensitive: true,
      externalLinkSensitiveReason: 'Luto',
    });
    expect(await linksOf({ tensionEpisodeId: legacy.id })).toHaveLength(1);
  });

  it('API antiga mudou o link durante o deploy: a mudança vale para o primeiro, e a próxima edição a guarda', async () => {
    const agent = await loginAgent(PATIENT);
    const created = await agent.post('/tension-episodes').send(tensionBody({ externalLinks: threeLinks }));
    const id = created.body.tensionEpisode.id;

    // A API antiga só conhece as colunas antigas: liga o aviso do "link" (o primeiro).
    await prisma.tensionEpisode.update({
      where: { id },
      data: { externalLinkSensitive: true, externalLinkSensitiveReason: 'Cena forte' },
    });
    const warned = await agent.get(`/tension-episodes/${id}`);
    expect(warned.body.tensionEpisode.externalLinks).toEqual([
      { ...threeSaved[0], sensitive: true, sensitiveReason: 'Cena forte' },
      threeSaved[1],
      threeSaved[2],
    ]);

    // Apagar o "link" pela API antiga apaga o primeiro, e a profissional não o vê mais.
    await prisma.tensionEpisode.update({
      where: { id },
      data: { externalVideoUrl: null, externalLinkKind: null, externalLinkSensitive: false, externalLinkSensitiveReason: null },
    });
    const removed = await agent.get(`/tension-episodes/${id}`);
    expect(removed.body.tensionEpisode.externalLinks).toEqual([threeSaved[1], threeSaved[2]]);

    // A próxima edição pela API nova grava a lista que a pessoa estava vendo.
    const edited = await agent.patch(`/tension-episodes/${id}`).send({ situation: 'Outra situação fictícia' });
    expect(edited.body.tensionEpisode.externalLinks).toEqual([threeSaved[1], threeSaved[2]]);
    const kind = await agent.patch(`/tension-episodes/${id}`).send({ externalLinkKind: 'OUTRO' });
    expect(kind.body.tensionEpisode.externalLinks).toEqual([{ ...threeSaved[1], kind: 'OUTRO' }, threeSaved[2]]);
    expect((await linksOf({ tensionEpisodeId: id })).map((row) => row.url)).toEqual([NEWS, POST]);
    const saved = await prisma.tensionEpisode.findUniqueOrThrow({ where: { id } });
    expect(saved).toMatchObject({ externalVideoUrl: NEWS, externalLinkKind: 'OUTRO', externalLinkSensitive: true });
  });

  it('autorização (regra 1): outro paciente não troca nem apaga os links de quem é dono', async () => {
    const owner = await loginAgent(PATIENT);
    const created = await owner.post('/thought-records').send(thoughtBody({ externalLinks: threeLinks }));
    const id = created.body.thoughtRecord.id;

    const other = await loginAgent(OTHER_PATIENT);
    const cleared = await other.patch(`/thought-records/${id}`).send({ externalLinks: [] });
    expect(cleared.status).toBe(403);
    const single = await other.patch(`/thought-records/${id}`).send({ externalVideoUrl: null });
    expect(single.status).toBe(403);
    expect(await linksOf({ thoughtRecordId: id })).toHaveLength(3);
  });

  it('edições ao mesmo tempo nunca dão 500 e terminam com uma das listas inteiras', async () => {
    const agent = await loginAgent(PATIENT);
    const listA = [{ url: VIDEO }, { url: NEWS }];
    const listB = [{ url: POST }];
    for (let round = 0; round < 5; round += 1) {
      const created = await agent.post('/thought-records').send(thoughtBody({ externalLinks: threeLinks }));
      const id = created.body.thoughtRecord.id;
      const [first, second, third] = await Promise.all([
        agent.patch(`/thought-records/${id}`).send({ externalLinks: listA }),
        agent.patch(`/thought-records/${id}`).send({ externalLinks: listB }),
        agent.patch(`/thought-records/${id}`).send({ externalVideoUrl: null }),
      ]);
      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(third.status).toBe(200);
      const urls = (await linksOf({ thoughtRecordId: id })).map((row) => row.url);
      expect([[VIDEO_SAVED, NEWS], [NEWS], [POST], []]).toContainEqual(urls);
    }
  });

  it('imutabilidade (regra 2): mudar os links depois do dia é 409 e nada muda', async () => {
    const agent = await loginAgent(PATIENT);
    const old = await prisma.thoughtRecord.create({
      data: {
        userId: patientId,
        situationDate: dateOnlyToDate(today()),
        situation: 'Situação antiga',
        automaticThought: 'Pensamento',
        beliefLevel: 5,
        behavior: 'Comportamento',
        consequence: 'Consequência',
        createdAt: yesterday(),
        ...createLinkData([{ url: NEWS, kind: null, sensitive: false, sensitiveReason: null }]),
      },
    });

    const res = await agent.patch(`/thought-records/${old.id}`).send({ externalLinks: [{ url: POST }] });
    expect(res.status).toBe(409);
    expect((await linksOf({ thoughtRecordId: old.id })).map((row) => row.url)).toEqual([NEWS]);
  });

  it('autorização (regra 1): a profissional lê os links só com vínculo e área, e não altera', async () => {
    const patientAgent = await loginAgent(PATIENT);
    const created = await patientAgent.post('/tension-episodes').send(tensionBody({ externalLinks: threeLinks }));
    const id = created.body.tensionEpisode.id;
    const link = await prisma.therapistLink.create({
      data: { patientId, therapistId, method: 'CODE', kind: 'PSICOLOGIA', sharedAreas: ['TENSION_EPISODES'] },
    });
    const range = { from: today(), to: today() };

    const therapistAgent = await loginAgent(THERAPIST);
    const allowed = await therapistAgent.get(`/therapist/patients/${patientId}/tension-episodes`).query(range);
    expect(allowed.status).toBe(200);
    expect(allowed.body.tensionEpisodes[0].externalLinks).toEqual(threeSaved);

    const otherAgent = await loginAgent(OTHER_THERAPIST);
    const denied = await otherAgent.get(`/therapist/patients/${patientId}/tension-episodes`).query(range);
    expect(denied.status).toBe(403);

    const write = await therapistAgent
      .patch(`/therapist/patients/${patientId}/tension-episodes/${id}`)
      .send({ externalLinks: [] });
    expect(write.status).toBe(403);
    const ownRoute = await therapistAgent.patch(`/tension-episodes/${id}`).send({ externalLinks: [] });
    expect(ownRoute.status).toBe(403);
    expect(await linksOf({ tensionEpisodeId: id })).toHaveLength(3);

    // Área desmarcada pelo paciente fecha na hora.
    await prisma.therapistLink.update({ where: { id: link.id }, data: { sharedAreas: ['THOUGHT_RECORDS'] } });
    const closed = await therapistAgent.get(`/therapist/patients/${patientId}/tension-episodes`).query(range);
    expect(closed.status).toBe(403);
  });

  it('o banco recusa quarto link, link repetido, link sem dono, sem https e motivo sem aviso, e apaga junto com o registro', async () => {
    const agent = await loginAgent(PATIENT);
    const created = await agent.post('/thought-records').send(thoughtBody({ externalLinks: threeLinks }));
    const thoughtRecordId = created.body.thoughtRecord.id;

    await expect(prisma.recordExternalLink.create({ data: { thoughtRecordId, position: 3, url: 'https://example.com/4' } })).rejects.toThrow();
    await prisma.recordExternalLink.deleteMany({ where: { thoughtRecordId, position: 2 } });
    await expect(prisma.recordExternalLink.create({ data: { thoughtRecordId, position: 2, url: NEWS } })).rejects.toThrow();
    await expect(prisma.recordExternalLink.create({ data: { position: 0, url: NEWS } })).rejects.toThrow();
    for (const url of ['javascript:alert(1)', 'http://example.com/', '', `https://example.com/${'a'.repeat(490)}`]) {
      await expect(prisma.recordExternalLink.create({ data: { thoughtRecordId, position: 2, url } })).rejects.toThrow();
    }
    await expect(
      prisma.recordExternalLink.create({ data: { thoughtRecordId, position: 2, url: POST, sensitiveReason: 'Luto' } }),
    ).rejects.toThrow();
    await expect(
      prisma.recordExternalLink.create({
        data: { thoughtRecordId, position: 2, url: POST, sensitive: true, sensitiveReason: 'a'.repeat(101) },
      }),
    ).rejects.toThrow();

    const removed = await agent.delete(`/thought-records/${thoughtRecordId}`);
    expect(removed.status).toBe(204);
    expect(await prisma.recordExternalLink.count()).toBe(0);
  });
});
