import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, dateOnlyToDate, dateToDateOnly, timeOnlyToDate } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { createConfirmedUser, createTestLink, resetDatabase } from '../../test/db.js';
import { createAiSynthesisJob } from './ai-synthesis.job.js';
import type { SynthesisProvider, SynthesisRequest } from './ai-synthesis.provider.js';
import type { PeriodRecord } from './ai-synthesis.records.js';
import type { RawSynthesis, SynthesisContent } from './ai-synthesis.schema.js';

// O job da síntese (DEC-152), com um provedor falso: nenhuma chamada real. Dados fictícios (regra 5).
const VERSION = '2026-12.1';
// Terça, 08/12/2026, às 6h em São Paulo: o período vai de 13/10 a 07/12.
const TUESDAY = new Date('2026-12-08T09:00:00Z');
const TO = '2026-12-07';

let patientId: string;
let linkId: string;
let calls: SynthesisRequest[];

beforeEach(async () => {
  await resetDatabase();
  calls = [];
  patientId = (await createConfirmedUser({ email: 'paciente@faisca.test', privacyVersion: VERSION })).id;
  const psychologistId = (
    await createConfirmedUser({
      email: 'psicologa@faisca.test',
      patient: false,
      therapist: true,
      privacyVersion: VERSION,
      professionalKind: 'PSICOLOGIA',
    })
  ).id;
  linkId = (await createTestLink({ patientId, therapistId: psychologistId })).id;
  await prisma.therapistLink.update({ where: { id: linkId }, data: { aiSynthesisConsentAt: new Date() } });
  await seedRecords();
  // Consulta na quarta: terça é a véspera.
  await prisma.appointment.create({
    data: { userId: patientId, appointmentDate: dateOnlyToDate('2026-12-09'), appointmentTime: timeOnlyToDate('10:00') }, // data-fixa-ok: relativa ao runDue com data inventada
  });
});

// 35 dias de sono e humor e um pensamento a cada 2 dias, com a intensidade antes e depois.
async function seedRecords() {
  for (let back = 0; back < 35; back++) {
    const date = dateOnlyToDate(addDays(TO, -back));
    await prisma.dailyCheckIn.create({
      data: { userId: patientId, checkInDate: date, sleepQuality: 6, mood: 5, moodWord: 'cansaço', medication: 'TOMOU' },
    });
    if (back % 2 === 0) {
      await prisma.thoughtRecord.create({
        data: {
          userId: patientId,
          situationDate: date,
          situation: 'Reunião fictícia no trabalho',
          automaticThought: 'Vou errar de novo',
          beliefLevel: 7,
          behavior: 'Fiquei quieto',
          consequence: 'Saí cansado',
          alternativeExplanation: 'Errar uma vez não quer dizer errar sempre',
          alternativeAddedAt: new Date(),
          emotions: { create: [{ emotion: 'ANSIEDADE', intensity: 7, intensityAfter: 4 }] },
        },
      });
    }
  }
}

const codeOf = (request: SynthesisRequest, record: PeriodRecord) => `r${request.records.indexOf(record) + 1}`;

// Um provedor que monta itens válidos e inválidos a partir do que recebeu.
function fakeProvider(build?: (request: SynthesisRequest) => RawSynthesis): SynthesisProvider {
  return async (request) => {
    calls.push(request);
    const thoughts = request.records.filter((r) => r.area === 'THOUGHT_RECORDS');
    const raw = build?.(request) ?? {
      itens: [
        { secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'O medo de errar no trabalho aparece com frequência.', fontes: thoughts.slice(0, 8).map((r) => codeOf(request, r)) },
        { secao: 'AJUDA', tipo: 'EXPLICACAO_ALTERNATIVA', texto: 'Depois da explicação alternativa, a emoção fica mais leve.', fontes: thoughts.slice(0, 3).map((r) => codeOf(request, r)) },
        { secao: 'MUDOU', tipo: 'TENDENCIA', texto: 'O sono ficou em 6 de 10.', fontes: thoughts.map((r) => codeOf(request, r)) },
      ],
      sensiveis: [],
    };
    return { raw, model: 'modelo-ficticio', inputTokens: 5000, outputTokens: 600 };
  };
}

