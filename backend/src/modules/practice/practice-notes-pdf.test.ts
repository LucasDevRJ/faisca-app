import PDFDocument from 'pdfkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env.js';
import { addDays, brazilianDate } from '../../lib/dates.js';
import { parseKeyRing } from '../../lib/encrypted-text.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { createTestLink } from '../../test/db.js';
import {
  ACCESS, bulkDrafts, COLLEAGUE, draft, emailsDone, ficha, finalNote, input, KEY_A, mailer, newDevice, notePatients, PASSWORD, PATIENT,
  professional, PSYCHOLOGIST, readRoutes, signIn, stored, TEXT, today, unlock, usePracticeNotes, WRONG_PASSWORD, writeRoutes,
  type Account, type Note,
} from '../../test/practice-notes.js';
import { sealNote } from './practice-notes-crypto.js';
import * as renderer from './practice-notes-pdf.js';
import { lockPracticeNotes } from './practice-patients.service.js';

// Registros de sessão em PDF, na ficha arquivada e para quem perdeu o convite (DEC-201).
usePracticeNotes();

const daysAgo = (days: number) => addDays(today(), -days);
const shortDate = (days = 0) => brazilianDate(daysAgo(days));
const download = ({ agent }: Account, practicePatientId: string, body: object = {}) =>
  agent.post(`/practice/patients/${practicePatientId}/notes/pdf`).send({ type: 'COMPLETE', password: PASSWORD, ...body });
const summary = async ({ agent }: Account, practicePatientId: string, period: object = {}) =>
  (await agent.get(`/practice/patients/${practicePatientId}/notes/summary`).query(period).expect(200)).body as object;

// O texto desenhado nas páginas, na ordem. O arquivo em si sai comprimido, só com as letras usadas de cada fonte.
function watchPages() {
  const text = vi.spyOn(PDFDocument.prototype, 'text');
  return () => {
    const lines = text.mock.calls.map(([value]) => String(value));
    text.mockClear();
    return lines;
  };
}

async function correct(owner: Account, note: Note, extra: object) {
  await owner.agent.post(`/practice/notes/${note.id}/corrections`).send(input({ version: 1, ...extra })).expect(201);
}

const PATIENT_TEXTS = ['Demanda inicial.', 'Encerramento atual.', 'Evolução corrigida.'];
const PRIVATE_TEXTS = [
  'Reservado antes.', 'Hipótese reservada.', 'Evolução que virou reservada.', 'Texto anulado.', 'Evolução antes.', 'Texto em rascunho.',
];

// Uma ficha com um pouco de tudo, escrita fora de ordem.
async function fullFicha(owner: Account) {
  const id = await ficha(owner, 'Ana Fictícia');
  const write = (text: string, days: number, kind = 'EVOLUCAO') => finalNote(owner, id, { text, kind, occurredOn: daysAgo(days) });
  await correct(owner, await write('Evolução antes.', 3), { text: 'Evolução corrigida.', occurredOn: daysAgo(3) });
  await write('Demanda inicial.', 9, 'DEMANDA');
  await correct(owner, await write('Reservado antes.', 7, 'RESERVADO'), { text: 'Encerramento atual.', kind: 'ENCERRAMENTO', occurredOn: daysAgo(6) });
  await correct(owner, await write('Evolução que virou reservada.', 5), { text: 'Hipótese reservada.', kind: 'RESERVADO', occurredOn: daysAgo(5) });
  const wrong = await write('Texto anulado.', 4);
  await owner.agent.put(`/practice/notes/${wrong.id}/void`).send({ version: 1 }).expect(204);
  await draft(owner, id, { text: 'Texto em rascunho.', occurredOn: daysAgo(1) });
  return id;
}

