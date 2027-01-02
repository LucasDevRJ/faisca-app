import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { createDetachedRunner } from '../../lib/background.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { readSessionToken, SESSION_COOKIE } from '../../lib/session.js';
import { generateVapidKeys } from '../../lib/web-push.js';
import { createConfirmedUser, resetDatabase } from '../../test/db.js';
import { FakeMailer } from '../../test/fake-mailer.js';
import { FakePushSender } from '../../test/fake-push-sender.js';
import { prunePasswordFailures } from './password-check.js';

// Senha errada com a conta aberta (DEC-209). Os registros de sessão do Consultório ficam no practice-notes.test.ts.
// Dados fictícios (regra 5).
const PASSWORD = 'senha-ficticia-123';
const WRONG = 'senha-errada-456';
const PATIENT = 'paciente@faisca.test';
const OTHER = 'outra@faisca.test';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
// 12/01/2027, 14:20 em Brasília.
const NOW = new Date('2027-01-12T17:20:00Z');
const LOCKED_MESSAGE =
  'Foram muitas senhas erradas neste aparelho. Para tentar de novo, saia da conta e entre outra vez. Se não lembra a senha, toque em "Esqueci minha senha" na tela de entrada.';
const NOT_YOU =
  'Se não foi você, crie uma senha nova agora: saia da conta, se ela estiver aberta, e toque em "Esqueci minha senha" na tela de entrada. A senha nova tira da sua conta todos os aparelhos conectados.';

let mailer: FakeMailer;
let pushSender: FakePushSender;
let runner: ReturnType<typeof createDetachedRunner>;
let app: ReturnType<typeof createApp>;
let patientId: string;

// Outra instância começa com os contadores em memória zerados, como depois de um deploy.
const newApp = () => createApp({ mailer, pushSender, runAfterResponse: runner.run });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  await resetDatabase();
  mailer = new FakeMailer();
  pushSender = new FakePushSender();
  runner = createDetachedRunner();
  app = newApp();
  patientId = (await createConfirmedUser({ name: 'Paula <Fictícia>', email: PATIENT })).id;
});

