import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';

// Mural da equipe do Faísca (DEC-155, #183/#400). Dados 100% fictícios (regra 5).
const PASSWORD = 'senha-ficticia-123';
const PATIENT = 'paciente@faisca.test';
const PSYCHOLOGIST = 'psicologa@faisca.test';
const PSYCHIATRIST = 'psiquiatra@faisca.test';
const TEAM = 'equipe@faisca.test';
const TEAM_NO_2FA = 'equipe-sem-2fa@faisca.test';
const FAKE_UUID = '00000000-0000-4000-8000-000000000001';

let app: ReturnType<typeof createApp>;
let patientId: string;
let psychologistId: string;
let psychiatristId: string;
let teamId: string;

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer() });
  patientId = (await createConfirmedUser({ name: 'Paula Fictícia', email: PATIENT })).id;
  psychologistId = (
    await createConfirmedUser({
      name: 'Tereza Fictícia',
      email: PSYCHOLOGIST,
      patient: false,
      therapist: true,
      professionalKind: 'PSICOLOGIA',
    })
  ).id;
  psychiatristId = (
    await createConfirmedUser({
      name: 'Helena Fictícia',
      email: PSYCHIATRIST,
      patient: false,
      therapist: true,
      professionalKind: 'PSIQUIATRIA',
    })
  ).id;
  teamId = (await createConfirmedUser({ name: 'Equipe Fictícia', email: TEAM })).id;
  await createConfirmedUser({ name: 'Equipe Sem 2FA', email: TEAM_NO_2FA });
  await createTestLink({ patientId, therapistId: psychologistId, method: 'CODE' });
});

