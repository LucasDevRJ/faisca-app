import { hasDeniedTerm, mentionsSensitiveTopic } from '../../lib/sensitive-topics.js';
import type { PeriodRecord } from '../ai-synthesis/ai-synthesis.records.js';
import { hasForbiddenCharacters } from '../ai-synthesis/ai-synthesis.validate.js';
import { JOURNEY_MAX_ITEM_CHARS, JOURNEY_MAX_ITEMS_PER_SECTION } from './ai-journey.config.js';
import type { JourneyAboutMe } from './ai-journey.records.js';
import {
  JOURNEY_SECTION_KINDS,
  JOURNEY_SECTIONS,
  type JourneyClaimKind,
  type JourneyContent,
  type JourneyItem,
  type JourneySection,
  type JourneySourceRef,
  type RawJourney,
} from './ai-journey.schema.js';

// Conferência do servidor para "Minha jornada com IA" (DEC-173): cada item só entra se passar por
// todas as regras. Item reprovado sai inteiro; nada é reescrito.

export const ABOUT_ME_CODE = 'sobre_mim';

type CodedSource = {
  code: string;
  ref: JourneySourceRef;
  text: string;
};

function meetsMinimum(kind: JourneyClaimKind, sources: CodedSource[]): boolean {
  switch (kind) {
    case 'MUDANCA':
      return sources.length >= 2;
    case 'TEMA':
      return sources.length >= 2;
    case 'SOBRE_MIM':
      return sources.some((s) => s.code === ABOUT_ME_CODE) && sources.length >= 1;
    case 'AJUDA':
      return sources.length >= 1;
    case 'LIMITE':
      return true;
  }
}

export type JourneyValidationResult = {
  content: JourneyContent;
  approved: number;
  rejected: number;
  hasFindings: boolean;
};

export function validateJourney(
  raw: RawJourney,
  records: PeriodRecord[],
  aboutMe: JourneyAboutMe | null,
): JourneyValidationResult {
  const byCode = new Map<string, CodedSource>();
  for (let i = 0; i < records.length; i++) {
    const r = records[i]!;
    const code = `r${i + 1}`;
    byCode.set(code, {
      code,
      ref: { area: r.area, id: r.id, date: r.date },
      text: r.text,
    });
  }
  if (aboutMe) {
    byCode.set(ABOUT_ME_CODE, {
      code: ABOUT_ME_CODE,
      ref: { area: 'ABOUT_ME', id: aboutMe.id, date: null },
      text: aboutMe.text,
    });
  }

  const approvedBy = new Map<JourneySection, JourneyItem[]>(JOURNEY_SECTIONS.map((s) => [s, []]));
  let rejected = 0;

  for (const item of raw.itens) {
    const text = item.texto.trim();
    const codes = [...new Set(item.fontes)];
    const sources = codes.map((code) => byCode.get(code));
    const ok =
      JOURNEY_SECTION_KINDS[item.secao].includes(item.tipo) &&
      text.length > 0 &&
      text.length <= JOURNEY_MAX_ITEM_CHARS &&
      !hasForbiddenCharacters(text) &&
      !hasDeniedTerm(text) &&
      !mentionsSensitiveTopic(text) &&
      sources.every(Boolean) &&
      meetsMinimum(item.tipo, sources as CodedSource[]) &&
      approvedBy.get(item.secao)!.length < JOURNEY_MAX_ITEMS_PER_SECTION;

    if (!ok) {
      rejected++;
      continue;
    }
    approvedBy.get(item.secao)!.push({
      kind: item.tipo,
      text,
      sources: (sources as CodedSource[]).map((s) => s.ref),
    });
  }

  const sensitiveCodes = new Set(raw.sensiveis.filter((code) => byCode.has(code)));
  for (const entry of byCode.values()) {
    if (mentionsSensitiveTopic(entry.text)) sensitiveCodes.add(entry.code);
  }
  const sensitive = [...byCode.values()].filter((entry) => sensitiveCodes.has(entry.code)).map((entry) => entry.ref);

  const sections = JOURNEY_SECTIONS.map((key) => ({ key, items: approvedBy.get(key)! }));
  const approved = sections.reduce((sum, s) => sum + s.items.length, 0);
  const hasFindings = sections.some((s) => s.key !== 'LIMITES' && s.items.length > 0);
  return { content: { sections, sensitive }, approved, rejected, hasFindings };
}
