// Testes do roteiro do preencher-conta-teste.mjs: as datas respeitam os limites da API e nada
// depende de rede (o teste só monta o plano, sem entrar em nenhuma conta).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, resolveApi } from './preencher-conta-teste.mjs';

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
