import { AppError } from '../../errors/app-error.js';
import type { AiSynthesisStatus, Prisma, SharedArea } from '../../generated/prisma/client.js';
import { dateToDateOnly } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import type { PatientLinkAccess } from '../../middlewares/require-patient-access.js';
import { coversArea } from '../auth/privacy.js';
import { KEEP_PER_LINK, SYNTHESIS_AREAS, SYNTHESIS_PRIVACY, type SynthesisArea } from './ai-synthesis.config.js';
import { existingCheckInDates, existingSourceKeys, sourceKey } from './ai-synthesis.records.js';
import {
  PATIENT_SECTIONS,
  type PatientSection,
  type PatientSynthesisContent,
  type SourceRef,
  type SynthesisBase,
  type SynthesisContent,
} from './ai-synthesis.schema.js';

// Síntese do período com IA (DEC-152). O paciente consente por vínculo; a psicóloga só lê, e quem
// gera é o job do servidor (ai-synthesis.job.ts). A regra 1 não ganha exceção nova.

type Db = Prisma.TransactionClient | typeof prisma;

// As áreas que entram: liberadas no vínculo (DEC-097) e cobertas pelo aceite das duas pessoas.
export function synthesisAreasFor(
  sharedAreas: readonly SharedArea[],
  patientVersion: string | null,
  therapistVersion: string | null,
): SynthesisArea[] {
  return SYNTHESIS_AREAS.filter((area) => {
    if (!sharedAreas.includes(area)) return false;
    const privacy = SYNTHESIS_PRIVACY[area];
    return privacy === null || (coversArea(patientVersion, privacy) && coversArea(therapistVersion, privacy));
  });
}

// Revogar o consentimento, tirar uma área ou desfazer o vínculo apaga as sínteses dele na hora.
export async function deleteLinkSyntheses(db: Db, linkId: string): Promise<void> {
  await db.aiSynthesis.deleteMany({ where: { linkId } });
}

// Ficam as mais recentes de cada vínculo (as que ainda estão gerando não contam).
export async function pruneLinkSyntheses(db: Db, linkId: string): Promise<void> {
  const keep = await db.aiSynthesis.findMany({
    where: { linkId, status: { not: 'GERANDO' } },
    orderBy: { periodTo: 'desc' },
    take: KEEP_PER_LINK,
    select: { id: true },
  });
  await db.aiSynthesis.deleteMany({
    where: { linkId, status: { not: 'GERANDO' }, id: { notIn: keep.map((s) => s.id) } },
  });
}

function sourcesOf(content: SynthesisContent | null): SourceRef[] {
  if (!content) return [];
  return [...content.sections.flatMap((section) => section.items.flatMap((item) => item.sources)), ...content.sensitive];
}

// Sai o item com alguma fonte apagada (o texto pode ter vindo dela) e a marca de registro delicado
// que não existe mais. Os itens sem fonte ("o que não dá para concluir") ficam.
function withoutDeletedSources(content: SynthesisContent, existing: Set<string>): SynthesisContent {
  const exists = (ref: SourceRef) => existing.has(sourceKey(ref));
  return {
    sections: content.sections.map((section) => ({
      key: section.key,
      items: section.items.filter((item) => item.sources.every(exists)),
    })),
    sensitive: content.sensitive.filter(exists),
  };
}

// A mesma regra do job: há algo além de "o que não dá para concluir"?
function hasFindings(content: SynthesisContent): boolean {
  return content.sections.some((section) => section.key !== 'NAO_DA_PARA_CONCLUIR' && section.items.length > 0);
}

// Os números guardados (resumo do período): só o Sono e humor tem valores de cada dia.
type DayValue = { date: string };
type SleepPart = { series?: DayValue[] } | null | undefined;
type StoredMetrics = { sleepMood?: { current?: SleepPart; previous?: SleepPart } | null };

function seriesOf(metrics: unknown): DayValue[] {
  const sleep = (metrics as StoredMetrics | null)?.sleepMood;
  return [...(sleep?.current?.series ?? []), ...(sleep?.previous?.series ?? [])];
}

// Tira da série os dias que o paciente apagou. As médias e contagens ficam como foram calculadas.
function withoutDeletedDays(metrics: unknown, existingDays: Set<string>): unknown {
  const sleep = (metrics as StoredMetrics | null)?.sleepMood;
  if (!sleep) return metrics ?? null;
  const keep = (part: SleepPart) =>
    part && { ...part, series: (part.series ?? []).filter((day) => existingDays.has(day.date)) };
  return { ...(metrics as object), sleepMood: { ...sleep, current: keep(sleep.current), previous: keep(sleep.previous) } };
}

