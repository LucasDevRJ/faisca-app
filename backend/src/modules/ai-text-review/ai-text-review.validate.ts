import { matchedDeniedTerms, mentionsSensitiveTopic, normalizeForMatch } from '../../lib/sensitive-topics.js';

// Conferência estrita do servidor para a revisão leve (DEC-160).
// O objetivo é garantir que a IA corrigiu apenas ortografia/digitação, abreviações comuns em pt-BR,
// pontuação e quebras de parágrafo — nunca reescreveu o estilo, nunca suavizou emoções, nunca
// inventou/apagou palavras, nunca alterou números nem introduziu rótulos clínicos.

export type LightReviewValidation =
  | { ok: true; text: string; changed: boolean }
  | {
      ok: false;
      reason:
        | 'LENGTH'
        | 'SIZE_DRIFT'
        | 'FORBIDDEN_CHARS'
        | 'NEW_CLINICAL_TERM'
        | 'NEW_SENSITIVE_TERM'
        | 'NUMBERS_CHANGED'
        | 'WORDS_CHANGED'
        | 'TOO_MANY_TYPO_CHANGES';
    };

// Teto de comprimento de token para distância de edição: palavras reais em pt-BR não passam disso
// e tokens sintéticos gigantes só passam se forem exatamente iguais (evita DoS/OOM).
const MAX_TYPO_TOKEN_LENGTH = 64;

// Abreviações muito comuns na escrita rápida em pt-BR (1 token -> 1 token normalizado).
// Usa Map para eliminar qualquer colisão com Object.prototype (ex.: "constructor", "toString").
const SINGLE_WORD_ABBREVIATIONS = new Map<string, readonly string[]>([
  ['pq', ['porque']],
  ['q', ['que']],
  ['vc', ['voce']],
  ['vcs', ['voces']],
  ['mto', ['muito']],
  ['mta', ['muita']],
  ['mtos', ['muitos']],
  ['mtas', ['muitas']],
  ['mt', ['muito', 'muita']],
  ['tb', ['tambem']],
  ['tbm', ['tambem']],
  ['hj', ['hoje']],
  ['td', ['tudo']],
  ['tdo', ['tudo']],
  ['tda', ['toda']],
  ['tds', ['todos', 'todas']],
  ['cmg', ['comigo']],
  ['ctg', ['contigo']],
  ['ngm', ['ninguem']],
  ['nd', ['nada']],
  ['msg', ['mensagem']],
  ['msgs', ['mensagens']],
  ['obs', ['observacao']],
  ['blz', ['beleza']],
  ['eh', ['e']],
  ['ta', ['esta']],
  ['tao', ['estao']],
  ['tava', ['estava']],
  ['tavam', ['estavam']],
  ['to', ['estou']],
  ['pra', ['para', 'pra']],
  ['pro', ['para', 'pro']],
  ['pras', ['para', 'pras']],
  ['pros', ['para', 'pros']],
  ['num', ['nao', 'num']],
  ['naum', ['nao']],
  ['n', ['nao']],
  ['s', ['sim']],
  ['kd', ['cade']],
  ['qdo', ['quando']],
  ['qnd', ['quando']],
  ['qndo', ['quando']],
  ['qto', ['quanto']],
  ['qnt', ['quanto']],
  ['qnto', ['quanto']],
  ['ctz', ['certeza']],
  ['dps', ['depois']],
  ['dms', ['demais']],
  ['msm', ['mesmo', 'mesma']],
  ['msmo', ['mesmo']],
  ['msma', ['mesma']],
  ['flw', ['falou']],
  ['vlw', ['valeu']],
  ['obg', ['obrigado', 'obrigada']],
  ['obgd', ['obrigado', 'obrigada']],
  ['obgda', ['obrigada']],
  ['hrs', ['horas']],
  ['hr', ['hora']],
  ['min', ['minutos', 'minuto']],
  ['mins', ['minutos']],
  ['seg', ['segunda']],
  ['ter', ['terca']],
  ['qua', ['quarta']],
  ['qui', ['quinta']],
  ['sex', ['sexta']],
  ['sab', ['sabado']],
  ['dom', ['domingo']],
  ['vdd', ['verdade']],
  ['qq', ['qualquer']],
  ['qlqr', ['qualquer']],
  ['qqlr', ['qualquer']],
  ['algm', ['alguem']],
  ['bjs', ['beijos']],
  ['abs', ['abracos']],
  ['agr', ['agora']],
  ['aki', ['aqui']],
  ['aq', ['aqui']],
  ['cm', ['com']],
  ['cnv', ['conversa', 'conversar']],
]);

