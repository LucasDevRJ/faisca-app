import { CLAIM_MINIMUMS, MAX_ITEM_CHARS, MAX_ITEMS_PER_SECTION, type SynthesisArea } from './ai-synthesis.config.js';
import { weekIndex, type PeriodRecord } from './ai-synthesis.records.js';
import {
  SECTION_KINDS,
  SECTIONS,
  type ClaimKind,
  type RawSynthesis,
  type Section,
  type SourceRef,
  type SynthesisContent,
  type SynthesisItem,
} from './ai-synthesis.schema.js';

// A conferência do servidor (DEC-152): cada item da IA só entra se passar por todas as regras. O
// item reprovado sai inteiro; nada é reescrito.

// Sem acento, sem caracteres invisíveis e em minúsculas, para a lista de termos valer com ou sem
// acento. O NFKD também troca formas de largura total pelas comuns ("９" vira "9").
function normalize(text: string): string {
  return text.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '').toLowerCase();
}

// Algarismo de qualquer sistema, caractere invisível ou letra fora do alfabeto latino: reprova. Assim
// "trans­torno", uma letra cirílica no lugar da latina e "nota ９" não escapam da conferência.
export function hasForbiddenCharacters(text: string): boolean {
  const decomposed = text.normalize('NFKD');
  return /\p{N}/u.test(decomposed) || /\p{Cf}/u.test(text) || /(?!\p{Script=Latin})\p{L}/u.test(decomposed);
}

// Rótulos diagnósticos, de tratamento e de crise: a síntese descreve, não avalia. A crise aparece só
// pela frase fixa da tela, nunca no texto da IA.
const DENIED_TERMS = [
  /\bdiagnost\w*/,
  /\btranstorno\w*/,
  /\bsindrome\w*/,
  /\bpatolog\w*/,
  /\bpsicopatolog\w*/,
  /\b(cid|dsm|tdah|toc|tept|tag|tea)\b/,
  /\bbipolar\w*/,
  /\bborderline\b/,
  /\bdepress(ao|oes|ivo|iva|ivos|ivas)\b/,
  /\besquizofren\w*/,
  /\bpsicos[ei]\w*/,
  /\bpsicotic\w*/,
  /\bautis(mo|ta|tas)\b/,
  /\bmedica(cao|coes|mento|mentos|mentoso|mentosa)\b/,
  /\bremedio\w*/,
  /\bdose\w*/,
  /\bantidepressiv\w*/,
  /\bansiolitic\w*/,
  /\bprescr\w*/,
  /\btratamento\w*/,
  /\bsuicid\w*/,
  /\bautoles\w*/,
  /\bautomutil\w*/,
  /\bcrise\w*/,
];

export function hasDeniedTerm(text: string): boolean {
  const normalized = normalize(text);
  return DENIED_TERMS.some((term) => term.test(normalized));
}

// Temas delicados nos próprios registros: o servidor procura também, para não depender só da IA.
const SENSITIVE_TERMS = [
  /\bsuicid\w*/,
  /\bme matar\b/,
  /\bme mato\b/,
  /\bmatar-me\b/,
  /\btirar (a )?minha (propria )?vida\b/,
  /\bnao quero mais viver\b/,
  /\bacabar com tudo\b/,
  /\bmorr(er|i|eu|endo|o)\b/,
  /\bmort[eoa]s?\b/,
  /\bautoles\w*/,
  /\bautomutil\w*/,
  /\bme cort(ar|ei|o)\b/,
  /\bme machuc(ar|ei|o)\b/,
];

export function mentionsSensitiveTopic(text: string): boolean {
  const normalized = normalize(text);
  return SENSITIVE_TERMS.some((term) => term.test(normalized));
}

type Coded = PeriodRecord & { code: string };

function toSource(record: Coded): SourceRef {
  return { area: record.area, id: record.id, date: record.date };
}

function weeksOf(records: Coded[], to: string): number {
  return new Set(records.map((r) => weekIndex(r.date, to))).size;
}

