// Testes do scripts/check-fixed-dates.mjs. Rodar: node --test scripts/check-fixed-dates.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { addDays, daysBetween, describe, findNearDates, scan, todayInSaoPaulo, usesRealClock, warningLine } from './check-fixed-dates.mjs';

test('hoje é contado no fuso de São Paulo', () => {
  // 02h30 em UTC ainda é 23h30 do dia anterior em Brasília.
  assert.equal(todayInSaoPaulo(new Date('2026-12-16T02:30:00Z')), '2026-12-15');
  assert.equal(todayInSaoPaulo(new Date('2026-12-16T03:30:00Z')), '2026-12-16');
});

test('soma e diferença de dias atravessam mês e ano', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(daysBetween('2026-12-16', '2027-01-15'), 30);
  assert.equal(daysBetween('2026-12-16', '2026-12-09'), -7);
});

test('teria avisado o caso do #494 (Playwright, pausa até 2026-12-15)', () => {
  const line = "    const paused = await patient.post('/reminders/pause', { data: { until: '2026-12-15' } });";
  assert.deepEqual(findNearDates(line, '2026-11-20'), [{ line: 1, date: '2026-12-15', days: 25 }]);
});

test('teria avisado o caso do #397 (backend, mesmo arquivo com "agora" inventado em outros testes)', () => {
  const text = [
    "    expect(await service.runDueReminders(new Date('2026-11-10T11:05:00.000Z'))).toBe(0);",
    "    const paused = await agent.post('/reminders/pause').send({ until: '2026-12-01' });",
  ].join('\n');
  assert.equal(usesRealClock('backend/src/modules/reminders/reminders.test.ts', text), true);
  assert.deepEqual(findNearDates(text, '2026-11-08'), [{ line: 2, date: '2026-12-01', days: 23 }]);
});

test('avisa de 7 dias atrás até 30 dias à frente, e não fora disso', () => {
  const text = ["'2026-12-08'", "'2026-12-09'", "'2027-01-15'", "'2027-01-16'"].join('\n');
  assert.deepEqual(
    findNearDates(text, '2026-12-16').map(({ date }) => date),
    ['2026-12-09', '2027-01-15'],
  );
});

test('pega data com hora, entre aspas duplas ou crases', () => {
  const text = ['"2026-12-20"', '`2026-12-21`', "'2026-12-22T10:00:00Z'"].join('\n');
  assert.equal(findNearDates(text, '2026-12-16').length, 3);
});

test('ignora o "agora" inventado dentro de new Date(...)', () => {
  assert.deepEqual(findNearDates("await job().runDue(new Date('2026-12-14T09:00:00Z'));", '2026-12-16'), []);
  assert.deepEqual(findNearDates("let now = new Date( '2026-12-13T15:00:00.000Z' );", '2026-12-16'), []);
});

test('ignora a linha marcada com data-fixa-ok', () => {
  assert.deepEqual(findNearDates("addDays('2026-12-31', 1); // data-fixa-ok: conta de datas", '2026-12-16'), []);
});

test('a mesma data repetida na linha vira um aviso só', () => {
  const line = "expect(f('2026-12-31')).toBe('2026-12-31');";
  assert.equal(findNearDates(line, '2026-12-16').length, 1);
});

test('não confunde números que não são datas', () => {
  assert.deepEqual(findNearDates("const id = 'abc-2026-12-20'; const v = 2026-12-20;", '2026-12-16'), []);
});

test('Playwright sempre usa a hora real; backend com relógio congelado fica de fora', () => {
  assert.equal(usesRealClock('tests/api/reminders.spec.ts', 'vi.setSystemTime(x)'), true);
  assert.equal(usesRealClock('tests\\e2e\\agenda.spec.ts', ''), true);
  assert.equal(usesRealClock('backend/src/x.test.ts', 'vi.useFakeTimers();'), false);
  assert.equal(usesRealClock('backend/src/x.test.ts', 'vi.setSystemTime(new Date())'), false);
  assert.equal(usesRealClock('backend/src/x.test.ts', "request(app).get('/x')"), true);
});

test('texto do aviso', () => {
  assert.equal(describe(-1), 'venceu há 1 dia');
  assert.equal(describe(-3), 'venceu há 3 dias');
  assert.equal(describe(0), 'vence hoje');
  assert.equal(describe(1), 'vence em 1 dia');
  assert.equal(describe(14), 'vence em 14 dias');
});

test('varre só as pastas e os arquivos de teste certos', () => {
  const root = mkdtempSync(join(tmpdir(), 'datas-fixas-'));
  try {
    const put = (path, text) => {
      mkdirSync(join(root, path, '..'), { recursive: true });
      writeFileSync(join(root, path), text);
    };
    put('tests/api/a.spec.ts', "until: '2026-12-20'");
    put('tests/e2e/b.spec.ts', "'2026-12-21'");
    put('backend/src/m/c.test.ts', "send({ until: '2026-12-22' })");
    put('backend/src/m/d.test.ts', "vi.setSystemTime(x); '2026-12-23'");
    put('backend/src/m/e.ts', "'2026-12-24'");
    put('frontend/src/f.test.ts', "'2026-12-25'");
    put('tests/node_modules/g/h.spec.ts', "'2026-12-26'");
    const hits = scan(root, '2026-12-16').map(({ path, date }) => `${path} ${date}`).sort();
    assert.deepEqual(hits, [
      'backend/src/m/c.test.ts 2026-12-22',
      'tests/api/a.spec.ts 2026-12-20',
      'tests/e2e/b.spec.ts 2026-12-21',
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('o aviso escapa o nome do arquivo e não abre outro comando no log', () => {
  const line = warningLine({ path: 'tests/api/x,line=1::y%\r\n::error::z.spec.ts', line: 7, date: '2026-12-20', days: 4 });
  assert.equal(line.split('\n').length, 1);
  assert.ok(line.startsWith('::warning file=tests/api/x%2Cline=1%3A%3Ay%25%0D%0A%3A%3Aerror%3A%3Az.spec.ts,line=7::'));
  assert.ok(line.endsWith('marque a linha com // data-fixa-ok se ela for fixa de propósito.'));
  assert.ok(line.includes('Data fixa 2026-12-20 vence em 4 dias.'));
});