// Abreviações 1 token -> 2 ou 3 tokens normalizados.
const MULTI_WORD_ABBREVIATIONS = new Map<string, readonly (readonly string[])[]>([
  ['pq', [['por', 'que']]],
  ['oq', [['o', 'que']]],
  ['pfv', [['por', 'favor']]],
  ['pfvr', [['por', 'favor']]],
  ['fds', [['fim', 'de', 'semana']]],
  ['pro', [['para', 'o']]],
  ['pros', [['para', 'os']]],
  ['pra', [['para', 'a']]],
  ['pras', [['para', 'as']]],
  ['tdb', [['tudo', 'bem']]],
  ['plmns', [['pelo', 'menos']]],
]);

const WORD_REGEX = /[\p{L}\p{N}]+/gu;
const CONTROL_CHAR_REGEX = /(?!\n|\t)\p{Cc}/u;
const INVISIBLE_CHAR_GLOBAL = /\p{Cf}/gu;
const NON_LATIN_LETTER_GLOBAL = /(?!\p{Script=Latin})\p{L}/gu;

function extractTokens(text: string): string[] {
  return text.match(WORD_REGEX) ?? [];
}

function extractNumbers(text: string): string[] {
  return text.normalize('NFKD').match(/\d+/g) ?? [];
}

// Conta ocorrências por codepoint para garantir que a revisão nunca introduz novos caracteres
// invisíveis (como BiDi overrides \u202E) nem novos homóglifos não-latinos mesmo quando o texto
// original já tinha algum emoji ZWJ (\u200D) ou símbolo grego (α).
function countMatches(text: string, regex: RegExp): Map<string, number> {
  const counts = new Map<string, number>();
  for (const match of text.matchAll(regex)) {
    const ch = match[0];
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  return counts;
}

function hasAddedCodepoints(orig: string, rev: string, regex: RegExp): boolean {
  const revCounts = countMatches(rev, regex);
  if (revCounts.size === 0) return false;
  const origCounts = countMatches(orig, regex);
  for (const [ch, revCount] of revCounts) {
    if (revCount > (origCounts.get(ch) ?? 0)) return true;
  }
  return false;
}

// Remove hífens entre letras para detectar termos clínicos/sensíveis quebrados (ex.: "depress-ão", "morr-er").
function withoutInternalHyphens(text: string): string {
  return text.replace(/(?<=\p{L})-(?=\p{L})/gu, '');
}

// Distância de Damerau-Levenshtein acotada a maxDist (1 ou 2), com 3 linhas rolantes Int32Array
// e saída antecipada. Memória O(n) <= 260 bytes e tempo O(n) garantido pelo teto de token.
function damerauLevenshteinWithin(a: string, b: string, maxDist: number): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (m > MAX_TYPO_TOKEN_LENGTH || n > MAX_TYPO_TOKEN_LENGTH) return maxDist + 1;
  if (m === 0) return n;
  if (n === 0) return m;

  const INF = maxDist + 1;
  let prevPrev = new Int32Array(n + 1);
  let prev = new Int32Array(n + 1);
  let curr = new Int32Array(n + 1);

  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr.fill(INF);
    const jStart = Math.max(1, i - maxDist);
    const jEnd = Math.min(n, i + maxDist);
    if (i <= maxDist) curr[0] = i;

    let rowMin = curr[0]!;
    for (let j = jStart; j <= jEnd; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prevPrev[j - 2]! + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prevPrev;
    prevPrev = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n]!;
}

function isPureDigits(token: string): boolean {
  return /^\d+$/.test(token);
}

type MatchKind = 'exact' | 'abbrev' | 'typo' | null;

