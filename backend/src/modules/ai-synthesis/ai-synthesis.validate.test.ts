import { describe, expect, it } from 'vitest';
import { addDays } from '../../lib/dates.js';
import type { SynthesisArea } from './ai-synthesis.config.js';
import type { PeriodRecord } from './ai-synthesis.records.js';
import type { RawSynthesis } from './ai-synthesis.schema.js';
import { hasDeniedTerm, hasForbiddenCharacters, mentionsSensitiveTopic, validateSynthesis } from './ai-synthesis.validate.js';

// A conferência do servidor (DEC-152), item a item. Dados fictícios (regra 5).
const TO = '2026-12-07';

function record(area: SynthesisArea, daysBack: number, extra: Partial<PeriodRecord> = {}): PeriodRecord {
  return {
    area,
    id: `00000000-0000-4000-8000-${String(daysBack).padStart(4, '0')}${area.length}`.padEnd(36, '0').slice(0, 36),
    date: addDays(TO, -daysBack),
    beforeAfter: false,
    fields: {},
    text: 'Texto fictício',
    ...extra,
  };
}

// 20 dias de sono e humor (r1..r20) e 20 pensamentos nos mesmos dias (r21..r40), com antes e depois.
const RECORDS: PeriodRecord[] = [
  ...Array.from({ length: 20 }, (_, i) => record('SLEEP_MOOD', 19 - i)),
  ...Array.from({ length: 20 }, (_, i) => record('THOUGHT_RECORDS', 19 - i, { beforeAfter: true })),
];
const codes = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `r${from + i}`);

function check(itens: RawSynthesis['itens'], sensiveis: string[] = []) {
  return validateSynthesis({ itens, sensiveis }, RECORDS, TO);
}