export type PublicSynthesis = {
  id: string;
  periodFrom: string;
  periodTo: string;
  status: Exclude<AiSynthesisStatus, 'GERANDO'>;
  generatedAt: string | null;
  base: SynthesisBase | null;
  metrics: unknown;
  content: SynthesisContent | null;
};

// Versão curta para o paciente (DEC-169): só sínteses PRONTA com achados nas seções descritivas.
export type PatientPublicSynthesis = {
  id: string;
  linkId: string;
  periodFrom: string;
  periodTo: string;
  generatedAt: string | null;
  base: SynthesisBase | null;
  content: PatientSynthesisContent;
};

const PATIENT_SECTION_SET = new Set<string>(PATIENT_SECTIONS);

function toPatientContent(content: SynthesisContent): PatientSynthesisContent {
  return {
    sections: content.sections
      .filter((section) => PATIENT_SECTION_SET.has(section.key))
      .map((section) => ({ key: section.key as PatientSection, items: section.items })),
  };
}

function linkNotFound() {
  return new AppError(404, 'LINK_NOT_FOUND', 'Vínculo não encontrado.');
}

// O mesmo 403 das outras rotas da profissional: não diz o que falta.
function forbidden() {
  return new AppError(403, 'FORBIDDEN', 'Você não tem acesso aos registros deste paciente.');
}

