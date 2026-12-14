import { describe, expect, it } from 'vitest';
import type { PeriodRecord } from '../ai-synthesis/ai-synthesis.records.js';
import { buildJourneyProviderInput } from './ai-journey.provider.js';
import { computeMonthlyMetrics, selectJourneyRecords, type JourneyAboutMe } from './ai-journey.records.js';
import { ABOUT_ME_CODE, validateJourney } from './ai-journey.validate.js';

function makeRecord(overrides: Partial<PeriodRecord> & { id: string; date: string }): PeriodRecord {
  return {
    area: 'ACTIVITIES',
    beforeAfter: false,
    fields: { atividade: 'Caminhada fictícia', estado: 'CONCLUIDA', prazer: 7 },
    text: 'Caminhada fictícia',
    ...overrides,
  };
}

describe('computeMonthlyMetrics e buildJourneyProviderInput', () => {
  it('agrega métricas por mês e envia apenas posição relativa (nunca datas reais)', () => {
    const records: PeriodRecord[] = [
      makeRecord({
        id: '00000000-0000-0000-0000-000000000001',
        area: 'SLEEP_MOOD',
        date: '2026-09-10',
        fields: { humor: 6, qualidadeDoSono: 5, minutosDeSono: 360 },
        text: 'cansado',
      }),
      makeRecord({
        id: '00000000-0000-0000-0000-000000000002',
        area: 'ACTIVITIES',
        date: '2026-11-15',
        fields: { atividade: 'Leitura', estado: 'CONCLUIDA' },
        text: 'Leitura',
      }),
      makeRecord({
        id: '00000000-0000-0000-0000-000000000003',
        area: 'SLEEP_MOOD',
        date: '2026-11-16',
        fields: { humor: 8, qualidadeDoSono: 7, minutosDeSono: 450 },
        text: 'tranquilo',
      }),
    ];
    const aboutMe: JourneyAboutMe = {
      id: '00000000-0000-0000-0000-000000000099',
      aboutMe: 'Rotina fictícia',
      goals: 'Dormir melhor',
      habits: null,
      text: 'Rotina fictícia\nDormir melhor',
    };

    const monthly = computeMonthlyMetrics(records);
    expect(monthly).toHaveLength(2);
    expect(monthly[0]).toMatchObject({ month: '2026-09', records: 1, avgMood: 6, avgSleepQuality: 5 });
    expect(monthly[1]).toMatchObject({
      month: '2026-11',
      records: 2,
      avgMood: 8,
      avgSleepQuality: 7,
      completedActivities: 1,
    });

    const input = buildJourneyProviderInput({
      records,
      aboutMe,
      monthlyMetrics: monthly,
      from: '2026-09-10',
      to: '2026-11-16',
    });
    const serialized = JSON.stringify(input);
    expect(serialized).not.toContain('2026-09');
    expect(serialized).not.toContain('2026-11');
    expect(serialized).not.toContain('00000000-0000');
    expect(input.sobreMim?.codigo).toBe(ABOUT_ME_CODE);
    expect(input.resumoMensal[0]?.mes).toBe(1);
    expect(input.resumoMensal[1]?.mes).toBe(2);
  });

  it('limita registros mantendo amostra distribuída do histórico e as semanas recentes', () => {
    const many: PeriodRecord[] = Array.from({ length: 450 }, (_, i) => {
      const month = String((i % 9) + 1).padStart(2, '0');
      const day = String((i % 28) + 1).padStart(2, '0');
      return makeRecord({
        id: `00000000-0000-0000-0000-${String(i + 1).padStart(12, '0')}`,
        date: `2026-${month}-${day}`,
      });
    }).sort((a, b) => a.date.localeCompare(b.date));

    const selected = selectJourneyRecords(many, many[many.length - 1]!.date);
    expect(selected.length).toBeLessThanOrEqual(350);
    expect(selected[0]!.date).toBe(many[0]!.date);
    expect(selected[selected.length - 1]!.date).toBe(many[many.length - 1]!.date);
  });
});

describe('validateJourney', () => {
  const r1 = makeRecord({ id: '00000000-0000-0000-0000-000000000001', date: '2026-09-10' });
  const r2 = makeRecord({ id: '00000000-0000-0000-0000-000000000002', date: '2026-11-15' });
  const aboutMe: JourneyAboutMe = {
    id: '00000000-0000-0000-0000-000000000099',
    aboutMe: 'Gosto de caminhar',
    goals: 'Criar rotina de pausas',
    habits: null,
    text: 'Gosto de caminhar\nCriar rotina de pausas',
  };

  it('aprova itens válidos com fontes de registros e Sobre mim, e reprova diagnóstico, algarismo e código inexistente', () => {
    const result = validateJourney(
      {
        itens: [
          {
            secao: 'MUDOU',
            tipo: 'MUDANCA',
            texto: 'Mais recentemente as caminhadas passaram a aparecer com mais frequência.',
            fontes: ['r1', 'r2'],
          },
          {
            secao: 'SOBRE_MIM',
            tipo: 'SOBRE_MIM',
            texto: 'Seu objetivo de criar pausas aparece conectado às atividades recentes.',
            fontes: [ABOUT_ME_CODE, 'r2'],
          },
          {
            secao: 'TEMAS',
            tipo: 'TEMA',
            texto: 'Você apresentou depressão severa nos últimos meses.',
            fontes: ['r1', 'r2'],
          },
          {
            secao: 'AJUDA',
            tipo: 'AJUDA',
            texto: 'Você teve média 8 de prazer nas atividades.',
            fontes: ['r1'],
          },
          {
            secao: 'AJUDA',
            tipo: 'AJUDA',
            texto: 'Fonte que não existe.',
            fontes: ['r999'],
          },
        ],
        sensiveis: [],
      },
      [r1, r2],
      aboutMe,
    );

    expect(result.approved).toBe(2);
    expect(result.rejected).toBe(3);
    expect(result.hasFindings).toBe(true);
    const sobreMimSection = result.content.sections.find((s) => s.key === 'SOBRE_MIM');
    expect(sobreMimSection?.items[0]?.sources[0]).toEqual({ area: 'ABOUT_ME', id: aboutMe.id, date: null });
  });

  it('detecta temas delicados no servidor mesmo se a IA não apontar', () => {
    const sensitiveRecord = makeRecord({
      id: '00000000-0000-0000-0000-000000000003',
      date: '2026-11-16',
      text: 'Pensei em suicídio hoje.',
    });
    const result = validateJourney({ itens: [], sensiveis: [] }, [r1, sensitiveRecord], null);
    expect(result.content.sensitive).toEqual([
      { area: 'ACTIVITIES', id: sensitiveRecord.id, date: sensitiveRecord.date },
    ]);
  });
});
