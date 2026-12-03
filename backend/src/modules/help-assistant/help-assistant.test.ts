import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { HELP_CONSENT_VERSION } from './help-assistant.schema.js';
import { createHelpAssistantService } from './help-assistant.service.js';
import { dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';

const input = { question: 'Como ligo dois registros?', accepted: true, consentVersion: HELP_CONSENT_VERSION } as const;
const provider = vi.fn(async () => ({ answer: 'Use Ligar a outro registro.', sources: ['ligar-registros'] }));
let app: ReturnType<typeof createApp>;
beforeEach(async () => {
  await resetDatabase();
  provider.mockClear();
  app = createApp({ mailer: new FakeMailer(), helpProvider: provider });
});
async function login(therapist = false) {
  const user = await createConfirmedUser({ email: therapist ? 'ajuda-profissional@faisca.test' : 'ajuda-paciente@faisca.test', patient: !therapist, therapist });
  const agent = request.agent(app);
  const session = await agent.post('/auth/login').send({ email: user.email, password: 'senha-ficticia-123' });
  expect(session.status).toBe(200);
  const token = await agent.get('/help/csrf');
  expect(token.status).toBe(200);
  agent.set('X-CSRF-Token', token.body.csrfToken);
  return { user, agent, csrfToken: token.body.csrfToken as string, sessionCookie: String(session.headers['set-cookie']?.[0]).split(';')[0]! };
}

describe('autorização e consentimento da ajuda', () => {
  it('exige sessão antes de consultar o provedor', async () => {
    expect((await request(app).post('/help/ask').send(input)).status).toBe(401);
    expect(provider).not.toHaveBeenCalled();
  });
  it.each([false, true])('atende a própria conta, com perfil profissional %s', async (therapist) => {
    const { user, agent } = await login(therapist);
    const response = await agent.post('/help/ask').send(input);
    expect(response.status).toBe(200);
    expect(response.body.sources).toEqual([{ title: 'Ligar registros', href: '/como-funciona#ligar-registros' }]);
    expect(response.body.answer).toMatch(/^Achei isto no guia:\n\nSe você é paciente/);
    expect(response.body.answer).toContain('Toque em Ligar a outro registro');
    expect(response.body.answer).not.toContain('intensidade mínima');
    expect(provider).toHaveBeenCalledExactlyOnceWith(input.question);
    const usage = await prisma.helpAssistantUsage.findFirstOrThrow({ where: { userId: user.id } });
    expect(usage.count).toBe(1);
    expect(usage.consentVersion).toBe(HELP_CONSENT_VERSION);
    expect(Object.keys(usage)).not.toContain('question');
  });
  it('rejeita aceite ausente, versão errada, excesso de texto e identificação de paciente no corpo', async () => {
    const { agent } = await login();
    expect((await agent.post('/help/ask').send({ ...input, accepted: false })).status).toBe(400);
    expect((await agent.post('/help/ask').send({ ...input, consentVersion: 'antiga' })).status).toBe(400);
    expect((await agent.post('/help/ask').send({ ...input, patientId: 'outra-pessoa' })).status).toBe(400);
    expect(provider).not.toHaveBeenCalled();
  });
  it('mantém a ajuda indisponível quando a integração está desligada', async () => {
    app = createApp({ mailer: new FakeMailer() });
    const { agent } = await login();
    const response = await agent.post('/help/ask').send(input);
    expect(response.status).toBe(503);
    expect(response.body.error.message).toBe('Não estou disponível agora. O guia Como funciona continua aberto para você.');
    expect(provider).not.toHaveBeenCalled();
  });
  it('rejeita token ausente, alterado e token copiado de outra sessão antes de consumir cota', async () => {
    const { user, agent, sessionCookie } = await login();
    const other = await login(true);
    expect((await request(app).get('/help/csrf')).status).toBe(401);
    expect((await request(app).post('/help/ask').set('Cookie', sessionCookie).send(input)).status).toBe(403);
    expect((await agent.post('/help/ask').set('X-CSRF-Token', 'alterado').send(input)).status).toBe(403);
    expect((await request(app).post('/help/ask')
      .set('Cookie', [sessionCookie, `faisca_help_csrf=${other.csrfToken}`])
      .set('X-CSRF-Token', other.csrfToken).send(input)).status).toBe(403);
    expect(provider).not.toHaveBeenCalled();
    expect(await prisma.helpAssistantUsage.count({ where: { userId: user.id } })).toBe(0);
  });
  it('vincula o token a cada login e mantém emissões concorrentes da mesma sessão estáveis', async () => {
    const { user, agent, csrfToken, sessionCookie } = await login();
    const concurrent = await Promise.all([agent.get('/help/csrf'), agent.get('/help/csrf')]);
    expect(concurrent.map((response) => response.body.csrfToken)).toEqual([csrfToken, csrfToken]);
    expect(concurrent[0]!.headers['cache-control']).toBe('no-store');
    const anotherSession = request.agent(app);
    await anotherSession.post('/auth/login').send({ email: user.email, password: 'senha-ficticia-123' });
    const copied = (await anotherSession.get('/help/csrf')).body.csrfToken as string;
    expect(copied).not.toBe(csrfToken);
    const response = await request(app).post('/help/ask')
      .set('Cookie', [sessionCookie, `faisca_help_csrf=${copied}`])
      .set('X-CSRF-Token', copied).send(input);
    expect(response.status).toBe(403);
    expect(provider).not.toHaveBeenCalled();
  });
});

describe('cota persistente e resposta conferida', () => {
  it('mantém o encaminhamento clínico se o provedor também indicar um exemplo', async () => {
    const { user } = await login();
    const service = createHelpAssistantService(async () => ({ sources: ['exemplo-pensamento'], reason: 'clinico' }));
    const result = await service.ask(user.id, { ...input, question: 'Você consegue interpretar o meu relato?' });
    expect(result.sources).toEqual([]);
    expect(result.answer).toContain('Isso é para conversar com a sua profissional');
  });

  it('mostra os campos do exemplo fictício e sua fonte quando a pessoa pede um RPD preenchido', async () => {
    const { user } = await login();
    const service = createHelpAssistantService(async () => ({ sources: ['exemplo-pensamento'], reason: 'guia' }));
    const result = await service.ask(user.id, { ...input, question: 'Como fica um RPD preenchido?' });
    expect(result.answer.split('\n\n').slice(1).map((line) => line.split(' — ')[0])).toEqual([
      'Exemplo fictício de Pensamento preenchido',
      'Dia da situação', 'Situação', 'Pensamento automático', 'O quanto acredito nesse pensamento',
      'Emoções', 'Comportamento', 'Consequência', 'Explicação alternativa', 'Como me sinto agora',
    ]);
    expect(result.sources).toEqual([{
      title: 'Exemplo fictício de Pensamento preenchido', href: '/como-funciona#exemplo-pensamento',
    }]);
  });

  it.each([
    { question: 'Que app é esse?', source: 'o-que-e', text: 'aplicativo para registrar o que acontece entre consultas' },
    { question: 'De que jeito posso usar entre as consultas?', source: 'entre-consultas', text: 'Quero conversar na próxima sessão' },
    { question: 'Quais recursos tem?', source: 'funcionalidades', text: 'busque e ligue registros' },
  ])('monta a resposta aprovada do guia para $question', async ({ question, source, text }) => {
    const { user } = await login();
    const service = createHelpAssistantService(async () => ({ sources: [source], reason: 'guia' }));
    const result = await service.ask(user.id, { ...input, question });
    expect(result.answer).toContain(text);
    expect(result.sources.map(({ href }) => href)).toEqual([`/como-funciona#${source}`]);
  });

  it('reserva só as dez primeiras solicitações mesmo simultâneas, separando contas', async () => {
    const { user } = await login();
    const other = await createConfirmedUser({ email: 'outra-ajuda@faisca.test' });
    const service = createHelpAssistantService(provider);
    const results = await Promise.allSettled(Array.from({ length: 12 }, () => service.ask(user.id, input)));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(10);
    const refused = results.filter((result) => result.status === 'rejected').map((result) => result.reason);
    expect(refused).toHaveLength(2);
    for (const error of refused) {
      expect(error).toMatchObject({ code: 'HELP_DAILY_LIMIT', message: 'Por hoje, foram as 10 perguntas. Amanhã a gente continua! Enquanto isso, o guia Como funciona fica aberto para você.' });
    }
    expect(provider).toHaveBeenCalledTimes(10);
    expect(await service.ask(other.id, input)).toHaveProperty('answer');
  });
  it('um contador de ontem não impede o uso hoje e a exclusão da conta apaga a cota', async () => {
    const { user } = await login();
    const yesterday = dateOnlyToDate(todayInAppZone());
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    await prisma.helpAssistantUsage.create({ data: { userId: user.id, day: yesterday, count: 10, consentVersion: HELP_CONSENT_VERSION } });
    await expect(createHelpAssistantService(provider).ask(user.id, input)).resolves.toHaveProperty('answer');
    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.helpAssistantUsage.count({ where: { userId: user.id } })).toBe(0);
  });
  it('rejeita fontes fora do guia e substitui respostas sem fonte pela orientação de suporte', async () => {
    const { user } = await login();
    const invalid = createHelpAssistantService(async () => ({ answer: 'Resposta fictícia', sources: ['https://exemplo.test'] }));
    await expect(invalid.ask(user.id, input)).rejects.toMatchObject({
      code: 'HELP_INVALID_SOURCE',
      message: 'Não consegui conferir essa resposta no guia. Tente perguntar de outro jeito ou abra o guia Como funciona.',
    });
    const unsupported = createHelpAssistantService(async () => ({ answer: 'Diagnóstico inventado', sources: [] }));
    const result = await unsupported.ask(user.id, input);
    expect(result.answer).toContain('suporte@minhafaisca.com.br');
    expect(result.answer).not.toContain('Diagnóstico');
  });
  it.each([
    ['clinico', 'Isso é para conversar com a sua profissional'],
    ['fora-do-app', 'eu ajudo só com o uso do Faísca'],
    ['sem-guia', 'suporte@minhafaisca.com.br'],
    ['guia', 'suporte@minhafaisca.com.br'],
    ['saudacao', 'Eu sou a Faísquinha, a assistente de IA do Faísca.'],
    ['agradecimento', 'Que bom que ajudou!'],
  ] as const)('sem fonte e com motivo %s, mostra só a frase aprovada do motivo (DEC-150 e DEC-151)', async (reason, expected) => {
    const { user } = await login();
    const service = createHelpAssistantService(async () => ({ answer: 'Texto livre inventado', sources: [], reason }));
    const result = await service.ask(user.id, input);
    expect(result.answer).toContain(expected);
    expect(result.answer).not.toContain('inventado');
    expect(result.answer).not.toContain('Achei isto no guia');
    expect(result.sources).toEqual([]);
  });
  it('preserva a fonte quando o motivo secundário não é clínico', async () => {
    const { user } = await login();
    const service = createHelpAssistantService(async () => ({ sources: ['vinculo'], reason: 'saudacao' }));
    const result = await service.ask(user.id, input);
    expect(result.answer).toMatch(/^Achei isto no guia:\n\nAbra Conta/);
    expect(result.sources).toEqual([{ title: 'Vínculo e privacidade', href: '/como-funciona#vinculo' }]);
  });
  it('recusa motivo fora da lista fixa', async () => {
    const { user } = await login();
    const service = createHelpAssistantService(async () => ({ sources: [], reason: 'texto livre' } as never));
    await expect(service.ask(user.id, input)).rejects.toThrow();
  });
  it('descarta texto inventado do provedor mesmo com fonte válida', async () => {
    const { user } = await login();
    const service = createHelpAssistantService(async () => ({ answer: 'Altere a dose do remédio.', sources: ['vinculo'] }));
    const result = await service.ask(user.id, input);
    expect(result.answer).toContain('Abra Conta e procure Quem me acompanha.');
    expect(result.answer).not.toContain('dose');
  });
});