export function createAiSynthesisService(enabled: boolean) {
  return {
    // ——— Contexto de paciente (sempre o id da sessão) ———

    // Ligar exige a funcionalidade no ar, uma psicóloga no vínculo e o aceite do aviso que cita a
    // síntese. Desligar vale sempre, zera a visibilidade do paciente e apaga as sínteses na hora.
    async setConsent(
      patientId: string,
      privacyVersion: string | null,
      linkId: string,
      consent: boolean,
      patientVisible?: boolean,
    ) {
      const link = await prisma.therapistLink.findFirst({
        where: { id: linkId, patientId, revokedAt: null },
        select: { id: true, kind: true, aiSynthesisConsentAt: true, aiSynthesisPatientVisible: true },
      });
      if (!link) throw linkNotFound();
      if (!consent) {
        await prisma.$transaction(async (tx) => {
          await tx.therapistLink.update({
            where: { id: link.id },
            data: { aiSynthesisConsentAt: null, aiSynthesisPatientVisible: false },
          });
          await deleteLinkSyntheses(tx, link.id);
        });
        return { aiSynthesis: 'OFF' as const, aiSynthesisPatientVisible: false };
      }
      if (!enabled) {
        throw new AppError(409, 'AI_SYNTHESIS_UNAVAILABLE', 'A síntese com IA ainda não está disponível.');
      }
      if (link.kind !== 'PSICOLOGIA') {
        throw new AppError(409, 'AI_SYNTHESIS_PSYCHOLOGY_ONLY', 'A síntese com IA é só para a psicóloga.');
      }
      if (!coversArea(privacyVersion, 'aiSynthesis')) {
        throw new AppError(
          403,
          'PRIVACY_CONSENT_REQUIRED',
          'Para usar a Síntese com IA, leia e aceite a versão atual do aviso de privacidade.',
        );
      }
      const nextVisible = patientVisible ?? link.aiSynthesisPatientVisible;
      // Consentir de novo não muda a data do primeiro consentimento.
      await prisma.therapistLink.update({
        where: { id: link.id },
        data: {
          ...(link.aiSynthesisConsentAt ? {} : { aiSynthesisConsentAt: new Date() }),
          aiSynthesisPatientVisible: nextVisible,
        },
      });
      return { aiSynthesis: 'ON' as const, aiSynthesisPatientVisible: nextVisible };
    },

    // Versão curta para o próprio paciente (Fase 2 da #108, DEC-169). Usa sempre o id da sessão.
    // Só devolve sínteses PRONTA de vínculos ativos com consentimento + aiSynthesisPatientVisible,
    // filtradas para MAIS_APARECE, MUDOU e AJUDA (sem hipóteses, perguntas, limites nem sensíveis).
    async listForPatient(
      patientId: string,
      privacyVersion: string | null,
    ): Promise<{ syntheses: PatientPublicSynthesis[] }> {
      if (!enabled || !coversArea(privacyVersion, 'aiSynthesis')) {
        return { syntheses: [] };
      }
      const links = await prisma.therapistLink.findMany({
        where: {
          patientId,
          revokedAt: null,
          kind: 'PSICOLOGIA',
          aiSynthesisConsentAt: { not: null },
          aiSynthesisPatientVisible: true,
        },
        select: {
          id: true,
          sharedAreas: true,
          therapist: { select: { privacyVersion: true } },
        },
      });
      if (links.length === 0) return { syntheses: [] };

      const linkById = new Map(links.map((l) => [l.id, l]));
      const rows = await prisma.aiSynthesis.findMany({
        where: { linkId: { in: links.map((l) => l.id) }, status: 'PRONTA' },
        orderBy: { periodTo: 'desc' },
        take: KEEP_PER_LINK * links.length,
      });

      const visible = rows.filter((s) => {
        const link = linkById.get(s.linkId);
        if (!link) return false;
        const allowed = synthesisAreasFor(link.sharedAreas, privacyVersion, link.therapist.privacyVersion);
        return ((s.base as SynthesisBase | null)?.areas ?? []).every((area) => allowed.includes(area));
      });
      if (visible.length === 0) return { syntheses: [] };

      const contents = visible.map((s) => (s.content as SynthesisContent | null) ?? null);
      const existing = await existingSourceKeys(patientId, contents.flatMap(sourcesOf));

      const syntheses: PatientPublicSynthesis[] = [];
      for (let i = 0; i < visible.length; i++) {
        const row = visible[i]!;
        const rawContent = contents[i];
        if (!rawContent) continue;
        const cleaned = withoutDeletedSources(rawContent, existing);
        const patientContent = toPatientContent(cleaned);
        if (!patientContent.sections.some((section) => section.items.length > 0)) continue;
        syntheses.push({
          id: row.id,
          linkId: row.linkId,
          periodFrom: dateToDateOnly(row.periodFrom),
          periodTo: dateToDateOnly(row.periodTo),
          generatedAt: row.generatedAt?.toISOString() ?? null,
          base: (row.base as SynthesisBase | null) ?? null,
          content: patientContent,
        });
      }
      return { syntheses };
    },

    // ——— Contexto de terapeuta (vínculo ativo já conferido no prefixo) ———

    // A psicóloga só lê. Sem a funcionalidade, sem consentimento ou sem o aceite do paciente, o
    // mesmo 403 de sempre; o aceite dela é conferido antes, pelo requirePrivacy.
    async listForTherapist(access: PatientLinkAccess, therapistVersion: string | null): Promise<{ syntheses: PublicSynthesis[] }> {
      if (!enabled || access.kind !== 'PSICOLOGIA' || !coversArea(access.patientPrivacyVersion, 'aiSynthesis')) {
        throw forbidden();
      }
      const link = await prisma.therapistLink.findUniqueOrThrow({
        where: { id: access.id },
        select: { aiSynthesisConsentAt: true, patientId: true },
      });
      if (!link.aiSynthesisConsentAt) throw forbidden();
      const rows = await prisma.aiSynthesis.findMany({
        where: { linkId: access.id, status: { not: 'GERANDO' } },
        orderBy: { periodTo: 'desc' },
        take: KEEP_PER_LINK,
      });
      // Mais uma proteção, além do apagamento: só aparece a síntese cujas áreas continuam liberadas e
      // cobertas pelo aceite das duas pessoas.
      const allowed = synthesisAreasFor(access.sharedAreas, access.patientPrivacyVersion, therapistVersion);
      const visible = rows.filter((s) => ((s.base as SynthesisBase | null)?.areas ?? []).every((area) => allowed.includes(area)));
      // O registro que o paciente apagou some também da síntese: sai todo item que o cita e o dia dele
      // na série de Sono e humor dos números.
      const contents = visible.map((s) => (s.content as SynthesisContent | null) ?? null);
      const [existing, existingDays] = await Promise.all([
        existingSourceKeys(link.patientId, contents.flatMap(sourcesOf)),
        existingCheckInDates(link.patientId, visible.flatMap((s) => seriesOf(s.metrics).map((day) => day.date))),
      ]);
      return {
        syntheses: visible.map((s, i) => {
          const content = contents[i] ? withoutDeletedSources(contents[i], existing) : null;
          // Sem nenhum achado depois disso, ela volta como base insuficiente, como o job a guardaria.
          const emptied = s.status === 'PRONTA' && (!content || !hasFindings(content));
          return {
            id: s.id,
            periodFrom: dateToDateOnly(s.periodFrom),
            periodTo: dateToDateOnly(s.periodTo),
            status: emptied ? 'BASE_INSUFICIENTE' : (s.status as PublicSynthesis['status']),
            generatedAt: s.generatedAt?.toISOString() ?? null,
            base: (s.base as SynthesisBase | null) ?? null,
            metrics: withoutDeletedDays(s.metrics, existingDays),
            content: emptied ? null : content,
          };
        }),
      };
    },
  };
}

export type AiSynthesisService = ReturnType<typeof createAiSynthesisService>;
