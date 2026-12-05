import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';

const PASSWORD = 'senha-ficticia-123';
const PATIENT = 'paciente-comunidade@faisca.test';
const OTHER_PATIENT = 'outra-comunidade@faisca.test';
const THERAPIST = 'psicologa-comunidade@faisca.test';
const PSYCHIATRIST = 'psiquiatra-comunidade@faisca.test';
const OTHER_THERAPIST = 'outra-psicologa-comunidade@faisca.test';
const MODERATOR = 'moderador@faisca.test';
const NO_2FA_MODERATOR = 'moderador-sem-2fa@faisca.test';

let app: ReturnType<typeof createApp>;
let patientId: string;
let otherPatientId: string;
let therapistId: string;
let communityId: string;

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer() });
  patientId = (await createConfirmedUser({ name: 'Paciente Fictícia', email: PATIENT })).id;
  otherPatientId = (await createConfirmedUser({ name: 'Outra Paciente Fictícia', email: OTHER_PATIENT })).id;
  therapistId = (await createConfirmedUser({ name: 'Psicóloga Fictícia', email: THERAPIST, patient: false, therapist: true })).id;
  await createConfirmedUser({ name: 'Psiquiatra Fictícia', email: PSYCHIATRIST, patient: false, therapist: true, professionalKind: 'PSIQUIATRIA' });
  await createConfirmedUser({ name: 'Moderador Fictício', email: MODERATOR });
  await createConfirmedUser({ name: 'Moderador sem 2FA', email: NO_2FA_MODERATOR });
  await createTestLink({ patientId, therapistId });
  await createTestLink({ patientId: otherPatientId, therapistId });
  const community = await prisma.community.create({ data: { therapistId } });
  communityId = community.id;
});

async function login(email: string) {
  const agent = request.agent(app);
  expect((await agent.post('/auth/login').send({ email, password: PASSWORD })).status).toBe(200);
  return agent;
}

async function join(patient: ReturnType<typeof request.agent>, displayName = 'Sol', avatarKey?: string | null) {
  return patient.post('/community/join').send({
    displayName,
    adultConfirmed: true,
    rulesAccepted: true,
    announceOnJoin: true,
    avatarKey,
  });
}

async function approve(patient = PATIENT) {
  const therapist = await login(THERAPIST);
  const state = await therapist.get('/therapist/community');
  const membership = state.body.requests.find((item: { patientId: string }) => item.patientId === (patient === PATIENT ? patientId : otherPatientId));
  return therapist.post(`/therapist/community/requests/${membership.id}/decision`).send({ decision: 'APPROVE' });
}