async function loginAgent(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

async function loginTeamWith2FA(mode: 'email' | 'totp' = 'email') {
  const agent = await loginAgent(TEAM);
  await prisma.user.update({
    where: { id: teamId },
    data: mode === 'email' ? { twoFactorEmail: true } : { totpEnabledAt: new Date() },
  });
  return agent;
}

describe('autorização (regra 1)', () => {
  it('sem sessão: 401 em todas as rotas do mural da equipe', async () => {
    expect((await request(app).get('/team/notices')).status).toBe(401);
    expect((await request(app).post('/team/notices').send({ body: 'Aviso' })).status).toBe(401);
    expect((await request(app).patch(`/team/notices/${FAKE_UUID}`).send({ body: 'Aviso' })).status).toBe(401);
    expect((await request(app).delete(`/team/notices/${FAKE_UUID}`)).status).toBe(401);
    expect((await request(app).get('/therapist/team-notices')).status).toBe(401);
    expect((await request(app).put('/therapist/team-notices/seen').send({ ids: [FAKE_UUID] })).status).toBe(401);
    expect(await prisma.teamNotice.count()).toBe(0);
  });

  it('conta só de paciente: 403 em todas as rotas de profissional e de equipe', async () => {
    const team = await loginTeamWith2FA();
    const created = await team.post('/team/notices').send({ body: 'Manutenção programada.' });
    expect(created.status).toBe(201);
    const id = created.body.notice.id as string;

    const patient = await loginAgent(PATIENT);
    expect((await patient.get('/auth/me')).body.user.isTeamSupport).toBe(false);

    const listTherapist = await patient.get('/therapist/team-notices');
    expect(listTherapist.status).toBe(403);
    expect(listTherapist.body.error.code).toBe('THERAPIST_PROFILE_REQUIRED');

    const seenTherapist = await patient.put('/therapist/team-notices/seen').send({ ids: [id] });
    expect(seenTherapist.status).toBe(403);
    expect(seenTherapist.body.error.code).toBe('THERAPIST_PROFILE_REQUIRED');

    expect((await patient.get('/team/notices')).status).toBe(403);
    expect((await patient.post('/team/notices').send({ body: 'Intrusão' })).status).toBe(403);
    expect((await patient.patch(`/team/notices/${id}`).send({ body: 'Alterado' })).status).toBe(403);
    expect((await patient.delete(`/team/notices/${id}`)).status).toBe(403);

    expect(await prisma.teamNotice.count()).toBe(1);
    expect(await prisma.teamNoticeSeen.count()).toBe(0);
  });

  it('profissional comum lê e marca visto, mas recebe 403 nas rotas /team/notices', async () => {
    const team = await loginTeamWith2FA();
    const id = (await team.post('/team/notices').send({ body: 'Novidade para testar.' })).body.notice.id as string;

    const psychologist = await loginAgent(PSYCHOLOGIST);
    expect((await psychologist.get('/auth/me')).body.user.isTeamSupport).toBe(false);
    expect((await psychologist.get('/team/notices')).status).toBe(403);
    expect((await psychologist.post('/team/notices').send({ body: 'Não pode' })).status).toBe(403);
    expect((await psychologist.patch(`/team/notices/${id}`).send({ body: 'Não pode' })).status).toBe(403);
    expect((await psychologist.delete(`/team/notices/${id}`)).status).toBe(403);

    const list = await psychologist.get('/therapist/team-notices');
    expect(list.status).toBe(200);
    expect(list.body.unseenCount).toBe(1);
    expect(list.body.notices[0]).toMatchObject({ id, body: 'Novidade para testar.', seen: false });
    expect(list.body.notices[0]).not.toHaveProperty('authorId');
    expect(list.body.notices[0]).not.toHaveProperty('userId');
  });

  it('conta na lista TEAM_SUPPORT_EMAILS sem 2FA recebe 403; com 2FA (e-mail ou TOTP) acessa e nunca vê paciente', async () => {
    const no2fa = await loginAgent(TEAM_NO_2FA);
    expect((await no2fa.get('/auth/me')).body.user.isTeamSupport).toBe(false);
    expect((await no2fa.get('/team/notices')).status).toBe(403);
    expect((await no2fa.post('/team/notices').send({ body: 'Sem 2FA' })).status).toBe(403);
    expect(await prisma.teamNotice.count()).toBe(0);

    // Com 2FA por TOTP: liberado no mural da equipe.
    const teamTotp = await loginTeamWith2FA('totp');
    expect((await teamTotp.get('/auth/me')).body.user.isTeamSupport).toBe(true);
    const created = await teamTotp.post('/team/notices').send({ body: 'Publicado com TOTP.' });
    expect(created.status).toBe(201);
    expect(created.body.notice).not.toHaveProperty('authorId');
    expect(created.body.notice).not.toHaveProperty('seenBy');

    // Isolamento clínico: equipe com 2FA nunca acessa dados de paciente.
    expect((await teamTotp.get(`/therapist/patients/${patientId}`)).status).toBe(403);
    expect((await teamTotp.get(`/therapist/patients/${patientId}/activities`)).status).toBe(403);

    // Desligar 2FA revoga o acesso na hora.
    await prisma.user.update({ where: { id: teamId }, data: { twoFactorEmail: false, totpEnabledAt: null } });
    expect((await teamTotp.get('/auth/me')).body.user.isTeamSupport).toBe(false);
    expect((await teamTotp.get('/team/notices')).status).toBe(403);
  });

  it('rejeita campos extras (authorId, therapistId, userId) no corpo', async () => {
    const team = await loginTeamWith2FA();
    expect((await team.post('/team/notices').send({ body: 'Aviso', authorId: psychologistId })).status).toBe(400);
    expect((await team.post('/team/notices').send({ body: 'Aviso', userId: patientId })).status).toBe(400);

    const id = (await team.post('/team/notices').send({ body: 'Aviso válido' })).body.notice.id as string;
    const psychologist = await loginAgent(PSYCHOLOGIST);
    expect(
      (await psychologist.put('/therapist/team-notices/seen').send({ ids: [id], therapistId: psychiatristId })).status,
    ).toBe(400);
  });

  it('psicóloga e psiquiatra leem e têm o próprio "já vi" independente; a equipe nunca vê quem leu', async () => {
    const team = await loginTeamWith2FA();
    const id = (await team.post('/team/notices').send({ body: 'Aviso para todas.' })).body.notice.id as string;

    const psychologist = await loginAgent(PSYCHOLOGIST);
    const psychiatrist = await loginAgent(PSYCHIATRIST);

    const marked = await psychologist.put('/therapist/team-notices/seen').send({ ids: [id] });
    expect(marked.status).toBe(200);
    expect(marked.body.unseenCount).toBe(0);
    expect(marked.body.notices[0].seen).toBe(true);

    // Psiquiatra ainda vê como não lido.
    const psychList = await psychiatrist.get('/therapist/team-notices');
    expect(psychList.status).toBe(200);
    expect(psychList.body.unseenCount).toBe(1);
    expect(psychList.body.notices[0].seen).toBe(false);

    // Equipe vê só os avisos, nunca quem visualizou.
    const teamList = await team.get('/team/notices');
    expect(teamList.status).toBe(200);
    expect(teamList.body.notices).toHaveLength(1);
    expect(Object.keys(teamList.body.notices[0]).sort()).toEqual(['body', 'createdAt', 'id', 'updatedAt']);
  });
});

describe('mural da equipe (DEC-155, #400)', () => {
  it('publica, lista do mais novo ao mais antigo, edita sem perder "já vi" e apaga em cascata', async () => {
    const team = await loginTeamWith2FA();
    const psychologist = await loginAgent(PSYCHOLOGIST);

    const first = await team.post('/team/notices').send({ body: '  Primeiro aviso  ' });
    expect(first.status).toBe(201);
    expect(first.body.notice.body).toBe('Primeiro aviso');
    const firstId = first.body.notice.id as string;

    // Marca como visto pela psicóloga.
    expect((await psychologist.put('/therapist/team-notices/seen').send({ ids: [firstId] })).body.unseenCount).toBe(0);

    // Editar mantém o "já vi" da psicóloga.
    const edited = await team.patch(`/team/notices/${firstId}`).send({ body: 'Primeiro aviso revisado' });
    expect(edited.status).toBe(200);
    expect(edited.body.notice.body).toBe('Primeiro aviso revisado');

    const afterEdit = await psychologist.get('/therapist/team-notices');
    expect(afterEdit.body.unseenCount).toBe(0);
    expect(afterEdit.body.notices[0]).toMatchObject({ id: firstId, body: 'Primeiro aviso revisado', seen: true });

    // Segundo aviso aparece antes do primeiro.
    const secondId = (await team.post('/team/notices').send({ body: 'Segundo aviso' })).body.notice.id as string;
    const ordered = await team.get('/team/notices');
    expect(ordered.body.notices.map((n: { id: string }) => n.id)).toEqual([secondId, firstId]);

    // Apagar remove o aviso e seus TeamNoticeSeen em cascata.
    expect((await team.delete(`/team/notices/${firstId}`)).status).toBe(204);
    expect(await prisma.teamNoticeSeen.count({ where: { noticeId: firstId } })).toBe(0);
    expect((await team.get('/team/notices')).body.notices).toHaveLength(1);
  });

  it('valida tamanho do texto (1 a 2000) no Zod e no CHECK do banco', async () => {
    const team = await loginTeamWith2FA();

    expect((await team.post('/team/notices').send({ body: '   ' })).status).toBe(400);
    expect((await team.post('/team/notices').send({ body: 'a'.repeat(2000) })).status).toBe(201);
    expect((await team.post('/team/notices').send({ body: 'a'.repeat(2001) })).status).toBe(400);

    await expect(prisma.teamNotice.create({ data: { authorId: teamId, body: '' } })).rejects.toThrow();
    await expect(prisma.teamNotice.create({ data: { authorId: teamId, body: 'a'.repeat(2001) } })).rejects.toThrow();
  });

  it('valida ids inexistentes ou inválidos sem gravar parcialmente', async () => {
    const team = await loginTeamWith2FA();
    const id = (await team.post('/team/notices').send({ body: 'Aviso existente' })).body.notice.id as string;
    const psychologist = await loginAgent(PSYCHOLOGIST);

    expect((await team.patch('/team/notices/nao-e-uuid').send({ body: 'Texto' })).status).toBe(400);
    expect((await team.patch(`/team/notices/${FAKE_UUID}`).send({ body: 'Texto' })).status).toBe(404);
    expect((await team.delete(`/team/notices/${FAKE_UUID}`)).status).toBe(404);

    // Se um dos ids não existe, nenhum é marcado.
    const mixed = await psychologist.put('/therapist/team-notices/seen').send({ ids: [id, FAKE_UUID] });
    expect(mixed.status).toBe(404);
    expect(await prisma.teamNoticeSeen.count()).toBe(0);

    // Marcar duas vezes o mesmo aviso é idempotente.
    expect((await psychologist.put('/therapist/team-notices/seen').send({ ids: [id] })).status).toBe(200);
    expect((await psychologist.put('/therapist/team-notices/seen').send({ ids: [id] })).status).toBe(200);
    expect(await prisma.teamNoticeSeen.count()).toBe(1);
  });

  it('manutenção do aviso quando a conta autora é excluída (authorId vira null)', async () => {
    const team = await loginTeamWith2FA();
    const id = (await team.post('/team/notices').send({ body: 'Aviso permanente.' })).body.notice.id as string;

    await prisma.user.delete({ where: { id: teamId } });

    const stored = await prisma.teamNotice.findUniqueOrThrow({ where: { id } });
    expect(stored.authorId).toBeNull();

    const psychologist = await loginAgent(PSYCHOLOGIST);
    expect((await psychologist.get('/therapist/team-notices')).body.notices).toHaveLength(1);
  });

  it('limita publicações da equipe a 10 por hora por conta', async () => {
    const team = await loginTeamWith2FA();
    for (let i = 0; i < 10; i++) {
      expect((await team.post('/team/notices').send({ body: `Aviso ${i + 1}` })).status).toBe(201);
    }
    const limited = await team.post('/team/notices').send({ body: 'Aviso 11' });
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('TOO_MANY_REQUESTS');
  });

  it('trata exclusões simultâneas sem erro 500 e aplica rate limit em PATCH/DELETE', async () => {
    const team = await loginTeamWith2FA();
    const id = (await team.post('/team/notices').send({ body: 'Aviso para concorrência' })).body.notice.id as string;

    const results = await Promise.all([team.delete(`/team/notices/${id}`), team.delete(`/team/notices/${id}`)]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([204, 404]);

    // 2 já foram gastos acima; mais 28 chegam ao teto de 30/min, e a 31ª recebe 429.
    for (let i = 0; i < 28; i++) {
      expect((await team.delete(`/team/notices/${FAKE_UUID}`)).status).toBe(404);
    }
    const limited = await team.delete(`/team/notices/${FAKE_UUID}`);
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