afterEach(async () => {
  await runner.idle(5000);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function device(email = PATIENT) {
  const res = await request(app).post('/auth/login').set('User-Agent', ANDROID_CHROME).send({ email, password: PASSWORD }).expect(200);
  const cookie = new RegExp(`${SESSION_COOKIE}=[^;]+`).exec(String(res.headers['set-cookie']))![0];
  const { userId, sessionId } = (await readSessionToken(cookie.slice(SESSION_COOKIE.length + 1)))!;
  return { cookie, userId, sessionId };
}
type Device = Awaited<ReturnType<typeof device>>;

const post = ({ cookie }: Device, path: string, body: object, target = app) =>
  request(target).post(path).set('Cookie', cookie).set('User-Agent', ANDROID_CHROME).send(body);
const logoutAll = (from: Device, password: string, target = app) => post(from, '/auth/logout-all', { password }, target);

// Como se aquele aparelho já tivesse errado antes: pela API, cada erro custaria uma conferência de senha.
async function failedBefore({ userId, sessionId }: Device, failures: number, lastFailedAt = new Date()) {
  const key = { userId, sessionId };
  const data = { failures, lastFailedAt };
  await prisma.passwordFailure.upsert({ where: { userId_sessionId: key }, create: { ...key, ...data }, update: data });
}
const failuresOf = async ({ userId, sessionId }: Device) =>
  (await prisma.passwordFailure.findUnique({ where: { userId_sessionId: { userId, sessionId } } }))?.failures ?? 0;

// Só os avisos de senha errada: o de login novo (DEC-091) tem os próprios testes.
async function warnings() {
  await runner.idle(5000);
  return mailer.sent.filter(({ subject }) => subject !== 'Novo acesso à sua conta no Faísca');
}

async function subscribe(userId: string, endpoint: string, sessionId: string | null) {
  await prisma.pushSubscription.create({
    data: { userId, endpoint, sessionId, p256dh: generateVapidKeys().publicKey, auth: 'YXV0aC1maWN0aWNpYQ' },
  });
}

describe('senha errada com a conta aberta (DEC-209)', () => {
  it('no 10º erro seguido, mesmo com dias entre eles, avisa uma vez e aquele aparelho espera 15 minutos', async () => {
    const phone = await device();
    await failedBefore(phone, 9, new Date(NOW.getTime() - 3 * DAY));

    const tenth = await logoutAll(phone, WRONG).expect(400);
    expect(tenth.body.error).toEqual({ code: 'INVALID_PASSWORD', message: 'A senha não confere.' });
    const [email, ...others] = await warnings();
    expect(others).toEqual([]);
    expect(email).toMatchObject({ to: PATIENT, subject: 'Várias senhas erradas na sua conta do Faísca' });
    expect(email!.text.split('\n\n')).toEqual([
      'Olá, Paula <Fictícia>.',
      'Algumas ações do Faísca pedem a senha de novo, mesmo com a conta aberta. Nelas, a senha foi digitada errada 10 vezes seguidas. A última foi em 12/01/2027, às 14:20 (horário de Brasília), pelo Chrome no Android.',
      'Por segurança, aquele aparelho precisa esperar 15 minutos para tentar de novo. A conta continua aberta nele.',
      'Se foi você, está tudo certo. Se não lembra a senha, dá para criar uma nova em "Esqueci minha senha", na tela de entrada.',
      NOT_YOU,
    ]);
    // Sem link, para não servir de isca, e com o nome tratado como texto.
    expect(email!.html).toContain('Paula &lt;Fictícia&gt;');
    for (const body of [email!.text, email!.html]) expect(body).not.toMatch(/https?:|href/);

    // Nem a senha certa passa antes da hora, e insistir não adia o fim da espera.
    for (const minutes of [0, 14.9]) {
      vi.setSystemTime(NOW.getTime() + minutes * MINUTE);
      expect((await logoutAll(phone, PASSWORD).expect(429)).body.error.code).toBe('TOO_MANY_REQUESTS');
    }
    vi.setSystemTime(NOW.getTime() + 15 * MINUTE);
    await logoutAll(phone, WRONG).expect(400);
    expect(await failuresOf(phone)).toBe(11);
    expect(await warnings()).toHaveLength(1);
    await logoutAll(phone, PASSWORD).expect(204);
    expect(await prisma.passwordFailure.count()).toBe(0);
  });

  it('no 20º, só sair da conta e entrar de novo devolve as tentativas; esperar ou guardar o cookie não', async () => {
    const phone = await device();
    await failedBefore(phone, 19);

    const last = await logoutAll(phone, WRONG).expect(429);
    expect(last.body.error).toEqual({ code: 'PASSWORD_LOCKED', message: LOCKED_MESSAGE });
    const [email, ...others] = await warnings();
    expect(others).toEqual([]);
    expect(email).toMatchObject({ to: PATIENT, subject: 'Um aparelho parou de aceitar a senha da sua conta do Faísca' });
    expect(email!.text.split('\n\n')).toEqual([
      'Olá, Paula <Fictícia>.',
      'A senha da sua conta continuou sendo digitada errada no mesmo aparelho: já foram 20 vezes seguidas. A última foi em 12/01/2027, às 14:20 (horário de Brasília), pelo Chrome no Android.',
      'Por segurança, aquele aparelho só volta a aceitar a senha depois de sair da conta e entrar de novo. A conta continua aberta nele.',
      'Se foi você, saia da conta e entre de novo. Se não lembra a senha, dá para criar uma nova em "Esqueci minha senha", na tela de entrada.',
      NOT_YOU,
    ]);
    await request(app).get('/auth/me').set('Cookie', phone.cookie).expect(200);

    vi.setSystemTime(NOW.getTime() + 20 * DAY);
    const refused = async () => expect((await logoutAll(phone, PASSWORD).expect(429)).body.error.code).toBe('PASSWORD_LOCKED');
    await refused();
    await request(app).post('/auth/logout').set('Cookie', phone.cookie).expect(204);
    // O token copiado antes de sair ainda vale (#558): se sair zerasse a conta, ele teria tentativas sem fim.
    await refused();
    await logoutAll(await device(), PASSWORD).expect(204);
    expect(await warnings()).toHaveLength(1);
  });

  it('a senha certa zera a conta do aparelho, sem aviso, até na 10ª e na 20ª tentativa', async () => {
    const phone = await device();
    for (const failures of [1, 9, 19]) {
      await failedBefore(phone, failures);
      // Senha certa e nova igual à atual: recusado por outro motivo, então nada muda na conta.
      const res = await post(phone, '/auth/change-password', { currentPassword: PASSWORD, newPassword: PASSWORD }).expect(400);
      expect(res.body.error.code).toBe('SAME_PASSWORD');
      expect(await failuresOf(phone)).toBe(0);
    }
    expect(await warnings()).toEqual([]);
  });

  it('cada aparelho tem a própria conta: quem erra num não impede a dona de tirá-lo pelo outro, nem barra outra pessoa', async () => {
    await createConfirmedUser({ name: 'Outra Fictícia', email: OTHER });
    const [stolen, owner, stranger] = [await device(), await device(), await device(OTHER)];
    await failedBefore(stolen, 20);
    await failedBefore(owner, 3);
    await logoutAll(stolen, PASSWORD).expect(429);
    await logoutAll(stranger, PASSWORD).expect(204);
    await logoutAll(owner, PASSWORD).expect(204);
    await request(app).get('/auth/me').set('Cookie', stolen.cookie).expect(401);
  });

  it.each<[string, (password: string) => object]>([
    ['/auth/delete-account', (password) => ({ password })],
    ['/auth/logout-all', (password) => ({ password })],
    ['/auth/change-password', (password) => ({ currentPassword: password, newPassword: 'senha-nova-ficticia-789' })],
    ['/auth/2fa/setup', (password) => ({ password, method: 'TOTP' })],
    ['/auth/2fa/recovery-codes', (password) => ({ password, via: 'RECOVERY', otp: 'ABCD-EFGH' })],
    ['/auth/2fa/disable', (password) => ({ password, via: 'RECOVERY', otp: 'ABCD-EFGH' })],
    ['/account/export/authorize', (password) => ({ password })],
  ])('%s: o erro entra na conta do aparelho e, com ele barrado, nem a senha certa faz efeito', async (path, body) => {
    const phone = await device();
    // Só a cópia da conta confere este par de cookie e cabeçalho; as outras rotas o ignoram.
    const csrf = await request(app).get('/account/export/csrf').set('Cookie', phone.cookie).expect(200);
    const cookies = [phone.cookie, String(csrf.headers['set-cookie']).split(';')[0]].join('; ');
    const send = (password: string) =>
      post(phone, path, body(password)).set('Cookie', cookies).set('X-CSRF-Token', csrf.body.csrfToken);
    // O login ainda marca a conta depois de responder (hasLoggedIn).
    await runner.idle(5000);
    const before = await prisma.user.findUniqueOrThrow({ where: { id: patientId } });

    expect((await send(WRONG).expect(400)).body.error.code).toBe('INVALID_PASSWORD');
    expect(await failuresOf(phone)).toBe(1);
    await failedBefore(phone, 20);
    const refused = await send(PASSWORD).expect(429);
    expect(refused.body.error.code).toBe('PASSWORD_LOCKED');
    expect(refused.headers['set-cookie']).toBeUndefined();
    expect(await prisma.user.findUniqueOrThrow({ where: { id: patientId } })).toEqual(before);
  });

  it('confirmar o código para ligar as duas etapas não pede a senha, mas também é recusado no aparelho barrado', async () => {
    const phone = await device();
    await failedBefore(phone, 20);
    const refused = await post(phone, '/auth/2fa/setup/confirm', { otp: '123456' }).expect(429);
    expect(refused.body.error.code).toBe('PASSWORD_LOCKED');
  });

  it('sem sessão: 401, e nada entra na conta', async () => {
    await request(app).post('/auth/logout-all').send({ password: WRONG }).expect(401);
    expect(await prisma.passwordFailure.count()).toBe(0);
  });

  it('pedidos juntos, mesmo depois de um deploy, não passam do limite nem avisam duas vezes', async () => {
    const stolen = await device();
    // Duas instâncias recém-criadas: os limites em memória, sozinhos, deixariam passar os doze pedidos.
    const burst = async () => {
      const apps = [newApp(), newApp()];
      const answers = await Promise.all(Array.from({ length: 12 }, (_, index) => logoutAll(stolen, WRONG, apps[index % 2])));
      const codes = answers.map(({ body }) => body.error.code as string);
      return (code: string) => codes.filter((value) => value === code).length;
    };

    await failedBefore(stolen, 7);
    const first = await burst();
    expect([first('INVALID_PASSWORD'), first('TOO_MANY_REQUESTS')]).toEqual([3, 9]);
    expect(await failuresOf(stolen)).toBe(10);
    await logoutAll(stolen, PASSWORD, newApp()).expect(429);

    await failedBefore(stolen, 17);
    const second = await burst();
    expect([second('INVALID_PASSWORD'), second('PASSWORD_LOCKED')]).toEqual([2, 10]);
    expect(await failuresOf(stolen)).toBe(20);
    expect((await warnings()).map(({ subject }) => subject)).toEqual([
      'Várias senhas erradas na sua conta do Faísca',
      'Um aparelho parou de aceitar a senha da sua conta do Faísca',
    ]);
  });

  it('insistir num aparelho barrado não gasta as tentativas dos outros', async () => {
    const [stolen, owner] = [await device(), await device()];
    await failedBefore(stolen, 20);
    for (let attempt = 0; attempt < 31; attempt += 1) await logoutAll(stolen, WRONG).expect(429);
    await logoutAll(owner, PASSWORD).expect(204);
  });

  it('a notificação vai só para os outros aparelhos da conta, sem dizer nada além do necessário', async () => {
    const otherId = (await createConfirmedUser({ name: 'Olga Fictícia', email: OTHER })).id;
    const [phone, laptop] = [await device(), await device()];
    await runner.idle(5000);
    pushSender.sent.length = 0;
    await subscribe(patientId, 'https://push.faisca.test/este', phone.sessionId);
    await subscribe(patientId, 'https://push.faisca.test/outro', laptop.sessionId);
    await subscribe(patientId, 'https://push.faisca.test/antigo', null);
    await subscribe(patientId, 'https://push.faisca.test/vencido', 'sessao-ficticia');
    await subscribe(otherId, 'https://push.faisca.test/outra-conta', 'sessao-ficticia-2');
    pushSender.setOutcomeForEndpoint('https://push.faisca.test/vencido', 'expired');

    await failedBefore(phone, 9);
    await logoutAll(phone, WRONG).expect(400);
    await warnings();

    expect(pushSender.sent.map(({ target }) => target.endpoint).sort())
      .toEqual(['https://push.faisca.test/antigo', 'https://push.faisca.test/outro']);
    for (const { message } of pushSender.sent) {
      expect(message).toEqual({
        title: 'Faísca',
        body: 'A senha da sua conta foi digitada errada várias vezes. Se não foi você, troque a senha em Conta.',
        url: '/conta#seguranca',
      });
    }
    // A inscrição vencida some; as outras ficam, inclusive a deste aparelho.
    expect(await prisma.pushSubscription.count({ where: { endpoint: { contains: 'vencido' } } })).toBe(0);
    expect(await prisma.pushSubscription.count()).toBe(4);
  });

  it('no máximo 5 e-mails por conta em 24 horas; a notificação continua saindo', async () => {
    const phone = await device();
    await subscribe(patientId, 'https://push.faisca.test/outro', 'sessao-ficticia');
    const tenthError = async () => {
      await failedBefore(phone, 9);
      await logoutAll(phone, WRONG).expect(400);
    };
    for (let times = 0; times < 6; times += 1) await tenthError();
    expect(await warnings()).toHaveLength(5);
    expect(pushSender.sent).toHaveLength(6);

    vi.setSystemTime(NOW.getTime() + DAY);
    await tenthError();
    expect(await warnings()).toHaveLength(6);
  });

  it('se o e-mail falhar, o aparelho continua barrado; o log leva só o id da conta e o número de erros', async () => {
    const calls = (['debug', 'info', 'warn', 'error'] as const).map((level) => vi.spyOn(logger, level).mockImplementation(() => undefined).mock);
    const phone = await device();
    await runner.idle(5000);
    mailer.sendError = new Error(`Falha fictícia para ${PATIENT}`);
    await failedBefore(phone, 9);
    await logoutAll(phone, WRONG).expect(400);
    await runner.idle(5000);
    await logoutAll(phone, PASSWORD).expect(429);

    const logged = calls.flatMap((mock) => mock.calls);
    expect(logged).toContainEqual([{ userId: patientId, failures: 10 }, 'Senha errada várias vezes com a conta aberta']);
    for (const secret of [PASSWORD, WRONG, PATIENT, 'Paula', phone.sessionId, phone.cookie]) {
      expect(JSON.stringify(logged)).not.toContain(secret);
    }
  });

  it('se o banco falhar ao fechar os registros de sessão, o aviso sai mesmo assim, e o aparelho continua barrado', async () => {
    const phone = await device();
    await failedBefore(phone, 9);
    vi.spyOn(prisma.practiceNotesAccess, 'deleteMany').mockRejectedValueOnce(new Error('banco fora'));
    await logoutAll(phone, WRONG).expect(500);
    expect(await warnings()).toHaveLength(1);
    await logoutAll(phone, PASSWORD).expect(429);
  });

  it('o banco recusa contagem fora de 1 a 20, e excluir a conta apaga os erros de todos os aparelhos', async () => {
    const [phone, laptop] = [await device(), await device()];
    for (const failures of [0, 21]) await expect(failedBefore(phone, failures)).rejects.toThrow();
    await failedBefore(phone, 4);
    await failedBefore(laptop, 20);
    await post(phone, '/auth/delete-account', { password: PASSWORD }).expect(204);
    expect(await prisma.passwordFailure.count()).toBe(0);
  });

  it('a limpeza diária apaga só o que passou de 30 dias desde o último erro', async () => {
    const [phone, laptop] = [await device(), await device()];
    await failedBefore(phone, 20, new Date(NOW.getTime() - 30 * DAY));
    await failedBefore(laptop, 20, new Date(NOW.getTime() - 30 * DAY + MINUTE));
    expect(await prunePasswordFailures()).toBe(1);
    expect([await failuresOf(phone), await failuresOf(laptop)]).toEqual([0, 20]);
  });
});