function job(provider = fakeProvider(), monthlyLimit = 100) {
  return createAiSynthesisJob({ provider, monthlyLimit });
}

const syntheses = () => prisma.aiSynthesis.findMany({ where: { linkId }, orderBy: { periodTo: 'asc' } });

describe('job da síntese', () => {
  it('gera na véspera da consulta: só os itens aprovados, os números do banco e o uso', async () => {
    const counts = await job().runDue(TUESDAY);
    expect(counts).toEqual({ PRONTA: 1 });
    const [synthesis] = await syntheses();
    expect(synthesis).toMatchObject({ status: 'PRONTA', attempts: 1, model: 'modelo-ficticio', inputTokens: 5000, outputTokens: 600 });
    expect(dateToDateOnly(synthesis!.periodFrom)).toBe('2026-10-13');
    expect(dateToDateOnly(synthesis!.periodTo)).toBe(TO);
    const content = synthesis!.content as unknown as SynthesisContent;
    const kinds = content.sections.flatMap((s) => s.items.map((i) => i.kind));
    // A tendência tinha algarismo no texto e saiu.
    expect(kinds).toEqual(['TEMA', 'EXPLICACAO_ALTERNATIVA']);
    expect(content.sections[0]!.items[0]!.sources[0]).toMatchObject({ area: 'THOUGHT_RECORDS' });
    expect(synthesis!.base).toMatchObject({ records: 53, weeks: 5 });
    expect((synthesis!.metrics as { thoughtRecords: unknown }).thoughtRecords).not.toBeNull();
    expect(await prisma.aiSynthesisUsage.findUnique({ where: { month: '2026-12' } })).toMatchObject({ calls: 1 });

    // O remédio do dia não vai para a IA.
    const sleep = calls[0]!.records.find((r) => r.area === 'SLEEP_MOOD')!;
    expect(Object.keys(sleep.fields)).not.toContain('medication');
    expect(JSON.stringify(calls[0]!.records.map((r) => r.fields))).not.toContain('TOMOU');
  });

  it('rodar de novo no mesmo dia não duplica nem chama a IA outra vez', async () => {
    const runner = job();
    await runner.runDue(TUESDAY);
    await runner.runDue(new Date(TUESDAY.getTime() + 60 * 60 * 1000));
    expect(await syntheses()).toHaveLength(1);
    expect(calls).toHaveLength(1);
  });

  it('no máximo uma síntese nova a cada 6 dias por vínculo', async () => {
    // Consultas na terça (08/12) e na quarta (09/12).
    await prisma.appointment.create({
      data: { userId: patientId, appointmentDate: dateOnlyToDate('2026-12-08'), appointmentTime: timeOnlyToDate('10:00') },
    });
    // Segunda é véspera da consulta de terça: gera.
    await job().runDue(new Date('2026-12-07T09:00:00Z'));
    // Terça é véspera da consulta de quarta, mas a última síntese tem um dia: não gera.
    await job().runDue(TUESDAY);
    expect(await syntheses()).toHaveLength(1);
    expect(calls).toHaveLength(1);
  });

  it('antes das 3h não roda', async () => {
    expect(await job().runDue(new Date('2026-12-08T05:00:00Z'))).toEqual({});
    expect(await syntheses()).toHaveLength(0);
  });

  it('sem consulta amanhã, só gera na segunda e só sem consulta futura', async () => {
    await prisma.appointment.deleteMany();
    await job().runDue(TUESDAY);
    expect(await syntheses()).toHaveLength(0);
    // Segunda, 07/12: sem nenhuma consulta futura, gera (período até 06/12).
    await job().runDue(new Date('2026-12-07T09:00:00Z'));
    const [monday] = await syntheses();
    expect(dateToDateOnly(monday!.periodTo)).toBe('2026-12-06');
    // Com uma consulta daqui a três semanas, a segunda seguinte não gera.
    await prisma.appointment.create({ data: { userId: patientId, appointmentDate: dateOnlyToDate('2026-12-30'), appointmentTime: timeOnlyToDate('10:00') } }); // data-fixa-ok: relativa ao runDue com data inventada
    await job().runDue(new Date('2026-12-14T09:00:00Z'));
    expect(await syntheses()).toHaveLength(1);
  });

  it('base insuficiente: guarda a base sem chamar a IA', async () => {
    await prisma.dailyCheckIn.deleteMany({ where: { checkInDate: { lt: dateOnlyToDate(addDays(TO, -6)) } } });
    await prisma.thoughtRecord.deleteMany({ where: { situationDate: { lt: dateOnlyToDate(addDays(TO, -6)) } } });
    await job().runDue(TUESDAY);
    const [synthesis] = await syntheses();
    expect(synthesis).toMatchObject({ status: 'BASE_INSUFICIENTE', content: null, model: null });
    expect(synthesis!.base).toMatchObject({ records: 11 });
    expect(calls).toHaveLength(0);
  });

  it('nada sobra na conferência: base insuficiente, sem conteúdo', async () => {
    const provider = fakeProvider(() => ({
      itens: [{ secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'Um transtorno de ansiedade.', fontes: ['r1', 'r2', 'r3'] }],
      sensiveis: [],
    }));
    await job(provider).runDue(TUESDAY);
    const [synthesis] = await syntheses();
    expect(synthesis).toMatchObject({ status: 'BASE_INSUFICIENTE', content: null, model: 'modelo-ficticio' });
    expect(calls).toHaveLength(1);
  });

  it('falha do provedor: "falhou" e uma única nova tentativa no dia seguinte', async () => {
    const failing: SynthesisProvider = async (request) => {
      calls.push(request);
      throw new Error('falha fictícia');
    };
    await job(failing).runDue(TUESDAY);
    expect(await syntheses()).toMatchObject([{ status: 'FALHOU', attempts: 1, content: null }]);
    // Quarta: a nova tentativa, no mesmo período, falha de novo.
    await job(failing).runDue(new Date('2026-12-09T09:00:00Z'));
    expect(await syntheses()).toMatchObject([{ status: 'FALHOU', attempts: 2 }]);
    // Quinta: não tenta mais.
    await job(failing).runDue(new Date('2026-12-10T09:00:00Z'));
    expect(calls).toHaveLength(2);
  });

  it('a nova tentativa que dá certo fica pronta, no período original', async () => {
    let first = true;
    const flaky: SynthesisProvider = async (request) => {
      if (first) {
        first = false;
        throw new Error('falha fictícia');
      }
      return fakeProvider()(request);
    };
    await job(flaky).runDue(TUESDAY);
    await job(flaky).runDue(new Date('2026-12-09T09:00:00Z'));
    const [synthesis] = await syntheses();
    expect(synthesis).toMatchObject({ status: 'PRONTA', attempts: 2 });
    expect(dateToDateOnly(synthesis!.periodTo)).toBe(TO);
  });

  it('teto mensal atingido: "falhou" sem chamar a IA', async () => {
    await job(fakeProvider(), 0).runDue(TUESDAY);
    expect(await syntheses()).toMatchObject([{ status: 'FALHOU' }]);
    expect(calls).toHaveLength(0);
  });

  it('ficam as 4 mais recentes do vínculo', async () => {
    for (const to of ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']) {
      await prisma.aiSynthesis.create({
        data: { linkId, periodFrom: dateOnlyToDate(addDays(to, -55)), periodTo: dateOnlyToDate(to), status: 'BASE_INSUFICIENTE' },
      });
    }
    await job().runDue(TUESDAY);
    const kept = (await syntheses()).map((s) => dateToDateOnly(s.periodTo));
    expect(kept).toEqual(['2026-11-16', '2026-11-23', '2026-11-30', TO]);
  });

  it('sem consentimento, com a psiquiatra ou sem o aceite de uma das duas: não gera', async () => {
    await prisma.therapistLink.update({ where: { id: linkId }, data: { aiSynthesisConsentAt: null } });
    await job().runDue(TUESDAY);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { aiSynthesisConsentAt: new Date(), kind: 'PSIQUIATRIA' } });
    await job().runDue(TUESDAY);
    await prisma.therapistLink.update({ where: { id: linkId }, data: { kind: 'PSICOLOGIA' } });
    await prisma.user.update({ where: { id: patientId }, data: { privacyVersion: '2026-11.16' } });
    await job().runDue(TUESDAY);
    expect(await prisma.aiSynthesis.count()).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it('só as áreas liberadas vão para a IA', async () => {
    const link = await prisma.therapistLink.findUniqueOrThrow({ where: { id: linkId } });
    await prisma.therapistLink.update({
      where: { id: linkId },
      data: { sharedAreas: link.sharedAreas.filter((area) => area !== 'THOUGHT_RECORDS') },
    });
    await job().runDue(TUESDAY);
    // Sem o RPD, sobra uma área só: base insuficiente, sem chamar a IA.
    expect((await syntheses())[0]!.base).toMatchObject({ areas: ['SLEEP_MOOD'] });
    expect(calls).toHaveLength(0);
  });

  it('se o paciente revoga durante a geração, nada é gravado', async () => {
    const revoking: SynthesisProvider = async (request) => {
      await prisma.aiSynthesis.deleteMany({ where: { linkId } });
      return fakeProvider()(request);
    };
    await job(revoking).runDue(TUESDAY);
    expect(await syntheses()).toHaveLength(0);
  });

  it('se uma área sai durante a geração, a síntese é descartada', async () => {
    const shrinking: SynthesisProvider = async (request) => {
      const link = await prisma.therapistLink.findUniqueOrThrow({ where: { id: linkId } });
      await prisma.therapistLink.update({
        where: { id: linkId },
        data: { sharedAreas: link.sharedAreas.filter((area) => area !== 'THOUGHT_RECORDS') },
      });
      return fakeProvider()(request);
    };
    expect(await job(shrinking).runDue(TUESDAY)).toEqual({ DESCARTADA: 1 });
    expect(await syntheses()).toHaveLength(0);
  });

  it('se o vínculo é desfeito durante a geração, a síntese é descartada', async () => {
    const unlinking: SynthesisProvider = async (request) => {
      await prisma.therapistLink.update({ where: { id: linkId }, data: { revokedAt: new Date() } });
      return fakeProvider()(request);
    };
    await job(unlinking).runDue(TUESDAY);
    expect(await syntheses()).toHaveLength(0);
  });

  it('sem a agenda liberada, não usa a véspera: gera toda segunda', async () => {
    const link = await prisma.therapistLink.findUniqueOrThrow({ where: { id: linkId } });
    await prisma.therapistLink.update({
      where: { id: linkId },
      data: { sharedAreas: link.sharedAreas.filter((area) => area !== 'APPOINTMENTS') },
    });
    // Terça, véspera da consulta de quarta: não gera.
    await job().runDue(TUESDAY);
    expect(await syntheses()).toHaveLength(0);
    // Segunda, mesmo com consulta marcada na agenda: gera.
    await job().runDue(new Date('2026-12-14T09:00:00Z'));
    expect(await syntheses()).toHaveLength(1);
  });

  it('registro delicado aparece mesmo quando a IA não aponta', async () => {
    await prisma.thoughtRecord.updateMany({
      where: { situationDate: dateOnlyToDate(TO) },
      data: { automaticThought: 'Às vezes penso em morrer' },
    });
    await job().runDue(TUESDAY);
    const content = (await syntheses())[0]!.content as unknown as SynthesisContent;
    expect(content.sensitive).toHaveLength(1);
    expect(content.sensitive[0]).toMatchObject({ area: 'THOUGHT_RECORDS', date: TO });
  });
});
