import sharp from 'sharp';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { Palette } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { PALETTES } from './profile.schema.js';

// Perfil básico (DEC-061). Dados e imagens fictícios (regra 5).
const PASSWORD = 'senha-ficticia-123';
const PATIENT = 'paciente@faisca.test';
const OTHER_PATIENT = 'outra-paciente@faisca.test';
const THERAPIST = 'terapeuta@faisca.test';
const OTHER_THERAPIST = 'outra-terapeuta@faisca.test';

let app: ReturnType<typeof createApp>;
let mailer: FakeMailer;
let patientId: string;
let therapistId: string;

beforeEach(async () => {
  await resetDatabase();
  mailer = new FakeMailer();
  app = createApp({ mailer });
  patientId = (await createConfirmedUser({ name: 'Paula Fictícia', email: PATIENT })).id;
  await createConfirmedUser({ email: OTHER_PATIENT });
  therapistId = (await createConfirmedUser({ name: 'Tereza Fictícia', email: THERAPIST, patient: false, therapist: true })).id;
  await createConfirmedUser({ email: OTHER_THERAPIST, patient: false, therapist: true });
  await createTestLink({ patientId, therapistId, method: 'CODE' });
});

async function loginAgent(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

// Uma "foto de celular" fictícia: 800×600, com metadados de câmera no EXIF.
function cameraPhoto() {
  return sharp({ create: { width: 800, height: 600, channels: 3, background: '#4f6f58' } })
    .withExif({ IFD0: { Make: 'Camera Ficticia', Copyright: 'Pessoa Ficticia' } })
    // Localização fictícia no XMP, onde alguns celulares também guardam o GPS.
    .withXmp("<x:xmpmeta xmlns:x='adobe:ns:meta/'><rdf:RDF xmlns:rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns#'><rdf:Description xmlns:exif='http://ns.adobe.com/exif/1.0/' exif:GPSLatitude='22,54.0S'/></rdf:RDF></x:xmpmeta>")
    .jpeg()
    .toBuffer();
}

async function uploadAvatar(email: string) {
  const agent = await loginAgent(email);
  const res = await agent.put('/profile/avatar').set('Content-Type', 'image/jpeg').send(await cameraPhoto());
  expect(res.status).toBe(200);
  return agent;
}

describe('nome completo', () => {
  it('começa vazio, salva sem espaços nas pontas e apaga com texto vazio', async () => {
    const agent = await loginAgent(PATIENT);
    expect((await agent.get('/profile')).body).toEqual({
      profile: {
        fullName: null,
        palette: 'SALVIA',
        accessibility: {
          directLanguage: false,
          oneThingAtATime: false,
          comfortableReading: false,
          noTimePressure: false,
          reducedMotion: false,
          livelyMotion: false,
        },
        avatarVersion: null,
        // Só quem tem o perfil de terapeuta tem os dados de profissional (DEC-097).
        professional: null,
      },
    });

    const saved = await agent.patch('/profile').send({ fullName: '  Paula Fictícia da Silva  ' });
    expect(saved.status).toBe(200);
    expect(saved.body.profile.fullName).toBe('Paula Fictícia da Silva');

    expect((await agent.patch('/profile').send({ fullName: '   ' })).body.profile.fullName).toBeNull();
  });

  it('animações vivas e menos movimento são exclusivas (DEC-146)', async () => {
    const agent = await loginAgent(PATIENT);

    const lively = await agent.patch('/profile').send({ accessibility: { livelyMotion: true } });
    expect(lively.status).toBe(200);
    expect(lively.body.profile.accessibility).toMatchObject({ livelyMotion: true, reducedMotion: false });

    // Ligar "Menos movimento" desliga as vivas, sem o app precisar mandar as duas.
    const reduced = await agent.patch('/profile').send({ accessibility: { reducedMotion: true } });
    expect(reduced.body.profile.accessibility).toMatchObject({ livelyMotion: false, reducedMotion: true });

    // E o caminho de volta: ligar as vivas desliga o "Menos movimento".
    const back = await agent.patch('/profile').send({ accessibility: { livelyMotion: true } });
    expect(back.body.profile.accessibility).toMatchObject({ livelyMotion: true, reducedMotion: false });
    expect((await agent.get('/auth/me')).body.user.accessibility).toMatchObject({ livelyMotion: true, reducedMotion: false });

    // As duas ligadas no mesmo pedido (app antigo no cache): vence o "Menos movimento".
    const both = await agent.patch('/profile').send({ accessibility: { livelyMotion: true, reducedMotion: true } });
    expect(both.status).toBe(200);
    expect(both.body.profile.accessibility).toMatchObject({ livelyMotion: false, reducedMotion: true });
  });

  it('o banco também barra as duas ligadas juntas (CHECK escrito à mão)', async () => {
    await expect(
      prisma.user.update({ where: { id: patientId }, data: { reducedMotion: true, livelyMotion: true } }),
    ).rejects.toThrow(/User_motion_exclusive_check/);
  });

  it('vale para a terapeuta também', async () => {
    const agent = await loginAgent(THERAPIST);
    expect((await agent.patch('/profile').send({ fullName: 'Tereza Fictícia' })).status).toBe(200);
  });

  it('até 120 caracteres; campo a mais ou sem sessão é recusado', async () => {
    const agent = await loginAgent(PATIENT);

    expect((await agent.patch('/profile').send({ fullName: 'a'.repeat(120) })).status).toBe(200);
    expect((await agent.patch('/profile').send({ fullName: 'a'.repeat(121) })).status).toBe(400);
    expect((await agent.patch('/profile').send({ fullName: 'Paula', userId: therapistId })).status).toBe(400);
    expect((await request(app).patch('/profile').send({ fullName: 'Paula' })).status).toBe(401);
    expect((await request(app).get('/profile')).status).toBe(401);
  });
});

describe('paleta de cores (DEC-063)', () => {
  it('começa na Sálvia, muda só a paleta e vem no /auth/me', async () => {
    const agent = await loginAgent(PATIENT);
    await agent.patch('/profile').send({ fullName: 'Paula Fictícia da Silva' });
    expect((await agent.get('/auth/me')).body.user.palette).toBe('SALVIA');

    const saved = await agent.patch('/profile').send({ palette: 'LAVANDA' });
    expect(saved.status).toBe(200);
    expect(saved.body.profile).toMatchObject({ palette: 'LAVANDA', fullName: 'Paula Fictícia da Silva' });
    expect((await agent.get('/auth/me')).body.user.palette).toBe('LAVANDA');
  });

  it('a lista do Zod é a mesma do enum do banco', () => {
    expect([...PALETTES]).toEqual(Object.values(Palette));
  });

  it('corpo vazio não muda nada: 400', async () => {
    const agent = await loginAgent(PATIENT);
    expect((await agent.patch('/profile').send({})).status).toBe(400);
  });

  it('só as paletas do Faísca', async () => {
    const agent = await loginAgent(THERAPIST);

    expect((await agent.patch('/profile').send({ palette: 'VERMELHO' })).status).toBe(400);
    expect((await agent.patch('/profile').send({ palette: null })).status).toBe(400);
    expect((await agent.patch('/profile').send({ palette: 'ALTO_CONTRASTE' })).body.profile.palette).toBe(
      'ALTO_CONTRASTE',
    );
  });
});

describe('ajustes de acessibilidade (DEC-076)', () => {
  it('começam todos desligados, mudam só os enviados e vêm no /auth/me', async () => {
    const agent = await loginAgent(PATIENT);
    await agent.patch('/profile').send({ fullName: 'Paula Fictícia', palette: 'OCEANO' });
    expect((await agent.get('/auth/me')).body.user.accessibility).toEqual({
      directLanguage: false,
      oneThingAtATime: false,
      comfortableReading: false,
      noTimePressure: false,
      reducedMotion: false,
      livelyMotion: false,
    });

    const first = await agent.patch('/profile').send({
      accessibility: { comfortableReading: true, noTimePressure: true },
    });
    expect(first.status).toBe(200);
    expect(first.body.profile).toMatchObject({
      fullName: 'Paula Fictícia',
      palette: 'OCEANO',
      accessibility: {
        directLanguage: false,
        oneThingAtATime: false,
        comfortableReading: true,
        noTimePressure: true,
        reducedMotion: false,
        livelyMotion: false,
      },
    });
    expect((await agent.get('/auth/me')).body.user.accessibility).toEqual(first.body.profile.accessibility);

    const second = await agent.patch('/profile').send({
      accessibility: { directLanguage: true, oneThingAtATime: true, reducedMotion: true, noTimePressure: false },
    });
    expect(second.status).toBe(200);
    expect(second.body.profile.accessibility).toEqual({
      directLanguage: true,
      oneThingAtATime: true,
      comfortableReading: true,
      noTimePressure: false,
      reducedMotion: true,
      livelyMotion: false,
    });
  });

  it('vale para a terapeuta também', async () => {
    const agent = await loginAgent(THERAPIST);
    const res = await agent.patch('/profile').send({ accessibility: { comfortableReading: true } });
    expect(res.status).toBe(200);
    expect(res.body.profile.accessibility.comfortableReading).toBe(true);
  });

  it('objeto de acessibilidade vazio, campo desconhecido ou não booleano: 400', async () => {
    const agent = await loginAgent(PATIENT);

    expect((await agent.patch('/profile').send({ accessibility: {} })).status).toBe(400);
    expect((await agent.patch('/profile').send({ accessibility: { outroAjuste: true } })).status).toBe(400);
    expect((await agent.patch('/profile').send({ accessibility: { directLanguage: 'sim' } })).status).toBe(400);
    expect((await agent.patch('/profile').send({ accessibility: null })).status).toBe(400);
  });
});

describe('foto de perfil', () => {
  it('fica 256×256 em WebP, sem os metadados da câmera', async () => {
    const original = await cameraPhoto();
    expect((await sharp(original).metadata()).exif).toBeDefined();

    const agent = await uploadAvatar(PATIENT);
    expect((await agent.get('/profile')).body.profile.avatarVersion).toEqual(expect.any(String));

    const res = await agent.get('/profile/avatar').buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/webp');
    expect(res.headers['cache-control']).toBe('private, no-cache');
    const meta = await sharp(res.body as Buffer).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 256, 256]);
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(meta.iptc).toBeUndefined();
  });

  it('o tipo é conferido pelo conteúdo, e não pelo Content-Type', async () => {
    const agent = await loginAgent(PATIENT);
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).gif().toBuffer();

    const notImage = await agent.put('/profile/avatar').set('Content-Type', 'image/png').send(Buffer.from('não é imagem'));
    expect(notImage.status).toBe(400);
    expect(notImage.body.error.code).toBe('INVALID_IMAGE');
    expect((await agent.put('/profile/avatar').set('Content-Type', 'image/png').send(gif)).body.error.code).toBe(
      'INVALID_IMAGE',
    );
    expect(await prisma.userAvatar.count()).toBe(0);
  });

  it('SVG com Content-Type de imagem aceita é recusado antes de ser lido', async () => {
    const agent = await loginAgent(PATIENT);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');

    const res = await agent.put('/profile/avatar').set('Content-Type', 'image/png').send(svg);
    expect(res.body.error.code).toBe('INVALID_IMAGE');
  });

  it('no máximo 20 envios por hora por conta', async () => {
    const agent = await loginAgent(PATIENT);
    const tiny = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } }).png().toBuffer();
    for (let i = 0; i < 20; i++) {
      expect((await agent.put('/profile/avatar').set('Content-Type', 'image/png').send(tiny)).status).toBe(200);
    }
    expect((await agent.put('/profile/avatar').set('Content-Type', 'image/png').send(tiny)).status).toBe(429);
  });

  it('outro tipo de corpo: 415; acima de 5 MB: 413; sem sessão: 401', async () => {
    const agent = await loginAgent(PATIENT);

    expect((await agent.put('/profile/avatar').send({ image: 'x' })).status).toBe(415);
    const big = await agent
      .put('/profile/avatar')
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.alloc(5 * 1024 * 1024 + 1));
    expect(big.status).toBe(413);
    expect(big.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(
      (await request(app).put('/profile/avatar').set('Content-Type', 'image/jpeg').send(await cameraPhoto())).status,
    ).toBe(401);
  });

  it('remover apaga de verdade; sem foto, 404', async () => {
    const agent = await uploadAvatar(PATIENT);

    expect((await agent.delete('/profile/avatar')).status).toBe(204);
    expect(await prisma.userAvatar.count()).toBe(0);
    expect((await agent.get('/profile/avatar')).status).toBe(404);
    expect((await agent.delete('/profile/avatar')).status).toBe(404);
  });

  it('sai junto com a conta', async () => {
    await uploadAvatar(PATIENT);
    await prisma.therapistLink.deleteMany();
    await prisma.user.delete({ where: { id: patientId } });

    expect(await prisma.userAvatar.count()).toBe(0);
  });
});