// Confere se uma palavra revisada é uma correção estritamente leve da original.
function matchSingleWord(origNorm: string, revNorm: string): MatchKind {
  if (origNorm === revNorm) return 'exact';

  // Qualquer número puro tem que ser exato.
  if (isPureDigits(origNorm) || isPureDigits(revNorm)) return null;

  const abbrevTargets = SINGLE_WORD_ABBREVIATIONS.get(origNorm);
  if (abbrevTargets?.includes(revNorm)) return 'abbrev';

  // Palavras muito curtas (1-3 letras) fora da tabela não aceitam substituição por distância:
  // evita trocar "bem" por "sem", "mal" por "mas", "nao" por "tao" ou "dor" por "por".
  if (origNorm.length <= 3 || revNorm.length <= 3) return null;

  // Tokens gigantes ou diferença > 2 nunca são erro de digitação.
  if (
    origNorm.length > MAX_TYPO_TOKEN_LENGTH ||
    revNorm.length > MAX_TYPO_TOKEN_LENGTH ||
    Math.abs(origNorm.length - revNorm.length) > 2
  ) {
    return null;
  }

  const maxLen = Math.max(origNorm.length, revNorm.length);

  // Palavras de 4-5 letras: distância 1, exigindo mesma inicial, transposição inicial ou 'h' mudo.
  if (maxLen <= 5) {
    const dist = damerauLevenshteinWithin(origNorm, revNorm, 1);
    if (dist > 1) return null;
    const sameFirst = origNorm[0] === revNorm[0];
    const transposedFirstTwo =
      origNorm.length >= 2 &&
      revNorm.length >= 2 &&
      origNorm[0] === revNorm[1] &&
      origNorm[1] === revNorm[0];
    const silentH =
      (origNorm.startsWith('h') && origNorm.slice(1) === revNorm) ||
      (revNorm.startsWith('h') && revNorm.slice(1) === origNorm);
    return sameFirst || transposedFirstTwo || silentH ? 'typo' : null;
  }

  // Palavras de 6+ letras: até 2 edições de digitação/ortografia.
  const dist = damerauLevenshteinWithin(origNorm, revNorm, 2);
  return dist <= 2 ? 'typo' : null;
}

function isGluedCompatible(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 6 || a.length > MAX_TYPO_TOKEN_LENGTH || b.length > MAX_TYPO_TOKEN_LENGTH) return false;
  if (Math.abs(a.length - b.length) > 1) return false;
  return damerauLevenshteinWithin(a, b, 1) <= 1;
}

// Alinhamento estrito iterativo em banda (O(m * banda), sem recursão profunda em textos longos).
// Permite apenas 1->1, 1->2/3 (abreviação ou palavra colada) e 2->1 (hífen/separação), preservando
// a ordem exata sem inserção nem remoção de palavras livres.
function alignTokens(
  origRaw: string[],
  revRaw: string[],
  origDenied: Set<number>,
  origSensitive: boolean,
): { ok: boolean; typoCount: number } {
  const orig = origRaw.map(normalizeForMatch);
  const rev = revRaw.map(normalizeForMatch);
  const m = orig.length;
  const n = rev.length;

  const band = Math.min(40, Math.max(6, Math.ceil(m * 0.08) + 2));
  if (Math.abs(m - n) > band) {
    return { ok: false, typoCount: 0 };
  }

  const INF = Number.MAX_SAFE_INTEGER;
  const dp = new Map<number, number>();
  const keyOf = (i: number, j: number) => i * (n + 1) + j;
  const getDp = (i: number, j: number) => dp.get(keyOf(i, j)) ?? INF;

  dp.set(keyOf(m, n), 0);

  for (let i = m - 1; i >= 0; i--) {
    const jMin = Math.max(0, i - band);
    const jMax = Math.min(n - 1, i + band);
    const origWord = orig[i]!;
    const multiTargets = MULTI_WORD_ABBREVIATIONS.get(origWord);

    for (let j = jMax; j >= jMin; j--) {
      let best = INF;

      // 1 -> 1 (verifica o sufixo alcançável antes de calcular distância)
      const restSingle = getDp(i + 1, j + 1);
      if (restSingle !== INF) {
        const single = matchSingleWord(origWord, rev[j]!);
        if (single !== null) {
          best = Math.min(best, restSingle + (single === 'typo' ? 1 : 0));
        }
      }

      // 1 -> 2 ou 1 -> 3 (abreviação multi-palavra ou palavras coladas sem espaço)
      for (const span of [2, 3]) {
        if (j + span <= n) {
          const rest = getDp(i + 1, j + span);
          if (rest !== INF) {
            const revSlice = rev.slice(j, j + span);
            const isKnownMulti = multiTargets?.some(
              (target) => target.length === span && target.every((w, idx) => w === revSlice[idx]),
            );
            const joined = revSlice.join('');
            const introducesBlocked =
              [...matchedDeniedTerms(joined)].some((idx) => !origDenied.has(idx)) ||
              (!origSensitive && mentionsSensitiveTopic(joined));
            const isSplitGlued =
              !introducesBlocked &&
              !isPureDigits(origWord) &&
              revSlice.every((w) => !isPureDigits(w)) &&
              isGluedCompatible(origWord, joined);

            if (isKnownMulti || isSplitGlued) {
              best = Math.min(best, rest + (isKnownMulti ? 0 : 1));
            }
          }
        }
      }

      // 2 -> 1 (duas palavras separadas por espaço/hífen que se juntam, ex.: "auto estima" -> "autoestima")
      if (i + 2 <= m) {
        const rest = getDp(i + 2, j + 1);
        if (rest !== INF) {
          const joinedOrig = origWord + orig[i + 1]!;
          const isMerged =
            !isPureDigits(origWord) &&
            !isPureDigits(orig[i + 1]!) &&
            !isPureDigits(rev[j]!) &&
            isGluedCompatible(joinedOrig, rev[j]!);
          if (isMerged) {
            best = Math.min(best, rest + (joinedOrig === rev[j] ? 0 : 1));
          }
        }
      }

      if (best !== INF) {
        dp.set(keyOf(i, j), best);
      }
    }
  }

  const typos = getDp(0, 0);
  return { ok: typos !== INF, typoCount: typos === INF ? 0 : typos };
}