describe('PDF dos registros de sessão: o que entra em cada arquivo (DEC-201)', () => {
  it('o arquivo da psicóloga traz tudo, do mais antigo ao mais novo; a cópia, só o prontuário finalizado e atual', async () => {
    const owner = await professional();
    const id = await fullFicha(owner);
    // O nome que aparece é o da ficha, mesmo com a conta da pessoa ligada a ela.
    const link = await createTestLink({ therapistId: owner.id, patientId: (await signIn(PATIENT)).id });
    await owner.agent.put(`/practice/patients/${id}/link`).send({ linkId: link.id }).expect(204);
    await prisma.user.update({ where: { id: owner.id }, data: { fullName: 'Paula Completa Fictícia', councilNumber: 'CRP 00/00000' } });
    const pages = watchPages();
    const texts = (lines: string[]) => lines.filter((line) => [...PATIENT_TEXTS, ...PRIVATE_TEXTS].includes(line));

    const complete = await download(owner, id).expect(200);
    expect(complete.headers).toMatchObject({
      'content-type': 'application/pdf', 'cache-control': 'no-store',
      'content-disposition': `attachment; filename=faisca-registros-${today()}.pdf`,
    });
    expect((complete.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    const all = pages();
    expect(texts(all)).toEqual([
      'Demanda inicial.', 'Encerramento atual.', 'Reservado antes.', 'Hipótese reservada.', 'Evolução que virou reservada.',
      'Texto anulado.', 'Evolução corrigida.', 'Evolução antes.', 'Texto em rascunho.',
    ]);
    for (const line of [
      'Arquivo da psicóloga', 'Registros da sessão de Ana Fictícia', 'Paula Completa Fictícia', 'CRP 00/00000', `${shortDate(9)} a ${shortDate(1)}`,
      'Não entregar ao paciente. ', 'Traz registros reservados.', 'DEMANDA E OBJETIVOS', `ENCERRAMENTO · CORRIGIDO EM ${shortDate()}`,
      `Versão anterior, de ${shortDate()} · Reservado · uso restrito · atendimento de ${shortDate(7)}`,
      `RESERVADO · USO RESTRITO · CORRIGIDO EM ${shortDate()}`, `Versão anterior, de ${shortDate()} · Evolução`,
      `EVOLUÇÃO · ANULADO EM ${shortDate()}`, `Versão anterior, de ${shortDate()}`, 'EVOLUÇÃO · RASCUNHO, NÃO FINALIZADO',
    ]) expect(all).toContain(line);

    const copy = await download(owner, id, { type: 'PATIENT_COPY' }).expect(200);
    expect(copy.headers['content-disposition']).toBe(`attachment; filename=faisca-copia-paciente-${today()}.pdf`);
    const delivered = pages();
    expect(texts(delivered)).toEqual(PATIENT_TEXTS);
    for (const line of [
      'Cópia para o paciente', 'Registros da sessão de Ana Fictícia', `${shortDate(9)} a ${shortDate(3)}`,
      `EVOLUÇÃO · CORRIGIDO EM ${shortDate()}`, 'Paula Completa Fictícia · CRP 00/00000',
      'Esta cópia traz os registros finalizados do prontuário no período indicado. Os corrigidos aparecem com o texto atual. Registros documentais de uso restrito da psicóloga, rascunhos e registros anulados não fazem parte dela.',
    ]) expect(delivered).toContain(line);
    expect(delivered.filter((line) => /versão anterior|reservado|anulado em|rascunho,/i.test(line))).toEqual([]);

    expect(await summary(owner, id)).toEqual({ finalized: 3, reserved: 1, drafts: 1, voided: 1 });
  });

  it('o período conta pelo dia atual do atendimento, com as duas pontas dentro', async () => {
    const owner = await professional();
    const id = await fullFicha(owner);
    const pages = watchPages();
    const cases: [object, string[], string, object][] = [
      [{ from: daysAgo(9), to: daysAgo(6) }, ['Demanda inicial.', 'Encerramento atual.'], `${shortDate(9)} a ${shortDate(6)}`, { finalized: 2, reserved: 0, drafts: 0, voided: 0 }],
      [{ from: daysAgo(5) }, ['Evolução corrigida.'], `A partir de ${shortDate(5)}`, { finalized: 1, reserved: 1, drafts: 1, voided: 1 }],
      [{ to: daysAgo(9) }, ['Demanda inicial.'], `Até ${shortDate(9)}`, { finalized: 1, reserved: 0, drafts: 0, voided: 0 }],
    ];
    for (const [period, texts, label, totals] of cases) {
      await download(owner, id, { type: 'PATIENT_COPY', ...period }).expect(200);
      const lines = pages();
      expect(lines.filter((line) => PATIENT_TEXTS.includes(line))).toEqual(texts);
      expect(lines).toContain(label);
      expect(await summary(owner, id, period)).toEqual(totals);
    }
    // A correção levou o atendimento do dia 7 para o 6; no 5, só há um reservado.
    const nothing: [object, object, string][] = [
      [{ from: daysAgo(7), to: daysAgo(7) }, {}, 'Não há registros para este PDF no período escolhido.'],
      [{ from: daysAgo(5), to: daysAgo(5) }, { type: 'PATIENT_COPY' },
        'Não há registros para a cópia no período escolhido. Reservados, rascunhos e anulados não entram nela.'],
    ];
    for (const [period, type, message] of nothing) {
      expect((await download(owner, id, { ...period, ...type }).expect(409)).body.error).toEqual({ code: 'PRACTICE_NOTES_PDF_EMPTY', message });
    }
  });

  it('recusa período, tipo e campos inválidos', async () => {
    const owner = await professional();
    const id = await ficha(owner);
    await draft(owner, id);
    const render = vi.spyOn(renderer, 'renderNotesPdf');
    // Cinco, porque o sexto pedido no mesmo minuto já seria 429.
    for (const body of [{ type: 'TUDO' }, { password: '' }, { from: daysAgo(1), to: daysAgo(2) }, { from: '0000-01-01' }, { professionalId: owner.id }]) {
      await download(owner, id, body).expect(400);
    }
    for (const query of [{ from: daysAgo(1), to: daysAgo(2) }, { to: 'ontem' }, { from: '0000-01-01' }, { type: 'COMPLETE' }]) {
      await owner.agent.get(`/practice/patients/${id}/notes/summary`).query(query).expect(400);
    }
    expect(render).not.toHaveBeenCalled();
  });

  it('um texto que não abre fica marcado no arquivo dela e impede a cópia', async () => {
    const owner = await professional();
    const id = await ficha(owner);
    const [broken] = [await finalNote(owner, id, { text: 'Texto perdido.' }), await finalNote(owner, id, { text: 'Texto inteiro.' })];
    const other = await prisma.practiceNote.findFirstOrThrow({ where: { noteId: { not: broken.id } } });
    await prisma.practiceNote.update({ where: { noteId_version: { noteId: broken.id, version: 1 } }, data: { content: other.content } });
    const errors = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const pages = watchPages();
    await download(owner, id).expect(200);
    const lines = pages();
    expect(lines).toEqual(expect.arrayContaining(['Arquivo incompleto. ', 'Texto inteiro.', expect.stringContaining('Este texto não abriu')]));
    // Sem reservado, o aviso aponta a cópia certa para entregar.
    expect(lines).toContain('Para entregar, use a Cópia para o paciente.');
    await emailsDone();
    mailer.sent.length = 0;

    expect((await download(owner, id, { type: 'PATIENT_COPY' }).expect(409)).body.error.code).toBe('PRACTICE_NOTES_UNREADABLE');
    await emailsDone();
    expect(mailer.sent).toEqual([]);
    expect(JSON.stringify(errors.mock.calls)).not.toMatch(/Texto (perdido|inteiro)/);
  });

  it('o arquivo não leva o nome da pessoa no título e recusa o que passa de 300 páginas, sem cortar', async () => {
    const note = (text: string) => ({ version: 1, kind: 'EVOLUCAO' as const, occurredOn: today(), text, finalizedAt: new Date(), voidedAt: null, previous: [] });
    const document = { patientName: 'Ana 🌻 Fictícia', professional: { name: 'Paula Fictícia', councilNumber: null }, forPatient: true };
    const pdf = await renderer.renderNotesPdf({ ...document, notes: [note('Linha.\r\nOutra 😊 com 漢.\t'), note(TEXT.repeat(300))] });
    const inTitle = (value: string) => pdf.includes(Buffer.from(value, 'utf16le').swap16());
    expect([inTitle('Cópia para o paciente'), inTitle('Fictícia')]).toEqual([true, false]);
    expect(pdf.includes('/Lang (pt-BR)')).toBe(true);
    await expect(renderer.renderNotesPdf({ ...document, notes: Array.from({ length: 61 }, () => note('Linha fictícia.\n'.repeat(250))) }))
      .rejects.toMatchObject({ statusCode: 413, code: 'PRACTICE_PDF_TOO_LARGE' });
  });

  it('recusa antes de trazer do banco mais texto do que cabe num PDF', async () => {
    const owner = await professional();
    const id = await ficha(owner);
    const ring = parseKeyRing(KEY_A);
    const content = sealNote(ring, { professionalId: owner.id, practicePatientId: id, noteId: id, version: 1, kind: 'EVOLUCAO', finalizedAt: null }, '😊'.repeat(10_000));
    await bulkDrafts(owner, id, Math.ceil(4_000_000 / content.length) + 1, () => ({ content }));
    const render = vi.spyOn(renderer, 'renderNotesPdf');
    expect((await download(owner, id).expect(413)).body.error.code).toBe('PRACTICE_PDF_TOO_LARGE');
    expect(render).not.toHaveBeenCalled();
  });
});

describe('PDF dos registros de sessão: senha, e-mail e entrega (DEC-201)', () => {
  let owner: Account;
  let id: string;
  beforeEach(async () => {
    owner = await professional();
    id = await ficha(owner, 'Ana Fictícia');
    await finalNote(owner, id);
    await emailsDone();
    mailer.sent.length = 0;
  });
  const noEmail = async () => {
    await emailsDone();
    expect(mailer.sent).toEqual([]);
  };

  it('pede a senha a cada arquivo e soma os erros no limite das outras rotas que a conferem', async () => {
    const render = vi.spyOn(renderer, 'renderNotesPdf');
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await download(owner, id, { password: WRONG_PASSWORD }).expect(400)).body.error.code).toBe('INVALID_PASSWORD');
    }
    // Cinco pedidos por minuto, certos ou errados.
    await download(owner, id).expect(429);
    for (let attempt = 0; attempt < 5; attempt += 1) await unlock(owner, WRONG_PASSWORD).expect(400);
    await unlock(owner).expect(429);
    expect(render).not.toHaveBeenCalled();
    await emailsDone();
    // Só o aviso das dez senhas erradas (DEC-209): nenhum PDF saiu.
    expect(mailer.sent.map(({ subject }) => subject)).toEqual(['Várias senhas erradas na sua conta do Faísca']);
  });

  it('com o aparelho barrado depois de 20 erros, nem a senha certa baixa o PDF (DEC-209)', async () => {
    const render = vi.spyOn(renderer, 'renderNotesPdf');
    const { sessionId } = await prisma.practiceNotesAccess.findFirstOrThrow();
    await prisma.passwordFailure.create({ data: { userId: owner.id, sessionId, failures: 20, lastFailedAt: new Date() } });
    expect((await download(owner, id).expect(429)).body.error.code).toBe('PASSWORD_LOCKED');
    expect(render).not.toHaveBeenCalled();
    await noEmail();
  });

  it('um pedido recusado por outro motivo, com a senha certa, não conta como senha errada', async () => {
    const empty = { from: daysAgo(400), to: daysAgo(399) };
    for (let attempt = 0; attempt < 5; attempt += 1) await download(owner, id, empty).expect(409);
    // Com os cinco pedidos acima somados, a sexta senha errada já seria a décima primeira tentativa.
    for (let attempt = 0; attempt < 6; attempt += 1) await unlock(owner, WRONG_PASSWORD).expect(400);
    await unlock(owner).expect(200);
    await noEmail();
  });

  it('avisa por e-mail, sem dizer de quem é a ficha nem o que o arquivo traz; se o e-mail falhar, o PDF sai', async () => {
    const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
    for (const type of ['COMPLETE', 'PATIENT_COPY']) {
      await download(owner, id, { type }).set('User-Agent', windows).expect(200);
      await emailsDone();
      const [email, ...others] = mailer.sent.splice(0);
      expect(others).toEqual([]);
      expect(email).toMatchObject({ to: PSYCHOLOGIST, subject: 'Um arquivo do seu Consultório foi baixado' });
      for (const body of [email!.text, email!.html]) {
        expect(body).toContain(`foi baixado em ${shortDate()}, às`);
        expect(body).toContain('(horário de Brasília), pelo Chrome no Windows.');
        expect(body).not.toMatch(/Ana|registro|sessão|paciente|cópia|http/i);
      }
    }
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    mailer.sendError = new Error('e-mail fora do ar');
    await download(owner, id).expect(200);
    await emailsDone();
    expect(mailer.attempts.at(-1)!.message.to).toBe(PSYCHOLOGIST);
  });

  it('avisa no máximo 5 vezes por conta em 24 h; do sexto em diante, o PDF sai sem o e-mail (DEC-204)', async () => {
    const colleague = await professional(COLLEAGUE);
    const theirs = await ficha(colleague, 'Bia Fictícia');
    await finalNote(colleague, theirs);
    await emailsDone();
    mailer.sent.length = 0;
    const recipients = async () => {
      await emailsDone();
      return mailer.sent.splice(0).map(({ to }) => to);
    };

    const start = Date.now();
    vi.useFakeTimers({ toFake: ['Date'], now: start });
    try {
      for (let count = 0; count < 5; count += 1) await download(owner, id).expect(200);
      expect(await recipients()).toEqual(Array(5).fill(PSYCHOLOGIST));

      // Depois do limite de cinco pedidos por minuto, que é outro.
      vi.setSystemTime(start + 2 * 60_000);
      expect((await download(owner, id).expect(200)).headers['content-type']).toBe('application/pdf');
      await download(colleague, theirs).expect(200);
      expect(await recipients()).toEqual([COLLEAGUE]);

      vi.setSystemTime(start + 24 * 60 * 60_000 + 60_000);
      await unlock(owner).expect(200);
      await download(owner, id).expect(200);
      expect(await recipients()).toEqual([PSYCHOLOGIST]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('confere tudo de novo antes de entregar: o que mudou durante a montagem descarta o arquivo', async () => {
    const changes: [() => Promise<unknown>, number, string][] = [
      [() => owner.agent.delete(ACCESS).expect(204), 403, 'PRACTICE_NOTES_LOCKED'],
      [() => prisma.user.update({ where: { id: owner.id }, data: { twoFactorEmail: false } }), 403, 'PRACTICE_TWO_FACTOR_REQUIRED'],
      [() => prisma.user.update({ where: { id: owner.id }, data: { sessionVersion: { increment: 1 } } }), 401, 'UNAUTHENTICATED'],
    ];
    for (const [change, status, code] of changes) {
      await prisma.user.update({ where: { id: owner.id }, data: { twoFactorEmail: true } });
      await unlock(owner).expect(200);
      vi.spyOn(renderer, 'renderNotesPdf').mockImplementationOnce(async () => {
        await change();
        return Buffer.from('%PDF-1.7');
      });
      expect((await download(owner, id).expect(status)).body.error.code).toBe(code);
    }
    await noEmail();
  });

  it('um erro ao montar fica no log só com o nome dele, sem levar o texto para lá nem para a resposta (regra 7)', async () => {
    const logs = (['info', 'warn', 'error'] as const).map((level) => vi.spyOn(logger, level).mockImplementation(() => undefined).mock);
    vi.spyOn(renderer, 'renderNotesPdf').mockRejectedValueOnce(new Error(`falhou em: ${TEXT}`));
    const { body } = await download(owner, id).expect(500);
    expect(body.error.code).toBe('REPORT_GENERATION_FAILED');
    expect(JSON.stringify([body, logs.map(({ calls }) => calls)])).not.toContain('Relato fictício');
    expect(logs[2]!.calls).toEqual([[{ errName: 'Error', errCode: undefined }, 'Falha ao montar um PDF']]);
    await noEmail();
  });
});

describe('registros de sessão: quem perdeu o convite ou a área (DEC-201)', () => {
  it('lê, baixa e tranca o que escreveu, com a senha em cada aparelho; não escreve nem abre o resto do Consultório', async () => {
    const owner = await professional();
    const [id, archived] = [await ficha(owner, 'Ana Fictícia'), await ficha(owner, 'Bia Fictícia')];
    await ficha(owner, 'Ficha sem registros');
    const note = await finalNote(owner, id);
    await correct(owner, note, {});
    await draft(owner, archived);
    await owner.agent.put(`/practice/patients/${archived}/archive`).expect(204);
    const me = async () => (await owner.agent.get('/auth/me').expect(200)).body.user as object;
    expect(await me()).toMatchObject({ isPracticeInvited: true, practiceNotePatients: 2 });

    env.PRACTICE_ACCESS_EMAILS = '';
    const before = [await stored(), await prisma.practicePatient.findMany({ orderBy: { id: 'asc' } })];
    expect(await me()).toMatchObject({ isPracticeInvited: false, practiceNotePatients: 2 });
    const device = await newDevice(owner.id, owner.email);
    for (const call of [...readRoutes(device.agent, id, note.id), notePatients(device.agent)]) {
      const { body } = await call.expect(403);
      expect(body.error.code).toBe('PRACTICE_NOTES_LOCKED');
      expect(JSON.stringify(body)).not.toContain('Ana');
    }
    await unlock(device).expect(200);
    for (const call of readRoutes(device.agent, id, note.id)) await call.expect(200);
    expect((await notePatients(device.agent).expect(200)).body).toEqual({ patients: [
      { id, name: 'Ana Fictícia', notes: 1, archivedAt: null },
      { id: archived, name: 'Bia Fictícia', notes: 1, archivedAt: expect.any(String) },
    ] });

    const { agent } = device;
    const closed = [
      ...writeRoutes(agent, id, note.id), agent.get('/practice/privacy'), agent.get('/practice/access'), agent.get('/practice/patients'),
      agent.post('/practice/patients').send({ name: 'Outra Fictícia' }), agent.get(`/practice/patients/${id}`),
      agent.patch(`/practice/patients/${id}`).send({ name: 'Outro nome' }), agent.put(`/practice/patients/${id}/archive`),
      agent.delete(`/practice/patients/${archived}/archive`), agent.get('/practice/links'), agent.get('/practice/consultations'),
      agent.get('/practice/finance'),
    ];
    for (const call of closed) expect((await call.expect(403)).body.error.code).toBe('FORBIDDEN');
    expect([await stored(), await prisma.practicePatient.findMany({ orderBy: { id: 'asc' } })]).toEqual(before);
    await agent.delete(ACCESS).expect(204);
    expect((await notePatients(agent).expect(403)).body.error.code).toBe('PRACTICE_NOTES_LOCKED');
  });

  it('vale também para quem trocou de profissão na conta; sem o aceite do aviso dos registros, não', async () => {
    const owner = await professional();
    const id = await ficha(owner);
    const note = await finalNote(owner, id);
    await prisma.user.update({ where: { id: owner.id }, data: { professionalKind: 'PSIQUIATRIA' } });
    for (const call of readRoutes(owner.agent, id, note.id)) await call.expect(200);
    for (const call of writeRoutes(owner.agent, id, note.id)) await call.expect(403);
    await prisma.practicePrivacyAcceptance.updateMany({ where: { professionalId: owner.id }, data: { version: '2026-12.12' } });
    for (const call of readRoutes(owner.agent, id, note.id)) {
      expect((await call.expect(403)).body.error.code).toBe('PRACTICE_PRIVACY_REQUIRED');
    }
  });
});

describe('registros de sessão: ficha arquivada e exclusão da conta (DEC-201)', () => {
  it('a ficha diz se os registros são para escrever, só para ler ou se não há nada a mostrar', async () => {
    const owner = await professional();
    const [id, empty] = [await ficha(owner), await ficha(owner)];
    await draft(owner, id);
    const view = async (patientId: string) => {
      const { sessionNotes, sessionNotesReadOnly } = (await owner.agent.get(`/practice/patients/${patientId}`).expect(200)).body;
      return { sessionNotes, sessionNotesReadOnly };
    };
    const [open, readOnly, hidden] = [
      { sessionNotes: true, sessionNotesReadOnly: false }, { sessionNotes: false, sessionNotesReadOnly: true }, { sessionNotes: false, sessionNotesReadOnly: false },
    ];
    expect([await view(id), await view(empty)]).toEqual([open, open]);
    for (const patientId of [id, empty]) await owner.agent.put(`/practice/patients/${patientId}/archive`).expect(204);
    expect([await view(id), await view(empty)]).toEqual([readOnly, hidden]);
    for (const patientId of [id, empty]) await owner.agent.delete(`/practice/patients/${patientId}/archive`).expect(204);
    env.PRACTICE_NOTES_EMAILS = '';
    expect([await view(id), await view(empty)]).toEqual([readOnly, hidden]);
  });

  it('excluir a conta com registros pede antes a confirmação de que ela guardou o que precisa', async () => {
    const owner = await professional();
    const remove = (body: object) => owner.agent.post('/auth/delete-account').send(body);
    await finalNote(owner, await ficha(owner));
    // Sem a confirmação, nem confere a senha.
    for (const password of [PASSWORD, WRONG_PASSWORD]) {
      expect((await remove({ password }).expect(409)).body.error.code).toBe('PRACTICE_NOTES_NOT_CONFIRMED');
    }
    await remove({ password: PASSWORD, practiceNotesKept: false }).expect(400);
    expect((await remove({ password: WRONG_PASSWORD, practiceNotesKept: true }).expect(400)).body.error.code).toBe('INVALID_PASSWORD');
    await owner.agent.post('/auth/logout-all').send({ password: PASSWORD, practiceNotesKept: true }).expect(400);
    expect(await prisma.practiceNote.count()).toBe(1);
    await remove({ password: PASSWORD, practiceNotesKept: true }).expect(204);
    expect([await prisma.user.count(), await prisma.practiceNote.count()]).toEqual([0, 0]);
  });

  it('o primeiro registro, salvo em outra aba durante a exclusão, também pede a confirmação', async () => {
    const owner = await professional();
    const id = await ficha(owner);
    const removal = await prisma.$transaction(async (tx) => {
      await lockPracticeNotes(tx, owner.id);
      const response = owner.agent.post('/auth/delete-account').send({ password: PASSWORD }).then((answer) => answer);
      // Espera a exclusão parar na fila de quem grava registros: a senha já foi conferida.
      await vi.waitFor(async () => {
        const waiting = await prisma.$queryRaw<unknown[]>`
          SELECT 1::int FROM pg_locks WHERE locktype = 'advisory' AND NOT granted
            AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
        `;
        expect(waiting).toHaveLength(1);
      }, { timeout: 10_000, interval: 50 });
      await bulkDrafts(owner, id, 1);
      return { response };
    }, { timeout: 15_000 });
    const { status, body } = await removal.response;
    expect([status, body.error.code]).toEqual([409, 'PRACTICE_NOTES_NOT_CONFIRMED']);
    expect([await prisma.user.count(), await prisma.practiceNote.count()]).toEqual([1, 1]);
  });
});