describe('autorização (regra 1)', () => {
  it('terapeuta com vínculo ativo vê a foto do paciente, e a versão na lista e no resumo', async () => {
    await uploadAvatar(PATIENT);
    const therapist = await loginAgent(THERAPIST);

    const photo = await therapist.get(`/therapist/patients/${patientId}/avatar`);
    expect(photo.status).toBe(200);
    expect(photo.headers['content-type']).toBe('image/webp');
    const version = (await therapist.get('/links/patients')).body.patients[0].avatarVersion;
    expect(version).toEqual(expect.any(String));
    expect((await therapist.get(`/therapist/patients/${patientId}`)).body.patient.avatarVersion).toBe(version);
  });

  it('sem vínculo, com vínculo desfeito ou sem perfil de terapeuta: 403', async () => {
    await uploadAvatar(PATIENT);
    const other = await loginAgent(OTHER_THERAPIST);
    expect((await other.get(`/therapist/patients/${patientId}/avatar`)).status).toBe(403);

    const patientAsTherapist = await loginAgent(OTHER_PATIENT);
    expect((await patientAsTherapist.get(`/therapist/patients/${patientId}/avatar`)).status).toBe(403);

    await prisma.therapistLink.updateMany({ data: { revokedAt: new Date() } });
    const formerTherapist = await loginAgent(THERAPIST);
    expect((await formerTherapist.get(`/therapist/patients/${patientId}/avatar`)).status).toBe(403);
  });

  it('a terapeuta nunca escreve a foto do paciente: 403 mesmo com vínculo', async () => {
    const therapist = await loginAgent(THERAPIST);
    const path = `/therapist/patients/${patientId}/avatar`;

    expect((await therapist.put(path).set('Content-Type', 'image/jpeg').send(await cameraPhoto())).status).toBe(403);
    expect((await therapist.delete(path)).status).toBe(403);
    expect((await request(app).get(path)).status).toBe(401);
    expect(await prisma.userAvatar.count()).toBe(0);
  });

  it('o paciente vê a foto da terapeuta vinculada, e só dela', async () => {
    await uploadAvatar(THERAPIST);
    const patient = await loginAgent(PATIENT);

    expect((await patient.get('/link')).body.link.therapist.avatarVersion).toEqual(expect.any(String));
    const photo = await patient.get('/link/therapist/avatar');
    expect(photo.status).toBe(200);
    // /profile/avatar é sempre a própria foto: a paciente não tem.
    expect((await patient.get('/profile/avatar')).status).toBe(404);

    // Depois de desfazer o vínculo, a paciente não vê mais a foto da antiga terapeuta.
    expect((await patient.post('/link/revoke')).status).toBe(204);
    expect((await patient.get('/link/therapist/avatar')).body.error.code).toBe('NO_ACTIVE_LINK');

    const unlinked = await loginAgent(OTHER_PATIENT);
    expect((await unlinked.get('/link/therapist/avatar')).body.error.code).toBe('NO_ACTIVE_LINK');
    const therapistOnly = await loginAgent(OTHER_THERAPIST);
    expect((await therapistOnly.get('/link/therapist/avatar')).status).toBe(403);
    expect((await request(app).get('/link/therapist/avatar')).status).toBe(401);
  });

  it('fale com a equipe (#332): só profissional logada envia; paciente ou sem sessão não envia', async () => {
    const payload = { topic: 'REVISAO_TEXTOS', message: 'Sugiro ajustar o texto da tela de planos.' };

    expect((await request(app).post('/profile/team-contact').send(payload)).status).toBe(401);

    const patient = await loginAgent(PATIENT);
    const forbidden = await patient.post('/profile/team-contact').send(payload);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('THERAPIST_PROFILE_REQUIRED');
    expect(mailer.sent).toHaveLength(0);

    const therapist = await loginAgent(THERAPIST);
    expect((await therapist.post('/profile/team-contact').send({ ...payload, userId: patientId })).status).toBe(400);
    expect(mailer.sent).toHaveLength(0);

    const allowed = await therapist.post('/profile/team-contact').send(payload);
    expect(allowed.status).toBe(204);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({
      to: 'suporte@minhafaisca.com.br',
      replyTo: THERAPIST,
      subject: '[Faísca · Equipe] Revisão de textos — Tereza Fictícia',
    });
    expect(mailer.sent[0]?.text).toContain('De: Tereza Fictícia (Psicóloga) · terapeuta@faisca.test');
    expect(mailer.sent[0]?.text).toContain('Sugiro ajustar o texto da tela de planos.');
  });
});