describe('comunidade (Issue #220, DEC-113)', () => {
  it('protege a entrada por perfil, vínculo psicológico ativo, aceite de privacidade e maioridade', async () => {
    expect((await request(app).get('/community')).status).toBe(401);
    await request(app).put('/community/avatar').send({ avatarKey: null }).expect(401);
    await request(app).put('/therapist/community/avatar').send({ avatarKey: null }).expect(401);
    const patient = await login(PATIENT);
    expect((await patient.get('/community')).body).toMatchObject({ available: true, community: { id: communityId }, membership: null });
    expect((await patient.post('/community/join').send({ displayName: 'Sol', adultConfirmed: false, rulesAccepted: true, announceOnJoin: false })).status).toBe(400);

    const oldConsent = await createConfirmedUser({ email: 'aviso-antigo-comunidade@faisca.test', privacyVersion: '2026-11.7' });
    await createTestLink({ patientId: oldConsent.id, therapistId });
    const oldPatient = await login('aviso-antigo-comunidade@faisca.test');
    expect((await oldPatient.get('/community')).status).toBe(403);
    await oldPatient.put('/community/avatar').send({ avatarKey: 'folha:salvia' }).expect(403);

    const therapist = await login(THERAPIST);
    expect((await therapist.post('/community/join').send({})).status).toBe(403);
    await therapist.put('/community/avatar').send({ avatarKey: null }).expect(403);
    await patient.put('/therapist/community/avatar').send({ avatarKey: null }).expect(403);
    const psychiatrist = await login(PSYCHIATRIST);
    expect((await psychiatrist.post('/therapist/community')).status).toBe(403);
    await psychiatrist.put('/therapist/community/avatar').send({ avatarKey: null }).expect(403);

    const unlinked = await createConfirmedUser({ email: 'sem-vinculo-comunidade@faisca.test' });
    const unlinkedPatient = await login('sem-vinculo-comunidade@faisca.test');
    expect((await unlinkedPatient.post('/community/join').send({ displayName: 'Lua', adultConfirmed: true, rulesAccepted: true, announceOnJoin: false })).status).toBe(404);
    expect(await prisma.communityMembership.count()).toBe(0);
    expect(unlinked.id).not.toBe(patientId);
  });

  it('a paciente pede entrada, a psicóloga aprova e a nova pessoa pode ver o histórico', async () => {
    const patient = await login(PATIENT);
    expect((await join(patient)).body.status).toBe('REQUESTED');
    expect((await patient.get('/community')).body.membership.status).toBe('REQUESTED');

    const therapist = await login(THERAPIST);
    const requestList = await therapist.get('/therapist/community');
    expect(requestList.body.requests).toEqual([expect.objectContaining({ patientId, patientName: 'Paciente Fictícia' })]);
    expect((await therapist.post(`/therapist/community/requests/${requestList.body.requests[0].id}/decision`).send({ decision: 'APPROVE' })).body.status).toBe('ACTIVE');

    const state = await patient.get('/community');
    expect(state.body.membership).toMatchObject({ status: 'ACTIVE', displayName: 'Sol', canSeeHistoryBeforeJoining: true });
    expect(state.body.feed.events).toEqual([expect.objectContaining({ body: 'Sol chegou à comunidade.' })]);
  });

  it('aceita apenas figuras do catálogo e limita alterações à participação ativa da própria pessoa', async () => {
    const patient = await login(PATIENT);
    const therapist = await login(THERAPIST);
    await patient.put('/community/avatar').send({ avatarKey: 'broto:salvia' }).expect(403);
    expect((await join(patient, 'Ipê', 'broto:outra-cor')).status).toBe(400);
    expect((await join(patient, 'Ipê', 'broto:salvia')).status).toBe(201);
    expect((await patient.get('/community').expect(200)).body.membership).toMatchObject({ status: 'REQUESTED', avatarKey: 'broto:salvia' });
    await patient.put('/community/avatar').send({ avatarKey: 'lua:oceano' }).expect(403);
    await approve();

    await patient.put('/community/avatar').send({}).expect(400);
    await patient.put('/community/avatar').send({ patientId: otherPatientId, avatarKey: 'lua:oceano' }).expect(400);
    await patient.put('/community/avatar').send({ avatarKey: 'https://example.test/foto' }).expect(400);
    const membership = { communityId_patientId: { communityId, patientId } };
    await expect(prisma.communityMembership.update({ where: membership, data: { avatarKey: 'foto:oceano' } })).rejects.toThrow('CommunityMembership_avatarKey_check');
    await patient.put('/community/avatar').send({ avatarKey: 'passaro:lavanda' }).expect(204);
    expect((await patient.get('/community').expect(200)).body.membership.avatarKey).toBe('passaro:lavanda');
    await patient.put('/community/avatar').send({ avatarKey: null }).expect(204);
    expect((await patient.get('/community').expect(200)).body.membership.avatarKey).toBeNull();
    expect(await prisma.communityMembership.findUnique({ where: { communityId_patientId: { communityId, patientId: otherPatientId } } })).toBeNull();
    await patient.post('/community/leave').expect(204);
    await patient.put('/community/avatar').send({ avatarKey: 'lua:oceano' }).expect(403);
    expect((await patient.get('/community').expect(200)).body.feed).toBeNull();

    await createConfirmedUser({ email: OTHER_THERAPIST, patient: false, therapist: true });
    const otherTherapist = await login(OTHER_THERAPIST);
    await otherTherapist.put('/therapist/community/avatar').send({ avatarKey: 'lua:oceano' }).expect(403);
    await therapist.put('/therapist/community/avatar').send({ communityId, avatarKey: 'lua:oceano' }).expect(400);
    await therapist.put('/therapist/community/avatar').send({ avatarKey: 'lua:oceano' }).expect(204);
    expect((await therapist.get('/therapist/community').expect(200)).body.community.avatarKey).toBe('lua:oceano');
  });

  it('identifica a autoria e as figuras mesmo entre pessoas com o mesmo apelido', async () => {
    const acceptedAt = new Date();
    await prisma.communityMembership.createMany({ data: [
      { communityId, patientId, status: 'ACTIVE', displayName: 'Ipê', acceptedRulesAt: acceptedAt, adultConfirmedAt: acceptedAt, avatarKey: 'flor:pessego' },
      { communityId, patientId: otherPatientId, status: 'ACTIVE', displayName: 'Ipê', acceptedRulesAt: acceptedAt, adultConfirmedAt: acceptedAt, avatarKey: 'peixe:oceano' },
    ] });
    const post = await prisma.communityPost.create({ data: {
      communityId, authorId: patientId, authorKind: 'PATIENT', authorDisplayName: 'Ipê', body: 'Publicação fictícia.', status: 'PUBLISHED',
    } });
    const therapistPost = await prisma.communityPost.create({ data: {
      communityId, authorId: therapistId, authorKind: 'THERAPIST', authorDisplayName: 'Psicóloga Fictícia', body: 'Aviso fictício.', status: 'PUBLISHED',
    } });
    await prisma.communityComment.createMany({ data: [
      { postId: post.id, authorId: otherPatientId, authorKind: 'PATIENT', authorDisplayName: 'Ipê', body: 'Comentário fictício.', status: 'PUBLISHED' },
      { postId: post.id, authorId: patientId, authorKind: 'PATIENT', authorDisplayName: 'Pessoa da comunidade', body: 'Este comentário foi apagado pela pessoa autora.', status: 'DELETED' },
    ] });
    const patient = await login(PATIENT);
    const other = await login(OTHER_PATIENT);
    const therapist = await login(THERAPIST);
    await therapist.put('/therapist/community/avatar').send({ avatarKey: 'sol:ambar' }).expect(204);

    const ownFeed = (await patient.get('/community').expect(200)).body.feed;
    expect(ownFeed.posts).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: post.id, isOwn: true, avatarKey: 'flor:pessego', comments: expect.arrayContaining([
        expect.objectContaining({ status: 'PUBLISHED', isOwn: false, avatarKey: 'peixe:oceano' }),
        expect.objectContaining({ status: 'DELETED', isOwn: false, avatarKey: null }),
      ]) }),
      expect.objectContaining({ id: therapistPost.id, isOwn: false, avatarKey: 'sol:ambar' }),
    ]));
    const otherFeed = (await other.get('/community').expect(200)).body.feed;
    expect(otherFeed.posts).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: post.id, isOwn: false, comments: expect.arrayContaining([
        expect.objectContaining({ status: 'PUBLISHED', isOwn: true }),
      ]) }),
    ]));
    const therapistFeed = (await therapist.get('/therapist/community/feed').expect(200)).body;
    expect(therapistFeed.posts).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: therapistPost.id, isOwn: true, avatarKey: 'sol:ambar' }),
      expect.objectContaining({ id: post.id, isOwn: false }),
    ]));
    for (const feed of [ownFeed, otherFeed, therapistFeed]) {
      expect(JSON.stringify(feed)).not.toMatch(/authorId|patientId|@faisca\.test/);
    }
    await patient.put('/community/avatar').send({ avatarKey: 'montanha:areia' }).expect(204);
    expect((await other.get('/community').expect(200)).body.feed.posts).toContainEqual(expect.objectContaining({ id: post.id, avatarKey: 'montanha:areia' }));
    await request(app).get('/community').expect(401);
    await patient.delete(`/community/posts/${post.id}`).expect(204);
    expect((await patient.get('/community').expect(200)).body.feed.posts).toContainEqual(expect.objectContaining({
      id: post.id, status: 'DELETED', authorDisplayName: 'Pessoa da comunidade', isOwn: false, avatarKey: null,
    }));
    await prisma.therapistLink.updateMany({ where: { patientId: otherPatientId, therapistId }, data: { revokedAt: new Date() } });
    await other.put('/community/avatar').send({ avatarKey: 'peixe:lavanda' }).expect(403);
    expect((await therapist.get('/therapist/community/feed').expect(200)).body.posts.find((item: { id: string }) => item.id === post.id)?.comments)
      .toContainEqual(expect.objectContaining({ status: 'PUBLISHED', avatarKey: null }));
    expect((await other.get('/community').expect(200)).body.feed).toBeNull();
    await prisma.therapistLink.updateMany({ where: { patientId, therapistId }, data: { revokedAt: new Date() } });
    expect((await patient.get('/community').expect(200)).body.feed).toBeNull();
  });

  it('convite da psicóloga só alcança paciente com vínculo ativo e exige aceite explícito do paciente', async () => {
    const therapist = await login(THERAPIST);
    expect((await therapist.post('/therapist/community/invitations').send({ patientId })).status).toBe(201);
    const patient = await login(PATIENT);
    expect((await patient.get('/community')).body.membership.status).toBe('INVITED');
    expect((await join(patient, 'Lua')).body.status).toBe('ACTIVE');
    expect((await patient.get('/community')).body.membership.displayName).toBe('Lua');

    const noLink = await createConfirmedUser({ email: 'paciente-sem-link-comunidade@faisca.test' });
    const denied = await therapist.post('/therapist/community/invitations').send({ patientId: noLink.id });
    expect(denied.status).toBe(403);
  });

  it('mantém publicações pendentes invisíveis até revisão humana e limita o moderador à fila da comunidade', async () => {
    const patient = await login(PATIENT);
    await join(patient);
    await approve();

    const created = await patient.post('/community/posts').send({ body: 'Uma experiência fictícia que quero compartilhar.' });
    expect(created.status).toBe(201);
    expect(created.body.post.status).toBe('PENDING');
    expect((await patient.get('/community')).body.feed.posts).toHaveLength(0);
    expect((await patient.get('/community')).body.myContent[0].body).toContain('experiência fictícia');

    const noFactor = await login(NO_2FA_MODERATOR);
    expect((await noFactor.get('/auth/me').expect(200)).body.user.isCommunityModerator).toBe(false);
    await noFactor.get('/community/moderation').expect(403);

    await prisma.user.update({ where: { id: patientId }, data: { twoFactorEmail: true } });
    expect((await patient.get('/auth/me').expect(200)).body.user.isCommunityModerator).toBe(false);
    await patient.get('/community/moderation').expect(403);

    const moderator = await login(MODERATOR);
    await prisma.user.update({ where: { email: MODERATOR }, data: { twoFactorEmail: true } });
    expect((await moderator.get('/auth/me').expect(200)).body.user.isCommunityModerator).toBe(true);
    const queue = await moderator.get('/community/moderation').expect(200);
    expect(queue.body.posts).toEqual([expect.objectContaining({ id: created.body.post.id, authorDisplayName: 'Sol', body: 'Uma experiência fictícia que quero compartilhar.' })]);
    expect(queue.body.posts[0]).not.toHaveProperty('authorId');
    expect((await moderator.get(`/therapist/patients/${patientId}`)).status).toBe(403);

    expect((await moderator.patch(`/community/moderation/posts/${created.body.post.id}`).send({ decision: 'APPROVE' })).body.post.status).toBe('PUBLISHED');
    const feed = (await patient.get('/community')).body.feed;
    expect(feed.posts).toHaveLength(1);
    expect(feed.posts[0]).toMatchObject({ authorDisplayName: 'Sol', body: 'Uma experiência fictícia que quero compartilhar.' });
    expect(JSON.stringify(feed)).not.toContain(PATIENT);
    expect(JSON.stringify(feed)).not.toContain(patientId);

    await prisma.user.update({ where: { email: MODERATOR }, data: { twoFactorEmail: false, totpEnabledAt: new Date() } });
    expect((await moderator.get('/auth/me').expect(200)).body.user.isCommunityModerator).toBe(true);
    await moderator.get('/community/moderation').expect(200);

    await prisma.user.update({ where: { email: MODERATOR }, data: { totpEnabledAt: null } });
    expect((await moderator.get('/auth/me').expect(200)).body.user.isCommunityModerator).toBe(false);
    await moderator.get('/community/moderation').expect(403);
  });

  it('edição volta à fila, denúncia permite ocultação e conteúdo removido não aparece no feed', async () => {
    const patient = await login(PATIENT);
    await join(patient);
    await approve();
    const other = await login(OTHER_PATIENT);
    await join(other, 'Nuvem');
    await approve(OTHER_PATIENT);

    const created = await other.post('/community/posts').send({ body: 'Relato fictício publicado.' });
    const moderator = await login(MODERATOR);
    await prisma.user.update({ where: { email: MODERATOR }, data: { twoFactorEmail: true } });
    expect((await moderator.patch(`/community/moderation/posts/${created.body.post.id}`).send({ decision: 'APPROVE' })).status).toBe(200);

    const edited = await other.patch(`/community/posts/${created.body.post.id}`).send({ body: 'Relato fictício atualizado.' });
    expect(edited.body.post.status).toBe('PENDING');
    expect((await patient.get('/community')).body.feed.posts).toHaveLength(0);
    expect((await moderator.patch(`/community/moderation/posts/${created.body.post.id}`).send({ decision: 'APPROVE' })).status).toBe(200);

    const post = (await patient.get('/community')).body.feed.posts[0];
    expect((await patient.post('/community/reports').send({ postId: post.id, reason: 'PRIVACY', details: 'Identifica outra pessoa fictícia.' })).status).toBe(201);
    const report = (await moderator.get('/community/moderation')).body.reports[0];
    expect(report.details).toBe('Identifica outra pessoa fictícia.');
    expect((await moderator.patch(`/community/moderation/reports/${report.id}`).send({ decision: 'HIDE' })).status).toBe(200);
    expect((await patient.get('/community')).body.feed.posts).toHaveLength(0);
  });

  it('sair bloqueia o feed, mas a pessoa pode apagar o próprio conteúdo depois', async () => {
    const patient = await login(PATIENT);
    await join(patient);
    await approve();
    const created = await patient.post('/community/posts').send({ body: 'Um relato fictício meu.' });
    const moderator = await login(MODERATOR);
    await prisma.user.update({ where: { email: MODERATOR }, data: { twoFactorEmail: true } });
    await moderator.patch(`/community/moderation/posts/${created.body.post.id}`).send({ decision: 'APPROVE' });

    expect((await patient.post('/community/leave')).status).toBe(204);
    expect((await patient.get('/community')).body.membership.status).toBe('LEFT');
    expect((await patient.delete(`/community/posts/${created.body.post.id}`)).status).toBe(204);
    expect((await prisma.communityPost.findUniqueOrThrow({ where: { id: created.body.post.id } })).body).toContain('apagada pela pessoa autora');
  });

  it('a psicóloga pode moderar só a própria comunidade com 2FA, enquanto a plataforma continua como retaguarda', async () => {
    const patient = await login(PATIENT);
    await join(patient);
    await approve();
    const pending = await patient.post('/community/posts').send({ body: 'Relato fictício aguardando revisão.' });
    const therapist = await login(THERAPIST);

    expect((await therapist.get('/therapist/community')).body).toMatchObject({ community: { moderationEnabled: false }, twoFactorEnabled: false });
    expect((await therapist.get('/therapist/community/moderation')).status).toBe(403);
    expect((await therapist.patch('/therapist/community/moderation').send({ enabled: true })).status).toBe(403);

    await prisma.user.update({ where: { id: therapistId }, data: { twoFactorEmail: true } });
    expect((await therapist.patch('/therapist/community/moderation').send({ enabled: true })).body.enabled).toBe(true);
    expect((await therapist.get('/therapist/community/moderation')).body.posts).toEqual([
      expect.objectContaining({ id: pending.body.post.id, body: 'Relato fictício aguardando revisão.' }),
    ]);
    expect((await therapist.patch(`/therapist/community/moderation/posts/${pending.body.post.id}`).send({
      decision: 'REJECT',
      message: 'Vamos manter este espaço acolhedor e sem detalhes que identifiquem outras pessoas.',
    })).body.post.status).toBe('REJECTED');
    expect((await patient.get('/community')).body.community.moderationReviewer).toBe('THERAPIST');
    expect((await patient.get('/community')).body.feed.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ body: 'A revisão das publicações e dos comentários passou a ser feita pela psicóloga responsável.' }),
    ]));
    expect((await patient.get('/community')).body.myContent[0].moderationMessage).toContain('acolhedor');

    const therapistPost = await therapist.post('/therapist/community/posts').send({ body: 'Mensagem fictícia da psicóloga.' });
    const moderator = await login(MODERATOR);
    await prisma.user.update({ where: { email: MODERATOR }, data: { twoFactorEmail: true } });
    expect((await therapist.get('/therapist/community/moderation')).body.posts).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ id: therapistPost.body.post.id }),
    ]));
    expect((await moderator.get('/community/moderation')).body.posts).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: therapistPost.body.post.id }),
    ]));

    const otherTherapist = await createConfirmedUser({ name: 'Outra Psicóloga Fictícia', email: OTHER_THERAPIST, patient: false, therapist: true });
    const otherPsychologist = await login(OTHER_THERAPIST);
    await prisma.user.update({ where: { id: otherTherapist.id }, data: { twoFactorEmail: true } });
    await otherPsychologist.post('/therapist/community').send({});
    await otherPsychologist.patch('/therapist/community/moderation').send({ enabled: true });
    expect((await otherPsychologist.patch(`/therapist/community/moderation/posts/${therapistPost.body.post.id}`).send({ decision: 'APPROVE' })).status).toBe(403);
    expect((await patient.get(`/therapist/community/moderation`)).status).toBe(403);

    await prisma.user.update({ where: { id: therapistId }, data: { twoFactorEmail: false } });
    expect((await therapist.get('/therapist/community/moderation')).status).toBe(403);
    const afterTwoFactorDisabled = await patient.get('/community');
    expect(afterTwoFactorDisabled.body.community.moderationReviewer).toBe('PLATFORM');
    expect(afterTwoFactorDisabled.body.feed.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ body: 'A revisão das publicações e dos comentários passou para a equipe da plataforma.' }),
    ]));
    expect((await therapist.patch('/therapist/community/moderation').send({ enabled: false })).body.enabled).toBe(false);
    expect((await patient.get('/community')).body.community.moderationReviewer).toBe('PLATFORM');
    expect((await patient.get('/community')).body.feed.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ body: 'A revisão das publicações e dos comentários passou para a equipe da plataforma.' }),
    ]));
  });

  it('limita à psicóloga da comunidade a revisão de comentários e denúncias de conteúdo de pacientes', async () => {
    const patient = await login(PATIENT);
    const otherPatient = await login(OTHER_PATIENT);
    await join(patient);
    await approve();
    await join(otherPatient, 'Lua');
    await approve(OTHER_PATIENT);

    const post = await patient.post('/community/posts').send({ body: 'Publicação fictícia para comentários.' });
    const platformModerator = await login(MODERATOR);
    await prisma.user.update({ where: { email: MODERATOR }, data: { twoFactorEmail: true } });
    await platformModerator.patch(`/community/moderation/posts/${post.body.post.id}`).send({ decision: 'APPROVE' });

    const comment = await otherPatient.post(`/community/posts/${post.body.post.id}/comments`).send({ body: 'Comentário fictício para revisão.' });
    const therapist = await login(THERAPIST);
    await prisma.user.update({ where: { id: therapistId }, data: { twoFactorEmail: true } });
    await therapist.patch('/therapist/community/moderation').send({ enabled: true });
    expect((await therapist.get('/therapist/community/moderation')).body.comments).toEqual([
      expect.objectContaining({ id: comment.body.comment.id, body: 'Comentário fictício para revisão.' }),
    ]);
    expect((await therapist.patch(`/therapist/community/moderation/comments/${comment.body.comment.id}`).send({ decision: 'APPROVE' })).body.comment.status).toBe('PUBLISHED');

    const commentReport = await patient.post('/community/reports').send({ commentId: comment.body.comment.id, reason: 'OTHER' });
    expect(commentReport.status).toBe(201);
    const therapistQueue = await therapist.get('/therapist/community/moderation');
    expect(therapistQueue.body.reports).toEqual([expect.objectContaining({ id: expect.any(String), comment: expect.objectContaining({ id: comment.body.comment.id }) })]);
    const commentReportId = therapistQueue.body.reports[0].id;
    expect((await therapist.patch(`/therapist/community/moderation/reports/${commentReportId}`).send({ decision: 'REVIEWED' })).status).toBe(200);

    const therapistPost = await therapist.post('/therapist/community/posts').send({ body: 'Publicação fictícia da psicóloga denunciada.' });
    await platformModerator.patch(`/community/moderation/posts/${therapistPost.body.post.id}`).send({ decision: 'APPROVE' });
    const therapistContentReport = await patient.post('/community/reports').send({ postId: therapistPost.body.post.id, reason: 'OTHER' });
    expect(therapistContentReport.status).toBe(201);

    const therapistComment = await therapist.post(`/therapist/community/posts/${post.body.post.id}/comments`).send({ body: 'Comentário fictício da psicóloga denunciado.' });
    await platformModerator.patch(`/community/moderation/comments/${therapistComment.body.comment.id}`).send({ decision: 'APPROVE' });
    const therapistCommentReport = await patient.post('/community/reports').send({ commentId: therapistComment.body.comment.id, reason: 'OTHER' });
    expect(therapistCommentReport.status).toBe(201);
    expect((await therapist.get('/therapist/community/moderation')).body.reports).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ post: expect.objectContaining({ id: therapistPost.body.post.id }) }),
      expect.objectContaining({ comment: expect.objectContaining({ id: therapistComment.body.comment.id }) }),
    ]));
    const platformQueue = await platformModerator.get('/community/moderation');
    const platformReport = platformQueue.body.reports.find((item: { post: { id: string } | null }) => item.post?.id === therapistPost.body.post.id);
    const platformCommentReport = platformQueue.body.reports.find((item: { comment: { id: string } | null }) => item.comment?.id === therapistComment.body.comment.id);
    expect(platformReport).toBeTruthy();
    expect(platformCommentReport).toBeTruthy();
    expect((await therapist.patch(`/therapist/community/moderation/reports/${platformReport.id}`).send({ decision: 'REVIEWED' })).status).toBe(403);
    expect((await therapist.patch(`/therapist/community/moderation/reports/${platformCommentReport.id}`).send({ decision: 'REVIEWED' })).status).toBe(403);

    const otherTherapist = await createConfirmedUser({ name: 'Outra Psicóloga Fictícia', email: OTHER_THERAPIST, patient: false, therapist: true });
    const otherPsychologist = await login(OTHER_THERAPIST);
    await prisma.user.update({ where: { id: otherTherapist.id }, data: { twoFactorEmail: true } });
    await otherPsychologist.post('/therapist/community').send({});
    await otherPsychologist.patch('/therapist/community/moderation').send({ enabled: true });
    expect((await otherPsychologist.patch(`/therapist/community/moderation/comments/${comment.body.comment.id}`).send({ decision: 'HIDE', message: 'Motivo fictício para ocultar.' })).status).toBe(403);
    expect((await otherPsychologist.patch(`/therapist/community/moderation/reports/${commentReportId}`).send({ decision: 'REVIEWED' })).status).toBe(403);
  });

  it('apagar a conta da psicóloga apaga a comunidade e todo o conteúdo em cascata', async () => {
    const patient = await login(PATIENT);
    await join(patient);
    await approve();
    await patient.post('/community/posts').send({ body: 'Conteúdo fictício que será apagado.' });
    await prisma.user.delete({ where: { id: therapistId } });
    expect(await prisma.community.count()).toBe(0);
    expect(await prisma.communityMembership.count()).toBe(0);
    expect(await prisma.communityPost.count()).toBe(0);
    expect(communityId).toBeTruthy();
  });
});