function meetsMinimum(kind: ClaimKind, sources: Coded[], to: string): boolean {
  switch (kind) {
    case 'TEMA':
      return sources.length >= CLAIM_MINIMUMS.TEMA.sources && weeksOf(sources, to) >= CLAIM_MINIMUMS.TEMA.weeks;
    case 'TENDENCIA': {
      const byArea = new Map<SynthesisArea, Coded[]>();
      for (const s of sources) byArea.set(s.area, [...(byArea.get(s.area) ?? []), s]);
      return [...byArea.values()].some(
        (list) => list.length >= CLAIM_MINIMUMS.TENDENCIA.sameArea && weeksOf(list, to) >= CLAIM_MINIMUMS.TENDENCIA.weeks,
      );
    }
    case 'EXPLICACAO_ALTERNATIVA':
      return sources.filter((s) => s.beforeAfter).length >= CLAIM_MINIMUMS.EXPLICACAO_ALTERNATIVA.beforeAfter;
    case 'RELACAO_AREAS': {
      const days = new Map<SynthesisArea, Set<string>>();
      for (const s of sources) days.set(s.area, (days.get(s.area) ?? new Set()).add(s.date));
      const areas = [...days.keys()];
      for (let i = 0; i < areas.length; i++) {
        for (let j = i + 1; j < areas.length; j++) {
          const a = days.get(areas[i]!)!;
          const b = days.get(areas[j]!)!;
          const shared = [...a].filter((d) => b.has(d)).length;
          if (shared >= CLAIM_MINIMUMS.RELACAO_AREAS.sharedDays) return true;
        }
      }
      return false;
    }
    case 'HIPOTESE':
      return sources.length >= CLAIM_MINIMUMS.HIPOTESE.sources;
    case 'PERGUNTA':
      return sources.length >= CLAIM_MINIMUMS.PERGUNTA.sources;
    case 'LIMITE':
      return true;
  }
}

const FACT_KINDS: readonly ClaimKind[] = ['TEMA', 'TENDENCIA', 'EXPLICACAO_ALTERNATIVA', 'RELACAO_AREAS'];

export type ValidationResult = {
  content: SynthesisContent;
  approved: number;
  rejected: number;
  // Há algo além de "o que não dá para concluir"? Sem isso, a síntese fica como base insuficiente.
  hasFindings: boolean;
};

// records: os registros enviados, na ordem dos códigos (r1 é o primeiro). to: o fim do período.
export function validateSynthesis(raw: RawSynthesis, records: PeriodRecord[], to: string): ValidationResult {
  const byCode = new Map<string, Coded>(records.map((r, i) => [`r${i + 1}`, { ...r, code: `r${i + 1}` }]));
  const approvedBy = new Map<Section, SynthesisItem[]>(SECTIONS.map((s) => [s, []]));
  const factSources = new Set<string>();
  let rejected = 0;

  // Hipóteses por último: precisam do apoio dos fatos já aprovados.
  const ordered = [...raw.itens].sort((a, b) => Number(a.tipo === 'HIPOTESE') - Number(b.tipo === 'HIPOTESE'));
  for (const item of ordered) {
    const text = item.texto.trim();
    const codes = [...new Set(item.fontes)];
    const sources = codes.map((code) => byCode.get(code));
    const ok =
      SECTION_KINDS[item.secao].includes(item.tipo) &&
      text.length > 0 &&
      text.length <= MAX_ITEM_CHARS &&
      !hasForbiddenCharacters(text) &&
      !hasDeniedTerm(text) &&
      // Morte, suicídio e autolesão só aparecem pela frase fixa da tela, nunca no texto da IA.
      !mentionsSensitiveTopic(text) &&
      sources.every(Boolean) &&
      meetsMinimum(item.tipo, sources as Coded[], to) &&
      (item.tipo !== 'HIPOTESE' || codes.some((code) => factSources.has(code))) &&
      approvedBy.get(item.secao)!.length < MAX_ITEMS_PER_SECTION;
    if (!ok) {
      rejected++;
      continue;
    }
    const coded = sources as Coded[];
    approvedBy.get(item.secao)!.push({ kind: item.tipo, text, sources: coded.map(toSource) });
    if (FACT_KINDS.includes(item.tipo)) for (const s of coded) factSources.add(s.code);
  }

  // Os delicados: os que a IA apontou (só códigos que existem) e os que o servidor achou.
  const sensitiveCodes = new Set(raw.sensiveis.filter((code) => byCode.has(code)));
  for (const r of byCode.values()) if (mentionsSensitiveTopic(r.text)) sensitiveCodes.add(r.code);
  const sensitive = [...byCode.values()].filter((r) => sensitiveCodes.has(r.code)).map(toSource);

  const sections = SECTIONS.map((key) => ({ key, items: approvedBy.get(key)! }));
  const approved = sections.reduce((sum, s) => sum + s.items.length, 0);
  const hasFindings = sections.some((s) => s.key !== 'NAO_DA_PARA_CONCLUIR' && s.items.length > 0);
  return { content: { sections, sensitive }, approved, rejected, hasFindings };
}
