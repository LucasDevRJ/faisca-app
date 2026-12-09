import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { runInline } from '../../lib/background.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';

// Gaveta de frases (DEC-168; para qualquer perfil desde a DEC-171). Dados fictícios (regra 5).
const PASSWORD = 'senha-ficticia-123';
const PATIENT = 'paciente@faisca.test';
const OTHER_PATIENT = 'outro@faisca.test';
const THERAPIST = 'psicologa@faisca.test';

let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  await resetDatabase();
  app = createApp({ mailer: new FakeMailer(), runAfterResponse: runInline });
  await createConfirmedUser({ email: PATIENT });
  await createConfirmedUser({ email: OTHER_PATIENT });
  await createConfirmedUser({ email: THERAPIST, patient: false, therapist: true });
});

async function loginAgent(email = PATIENT) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
}

describe('autorização (regra 1)', () => {
  it('sem sessão retorna 401 em todas as rotas da gaveta', async () => {
    expect((await request(app).get('/phrases/favorites')).status).toBe(401);
    expect((await request(app).put('/phrases/favorites/f01')).status).toBe(401);
    expect((await request(app).delete('/phrases/favorites/f01')).status).toBe(401);
    expect(await prisma.favoritePhrase.count()).toBe(0);
  });

  it('conta só de profissional guarda e tira na própria gaveta (DEC-171)', async () => {
    const therapist = await loginAgent(THERAPIST);
    expect((await therapist.get('/phrases/favorites')).body).toEqual({ phraseIds: [] });
    expect((await therapist.put('/phrases/favorites/f31')).body).toEqual({ phraseIds: ['f31'] });
    expect((await therapist.get('/phrases/favorites')).body).toEqual({ phraseIds: ['f31'] });
    expect((await therapist.delete('/phrases/favorites/f31')).body).toEqual({ phraseIds: [] });

    const owner = await prisma.user.findUniqueOrThrow({ where: { email: THERAPIST } });
    await therapist.put('/phrases/favorites/f32');
    expect(await prisma.favoritePhrase.findMany({ select: { userId: true, phraseId: true } })).toEqual([
      { userId: owner.id, phraseId: 'f32' },
    ]);
  });

  it('profissional vinculada não vê nem altera a gaveta do paciente, e o paciente não vê a dela', async () => {
    const patient = await loginAgent(PATIENT);
    const therapist = await loginAgent(THERAPIST);
    const patientUser = await prisma.user.findUniqueOrThrow({ where: { email: PATIENT } });
    const therapistUser = await prisma.user.findUniqueOrThrow({ where: { email: THERAPIST } });
    // Vínculo ativo com todas as áreas liberadas: nem assim a gaveta do paciente fica visível.
    await createTestLink({ patientId: patientUser.id, therapistId: therapistUser.id });
    await patient.put('/phrases/favorites/f07');
    await therapist.put('/phrases/favorites/f33');

    // Cada uma lê só a própria gaveta, mesmo com o vínculo ativo.
    expect((await therapist.get('/phrases/favorites')).body).toEqual({ phraseIds: ['f33'] });
    expect((await patient.get('/phrases/favorites')).body).toEqual({ phraseIds: ['f07'] });
    // Tirar a frase que só o paciente guardou não mexe na gaveta dele.
    expect((await therapist.delete('/phrases/favorites/f07')).body).toEqual({ phraseIds: ['f33'] });
    expect((await patient.get('/phrases/favorites')).body).toEqual({ phraseIds: ['f07'] });
    // Nem pelo corpo dá para apontar a conta do paciente.
    expect((await therapist.put('/phrases/favorites/f01').send({ patientId: patientUser.id })).status).toBe(400);
    expect((await therapist.delete('/phrases/favorites/f07').send({ patientId: patientUser.id })).status).toBe(400);
    expect((await patient.get('/phrases/favorites')).body).toEqual({ phraseIds: ['f07'] });
  });

  it('conta com os dois perfis tem uma gaveta só', async () => {
    await createConfirmedUser({ email: 'dois-perfis@faisca.test', patient: true, therapist: true });
    const both = await loginAgent('dois-perfis@faisca.test');
    await both.put('/phrases/favorites/f07');
    await both.put('/phrases/favorites/f31');
    expect((await both.get('/phrases/favorites')).body).toEqual({ phraseIds: ['f31', 'f07'] });
    expect(await prisma.favoritePhrase.count()).toBe(2);
  });

  it('cada paciente lê e altera só a própria gaveta', async () => {
    const patientA = await loginAgent(PATIENT);
    const patientB = await loginAgent(OTHER_PATIENT);
    await patientA.put('/phrases/favorites/f07');
    await patientB.put('/phrases/favorites/f12');

    expect((await patientA.get('/phrases/favorites')).body).toEqual({ phraseIds: ['f07'] });
    expect((await patientB.get('/phrases/favorites')).body).toEqual({ phraseIds: ['f12'] });

    // Tirar a frase que só a outra pessoa guardou não mexe na gaveta dela.
    expect((await patientA.delete('/phrases/favorites/f12')).body).toEqual({ phraseIds: ['f07'] });
    expect((await patientB.get('/phrases/favorites')).body).toEqual({ phraseIds: ['f12'] });
  });

  it('userId ou patientId no corpo retornam 400, sem gravar', async () => {
    const agent = await loginAgent();
    const other = await prisma.user.findUniqueOrThrow({ where: { email: OTHER_PATIENT } });
    expect((await agent.put('/phrases/favorites/f01').send({ userId: other.id })).status).toBe(400);
    expect((await agent.put('/phrases/favorites/f01').send({ patientId: other.id })).status).toBe(400);
    expect((await agent.delete('/phrases/favorites/f01').send({ userId: other.id })).status).toBe(400);
    expect(await prisma.favoritePhrase.count()).toBe(0);
  });

  it('caso permitido: a resposta traz só os códigos, sem userId', async () => {
    const agent = await loginAgent();
    const res = await agent.put('/phrases/favorites/f03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ phraseIds: ['f03'] });
    expect(JSON.stringify(res.body)).not.toMatch(/userId/);
  });
});

describe('gaveta de frases', () => {
  it('guardar é idempotente, a mais recente vem primeiro e tirar some da lista', async () => {
    const agent = await loginAgent();
    await agent.put('/phrases/favorites/f01');
    await new Promise((resolve) => setTimeout(resolve, 5));
    await agent.put('/phrases/favorites/f30');
    expect((await agent.put('/phrases/favorites/f01')).body).toEqual({ phraseIds: ['f30', 'f01'] });
    expect(await prisma.favoritePhrase.count()).toBe(2);

    expect((await agent.delete('/phrases/favorites/f30')).body).toEqual({ phraseIds: ['f01'] });
    // Tirar de novo não é erro.
    expect((await agent.delete('/phrases/favorites/f30')).status).toBe(200);
  });

  it('código fora do formato retorna 400', async () => {
    const agent = await loginAgent();
    for (const bad of ['f1', 'f001', 'x01', 'F01', 'f0a']) {
      expect((await agent.put(`/phrases/favorites/${bad}`)).status).toBe(400);
    }
    expect(await prisma.favoritePhrase.count()).toBe(0);
  });

  it('o banco recusa código fora do formato (CHECK, segunda linha de defesa)', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: PATIENT } });
    await expect(prisma.favoritePhrase.create({ data: { userId: user.id, phraseId: 'qualquer' } })).rejects.toThrow();
  });

  it('excluir a conta apaga a gaveta junto', async () => {
    const agent = await loginAgent();
    await agent.put('/phrases/favorites/f05');
    const user = await prisma.user.findUniqueOrThrow({ where: { email: PATIENT } });
    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.favoritePhrase.count()).toBe(0);
  });
});