describe('fale com a equipe (#332, DEC-142)', () => {
  it('valida assunto e tamanho da mensagem (10 a 2000 caracteres) e escapa HTML', async () => {
    const therapist = await loginAgent(THERAPIST);

    expect((await therapist.post('/profile/team-contact').send({ topic: 'OUTRO', message: 'Mensagem válida aqui.' })).status).toBe(400);
    expect((await therapist.post('/profile/team-contact').send({ topic: 'DUVIDA', message: '   curta   ' })).status).toBe(400);
    expect((await therapist.post('/profile/team-contact').send({ topic: 'DUVIDA', message: 'a'.repeat(2001) })).status).toBe(400);

    const res = await therapist.post('/profile/team-contact').send({
      topic: 'SUGESTAO',
      message: '  Olá <script>alert(1)</script> & equipe!  ',
    });
    expect(res.status).toBe(204);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]?.html).toContain('Olá &lt;script&gt;alert(1)&lt;/script&gt; &amp; equipe!');
    expect(mailer.sent[0]?.html).not.toContain('<script>');
  });

  it('limita a 5 envios por hora por conta e retorna 502 se o envio de e-mail falhar', async () => {
    const therapist = await loginAgent(THERAPIST);
    const payload = { topic: 'PROBLEMA', message: 'O botão de carregar mais demorou para responder.' };

    mailer.sendError = new Error('Falha simulada');
    const failed = await therapist.post('/profile/team-contact').send(payload);
    expect(failed.status).toBe(502);
    expect(failed.body.error.code).toBe('EMAIL_SEND_FAILED');

    mailer.sendError = null;
    for (let i = 0; i < 4; i++) {
      expect((await therapist.post('/profile/team-contact').send(payload)).status).toBe(204);
    }
    const limited = await therapist.post('/profile/team-contact').send(payload);
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
