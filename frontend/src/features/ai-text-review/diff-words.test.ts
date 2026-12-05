import { describe, expect, it } from 'vitest';
import { buildReviewHighlightSegments } from './diff-words';

describe('buildReviewHighlightSegments', () => {
  it('retorna um único segmento sem destaque quando o texto não mudou', () => {
    const text = 'Hoje consegui caminhar por 20 minutos depois do almoço.';
    expect(buildReviewHighlightSegments(text, text)).toEqual([{ text, changed: false }]);
  });

  it('destaca apenas palavras, acentos e pontuações alteradas preservando 100% do texto revisado', () => {
    const original =
      'hoje foi mto cansativo no trabalho tentei fazer a pausa q combinamos mas nao consegui pq me chamaram no meio';
    const reviewed =
      'Hoje foi muito cansativo no trabalho. Tentei fazer a pausa que combinamos, mas não consegui porque me chamaram no meio.';

    const segments = buildReviewHighlightSegments(original, reviewed);
    expect(segments.map((s) => s.text).join('')).toBe(reviewed);

    const changedTexts = segments.filter((s) => s.changed).map((s) => s.text);
    expect(changedTexts).toEqual(
      expect.arrayContaining(['Hoje', 'muito', '.', 'Tentei', 'que', ',', 'não', 'porque']),
    );
    expect(changedTexts).not.toContain('cansativo');
    expect(changedTexts).not.toContain('pausa');
  });

  it('preserva quebras de parágrafo e processa relatos longos de 10.000 caracteres com rapidez', () => {
    const base = 'hoje tentei manter a rotina com calma e fazer uma pausa curta ';
    const original = base.repeat(140).trim();
    const reviewed = `${original.slice(0, 200)}.\n\n${original.slice(200).replace('hoje', 'Hoje')}`;

    const start = Date.now();
    const segments = buildReviewHighlightSegments(original, reviewed);
    expect(Date.now() - start).toBeLessThan(200);
    expect(segments.map((s) => s.text).join('')).toBe(reviewed);
    expect(segments.some((s) => s.changed)).toBe(true);
  });
});
