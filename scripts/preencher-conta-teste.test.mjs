// Testes do roteiro do preencher-conta-teste.mjs: as datas respeitam os limites da API e nada
// depende de rede (o teste só monta o plano, sem entrar em nenhuma conta).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, resolveApi, resolveCredentials } from './preencher-conta-teste.mjs';

const TODAY = '2026-12-09';
const plan = buildPlan(TODAY);
const ofKind = (kind) => plan.filter((t) => t.kind === kind);
const addDays = (date, days) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

test('é repetível: a mesma data gera o mesmo plano', () => {
  assert.deepEqual(buildPlan(TODAY), plan);
});

test('pensamentos, tensão e registros do plano nunca ficam no futuro', () => {
  for (const t of ofKind('thought')) assert.ok(t.body.situationDate < TODAY);
  for (const t of ofKind('tension')) assert.ok(t.body.episodeDate < TODAY);
  for (const e of ofKind('plan')[0].entries) assert.ok(e.entryDate <= TODAY);
});

test('atividades concluídas e não realizadas só no passado; planejadas de hoje em diante', () => {
  for (const t of [...ofKind('activity-done'), ...ofKind('activity-not-done')]) assert.ok(t.body.activityDate < TODAY);
  for (const t of ofKind('activity-planned')) assert.ok(t.body.activityDate >= TODAY && t.body.activityDate <= addDays(TODAY, 7));
});

test('sono e humor só nos últimos 7 dias, e ações de hoje até 7 dias à frente', () => {
  const checkIns = ofKind('check-in').map((t) => t.date);
  assert.equal(checkIns.length, 7);
  for (const date of checkIns) assert.ok(date >= addDays(TODAY, -6) && date <= TODAY);
  for (const t of ofKind('action')) assert.ok(t.body.actionDate >= TODAY && t.body.actionDate <= addDays(TODAY, 7));
  for (const t of ofKind('action').filter((a) => a.body.status === 'AVALIADA')) assert.equal(t.body.actionDate, TODAY);
});

test('notas de 0 a 10 e emoções reavaliadas todas ou nenhuma', () => {
  for (const t of ofKind('activity-done')) {
    for (const key of ['wantBefore', 'pleasure', 'achievement']) assert.ok(t.body[key] >= 0 && t.body[key] <= 10);
  }
  for (const t of ofKind('thought')) {
    const after = t.body.emotions.map((e) => e.intensityAfter);
    assert.ok(after.every((v) => v === undefined) || after.every((v) => v >= 0 && v <= 10));
    assert.equal(after.every((v) => v !== undefined), 'alternativeExplanation' in t.body);
  }
});

test('a senha só vai para a API de produção ou para a máquina local', () => {
  assert.equal(resolveApi([]), 'https://api.minhafaisca.com.br');
  assert.equal(resolveApi(['--api', 'https://api.minhafaisca.com.br/']), 'https://api.minhafaisca.com.br');
  assert.equal(resolveApi(['--api', 'http://localhost:3333']), 'http://localhost:3333');
  assert.equal(resolveApi(['--api', 'http://127.0.0.1:3334']), 'http://127.0.0.1:3334');
  for (const url of [
    'https://evil.example',
    'http://api.minhafaisca.com.br',
    'https://api-minhafaisca.com.br',
    'http://localhost.evil.com',
    'http://127.0.0.1@evil.com',
    'https://localhost:3333',
    'http://localhost:3333/outro',
    'nada',
  ]) {
    assert.throws(() => resolveApi(['--api', url]), /não permitido|inválido/, url);
  }
  assert.throws(() => resolveApi(['--api']), /inválido/);
});

test('modo semanal cobre exatamente as 7 áreas na janela de uma semana', () => {
  const sunday = '2026-12-27';
  const weekly = buildPlan(sunday, { weekly: true });
  const areas = new Set(weekly.map((t) => t.area));
  assert.deepEqual(
    areas,
    new Set(['activities', 'thoughtRecords', 'tensionEpisodes', 'sleepMood', 'actions', 'tasks', 'plans']),
  );

  // Atividades: passadas nos últimos 6 dias; planejadas de hoje até +6 dias (sem sobrepor semana seguinte).
  for (const t of weekly.filter((x) => x.kind === 'activity-done' || x.kind === 'activity-not-done')) {
    assert.ok(t.body.activityDate >= addDays(sunday, -6) && t.body.activityDate < sunday);
  }
  for (const t of weekly.filter((x) => x.kind === 'activity-planned')) {
    assert.ok(t.body.activityDate >= sunday && t.body.activityDate <= addDays(sunday, 6));
  }

  // Pensamentos e tensão dentro da semana passada (segunda a sábado).
  const thoughts = weekly.filter((x) => x.kind === 'thought');
  const tensions = weekly.filter((x) => x.kind === 'tension');
  assert.equal(thoughts.length, 2);
  assert.ok(tensions.length === 1 || tensions.length === 2);

  // Tarefas: 1 respondida (com texto) e 1 pendente.
  const answered = weekly.filter((x) => x.kind === 'task-answered');
  const open = weekly.filter((x) => x.kind === 'task-open');
  assert.equal(answered.length, 1);
  assert.equal(open.length, 1);
  assert.ok(answered[0].body.description.length > 0);
  assert.ok(answered[0].response.responseText.length > 0);

  // Plano: reaproveita plano ativo e lança 2 entradas na semana.
  const plans = weekly.filter((x) => x.kind === 'plan');
  assert.equal(plans.length, 1);
  assert.equal(plans[0].reuseActivePlan, true);
  assert.equal(plans[0].entries.length, 2);
  for (const e of plans[0].entries) {
    assert.ok(e.entryDate >= addDays(sunday, -6) && e.entryDate <= sunday);
  }
});

test('modo semanal é repetível no mesmo dia e varia entre semanas diferentes', () => {
  const week1 = buildPlan('2026-12-27', { weekly: true });
  const week1Again = buildPlan('2026-12-27', { weekly: true });
  const week2 = buildPlan('2027-01-03', { weekly: true });
  assert.deepEqual(week1, week1Again);
  assert.notDeepEqual(
    week1.map((t) => t.body),
    week2.map((t) => t.body),
  );
});

test('credenciais não interativas exigem e-mail e senha', () => {
  assert.throws(() => resolveCredentials({}), /TEST_PATIENT_EMAIL/);
  assert.throws(() => resolveCredentials({ TEST_PATIENT_EMAIL: 'teste@example.com' }), /TEST_PATIENT_PASSWORD/);
  assert.deepEqual(
    resolveCredentials({ TEST_PATIENT_EMAIL: ' teste@example.com ', TEST_PATIENT_PASSWORD: 'segredo-ficticio' }),
    { email: 'teste@example.com', password: 'segredo-ficticio' },
  );
});