export function validateLightReview(original: string, suggested: string, maxLength: number): LightReviewValidation {
  const orig = original.replace(/\r\n?/g, '\n').trim();
  const rev = suggested.replace(/\r\n?/g, '\n').trim();

  if (rev.length === 0 || rev.length > maxLength) {
    return { ok: false, reason: 'LENGTH' };
  }

  // Caracteres de controle (exceto \n e \t), como NUL (\u0000), são sempre bloqueados na sugestão.
  if (CONTROL_CHAR_REGEX.test(rev)) {
    return { ok: false, reason: 'FORBIDDEN_CHARS' };
  }

  if (rev === orig) {
    return { ok: true, text: orig, changed: false };
  }

  // Comprimento desproporcional indica resumo ou conteúdo inventado.
  const minAllowed = Math.floor(orig.length * 0.75);
  const maxAllowed = Math.ceil(orig.length * 1.35) + 15;
  if (rev.length < minAllowed || rev.length > maxAllowed) {
    return { ok: false, reason: 'SIZE_DRIFT' };
  }

  // Nenhum caractere invisível (ex.: BiDi override \u202E) nem letra não-latina (ex.: homóglifo
  // cirílico) pode ser acrescentado além das contagens exatas já presentes no texto original.
  if (
    hasAddedCodepoints(orig, rev, INVISIBLE_CHAR_GLOBAL) ||
    hasAddedCodepoints(orig.normalize('NFKD'), rev.normalize('NFKD'), NON_LATIN_LETTER_GLOBAL)
  ) {
    return { ok: false, reason: 'FORBIDDEN_CHARS' };
  }

  // A IA nunca pode introduzir rótulos diagnósticos/tratamento nem termos de crise ausentes no
  // original — conferindo também palavras quebradas por hífen interno (ex.: "depress-ão", "morr-er").
  const origDenied = new Set([...matchedDeniedTerms(orig), ...matchedDeniedTerms(withoutInternalHyphens(orig))]);
  const revDenied = new Set([...matchedDeniedTerms(rev), ...matchedDeniedTerms(withoutInternalHyphens(rev))]);
  for (const idx of revDenied) {
    if (!origDenied.has(idx)) {
      return { ok: false, reason: 'NEW_CLINICAL_TERM' };
    }
  }
  const origSensitive = mentionsSensitiveTopic(orig) || mentionsSensitiveTopic(withoutInternalHyphens(orig));
  const revSensitive = mentionsSensitiveTopic(rev) || mentionsSensitiveTopic(withoutInternalHyphens(rev));
  if (!origSensitive && revSensitive) {
    return { ok: false, reason: 'NEW_SENSITIVE_TERM' };
  }

  // Números precisam permanecer 100% idênticos na mesma ordem.
  const origNumbers = extractNumbers(orig);
  const revNumbers = extractNumbers(rev);
  if (origNumbers.length !== revNumbers.length || origNumbers.some((num, idx) => num !== revNumbers[idx])) {
    return { ok: false, reason: 'NUMBERS_CHANGED' };
  }

  // Alinhamento estrito de palavras na mesma ordem.
  const origTokens = extractTokens(orig);
  const revTokens = extractTokens(rev);
  if (origTokens.length === 0 || revTokens.length === 0) {
    return { ok: false, reason: 'WORDS_CHANGED' };
  }

  const aligned = alignTokens(origTokens, revTokens, origDenied, origSensitive);
  if (!aligned.ok) {
    return { ok: false, reason: 'WORDS_CHANGED' };
  }

  // Se uma parcela excessiva de palavras foi alterada por distância (além de acento/caixa/abreviação),
  // reprova por segurança contra reescrita disfarçada.
  const maxTypoRatio = origTokens.length <= 8 ? 0.5 : 0.4;
  if (aligned.typoCount > Math.max(2, Math.ceil(origTokens.length * maxTypoRatio))) {
    return { ok: false, reason: 'TOO_MANY_TYPO_CHANGES' };
  }

  return { ok: true, text: rev, changed: true };
}