describe('conferência dos itens', () => {
  it('aprova um tema com 3 fontes de 2 semanas e reprova com fontes de uma semana só', () => {
    const ok = check([{ secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'O medo de errar aparece.', fontes: codes(21, 30) }]);
    expect(ok.approved).toBe(1);
    const sameWeek = check([{ secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'O medo de errar aparece.', fontes: codes(38, 40) }]);
    expect(sameWeek.approved).toBe(0);
    expect(sameWeek.rejected).toBe(1);
  });

  it('reprova o tipo fora da seção, algarismos, termos clínicos e código que não existe', () => {
    const result = check([
      { secao: 'HIPOTESES', tipo: 'TEMA', texto: 'Tema na seção errada.', fontes: codes(21, 30) },
      { secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'Dormiu 7 horas na média.', fontes: codes(21, 30) },
      { secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'Parece um quadro de Depressão.', fontes: codes(21, 30) },
      { secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'Sinais de diagnóstico.', fontes: codes(21, 30) },
      { secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'Fonte inventada.', fontes: ['r21', 'r22', 'r999'] },
      { secao: 'MAIS_APARECE', tipo: 'TEMA', texto: '   ', fontes: codes(21, 30) },
      { secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'A vontade de morrer aparece.', fontes: codes(21, 30) },
    ]);
    expect(result.approved).toBe(0);
    expect(result.rejected).toBe(7);
    expect(result.hasFindings).toBe(false);
  });

  it('confere a tendência pela mesma área, em 3 semanas', () => {
    const ok = check([{ secao: 'MUDOU', tipo: 'TENDENCIA', texto: 'O humor subiu.', fontes: codes(1, 20) }]);
    expect(ok.approved).toBe(1);
    // 6 fontes, mas de duas áreas: não conta como tendência de uma área.
    const mixed = check([{ secao: 'MUDOU', tipo: 'TENDENCIA', texto: 'O humor subiu.', fontes: ['r1', 'r2', 'r3', 'r21', 'r22', 'r23'] }]);
    expect(mixed.approved).toBe(0);
  });

  it('pede o antes e o depois na explicação alternativa', () => {
    const ok = check([{ secao: 'AJUDA', tipo: 'EXPLICACAO_ALTERNATIVA', texto: 'A emoção fica mais leve.', fontes: codes(21, 23) }]);
    expect(ok.approved).toBe(1);
    const noAfter = check([{ secao: 'AJUDA', tipo: 'EXPLICACAO_ALTERNATIVA', texto: 'A emoção fica mais leve.', fontes: codes(1, 3) }]);
    expect(noAfter.approved).toBe(0);
  });

  it('pede 14 dias com as duas áreas na relação entre áreas', () => {
    const ok = check([{ secao: 'AJUDA', tipo: 'RELACAO_AREAS', texto: 'Dormir melhor vem junto de menos cobrança.', fontes: [...codes(1, 14), ...codes(21, 34)] }]);
    expect(ok.approved).toBe(1);
    const few = check([{ secao: 'AJUDA', tipo: 'RELACAO_AREAS', texto: 'Dormir melhor vem junto de menos cobrança.', fontes: [...codes(1, 13), ...codes(21, 33)] }]);
    expect(few.approved).toBe(0);
  });

  it('só aprova a hipótese com apoio num fato aprovado', () => {
    const alone = check([{ secao: 'HIPOTESES', tipo: 'HIPOTESE', texto: 'Talvez a cobrança pese mais.', fontes: codes(21, 23) }]);
    expect(alone.approved).toBe(0);
    const supported = check([
      { secao: 'HIPOTESES', tipo: 'HIPOTESE', texto: 'Talvez a cobrança pese mais.', fontes: codes(21, 23) },
      { secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'A cobrança aparece.', fontes: codes(21, 30) },
    ]);
    expect(supported.approved).toBe(2);
    const hypotheses = supported.content.sections.find((s) => s.key === 'HIPOTESES')!;
    expect(hypotheses.items[0]!.sources[0]).toEqual({ area: 'THOUGHT_RECORDS', id: RECORDS[20]!.id, date: RECORDS[20]!.date });
  });

  it('guarda no máximo 5 itens por seção e devolve as seis seções', () => {
    const many = Array.from({ length: 7 }, () => ({ secao: 'MAIS_APARECE' as const, tipo: 'TEMA' as const, texto: 'Um tema.', fontes: codes(21, 30) }));
    const result = check(many);
    expect(result.approved).toBe(5);
    expect(result.content.sections.map((s) => s.key)).toEqual([
      'MAIS_APARECE',
      'MUDOU',
      'AJUDA',
      'HIPOTESES',
      'PERGUNTAS',
      'NAO_DA_PARA_CONCLUIR',
    ]);
  });

  it('junta os registros delicados apontados pela IA e os achados pelo servidor', () => {
    const records = [...RECORDS];
    records[4] = { ...records[4]!, text: 'Pensei em morrer naquela noite' };
    const result = validateSynthesis({ itens: [], sensiveis: ['r10', 'r999'] }, records, TO);
    expect(result.content.sensitive.map((s) => s.id)).toEqual([records[4]!.id, records[9]!.id]);
  });
});

describe('caracteres disfarçados', () => {
  it('reprova invisíveis, letras de outro alfabeto e algarismos de qualquer sistema', () => {
    for (const text of ['trans​torno', 'depress­ão', 'transтorno', 'transtоrno', 'nota ９', 'nota ²']) {
      expect(hasForbiddenCharacters(text)).toBe(true);
    }
    expect(hasForbiddenCharacters('Ação, “medo” e reflexão — em português.')).toBe(false);
  });

  it('o item com caractere disfarçado sai da síntese', () => {
    const result = check([{ secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'Um trans­torno aparece.', fontes: codes(21, 30) }]);
    expect(result.approved).toBe(0);
  });
});

describe('listas de termos', () => {
  it('pega os termos com e sem acento', () => {
    expect(hasDeniedTerm('Um TRANSTORNO de ansiedade')).toBe(true);
    expect(hasDeniedTerm('falou do remédio')).toBe(true);
    expect(hasDeniedTerm('sintomas de TDAH')).toBe(true);
    expect(hasDeniedTerm('Ela se sentiu ansiosa no trabalho')).toBe(false);
  });

  it('acha temas delicados no texto do registro', () => {
    expect(mentionsSensitiveTopic('Não quero mais viver assim')).toBe(true);
    expect(mentionsSensitiveTopic('pensei em me machucar')).toBe(true);
    expect(mentionsSensitiveTopic('Dia cansativo no trabalho')).toBe(false);
  });
});
