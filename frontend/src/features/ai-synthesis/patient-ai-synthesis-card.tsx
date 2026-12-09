import { useId, useState } from 'react';
import { Link } from 'react-router';
import { fieldClasses } from '../../components/ui/field-styles';
import { formatDayMonth, startOfWeek } from '../activities/week';
import { AI_SYNTHESIS_SHOWN } from '../auth/privacy-version';
import { useSession } from '../auth/use-session';
import { formatDateTime } from '../links/link-format';
import type {
  PatientSynthesis,
  PatientSynthesisSectionKey,
  SourceRef,
  SynthesisArea,
} from './ai-synthesis-api';
import { useOwnSyntheses } from './use-ai-synthesis';

// Versão curta e acolhedora da Síntese do período para o próprio paciente (Fase 2 da #108, DEC-169).
// Começa recolhida para a pessoa abrir só quando quiser; se não houver síntese pronta com achados
// nas seções descritivas, o cartão não aparece (sem cobrança). O texto da IA é sempre texto simples.

const SECTION_TITLE: Record<PatientSynthesisSectionKey, string> = {
  MAIS_APARECE: 'O que mais aparece',
  MUDOU: 'O que mudou no período',
  AJUDA: 'O que parece ajudar',
};
const SECTION_ORDER: readonly PatientSynthesisSectionKey[] = ['MAIS_APARECE', 'MUDOU', 'AJUDA'];

const SOURCE_LABEL: Record<SynthesisArea, string> = {
  THOUGHT_RECORDS: 'Pensamento',
  TENSION_EPISODES: 'Tensão',
  ACTIONS: 'Ação',
  ACTIVITIES: 'Atividade',
  PLANS: 'Plano',
  TASKS: 'Tarefa',
  SLEEP_MOOD: 'Sono e humor',
};

const cardClass = 'flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6';
const toggleClass = 'inline-flex min-h-11 items-center font-medium text-primary-text underline underline-offset-4';
const sourceClass =
  'inline-flex min-h-11 items-center rounded-full border border-border px-3 text-sm font-medium text-primary-text underline underline-offset-4';

function period(synthesis: PatientSynthesis): string {
  return `${formatDayMonth(synthesis.periodFrom)} a ${formatDayMonth(synthesis.periodTo)}`;
}

function sourceHref(source: SourceRef): string {
  const week = `?semana=${encodeURIComponent(startOfWeek(source.date))}`;
  switch (source.area) {
    case 'ACTIVITIES':
      return `/registros${week}`;
    case 'THOUGHT_RECORDS':
      return `/pensamentos${week}`;
    case 'TENSION_EPISODES':
      return `/tensao${week}`;
    case 'ACTIONS':
      return `/acao${week}`;
    case 'SLEEP_MOOD':
      return `/sono-humor${week}`;
    case 'PLANS':
      return '/planos';
    case 'TASKS':
      return '/tarefas';
  }
}

export function PatientAiSynthesisCard() {
  const { data: user } = useSession();
  const enabled = AI_SYNTHESIS_SHOWN && Boolean(user?.privacyAreas.aiSynthesis);
  const query = useOwnSyntheses(enabled);
  const titleId = useId();
  const selectId = useId();
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!enabled || !query.data || query.data.length === 0) return null;

  const syntheses = query.data;
  const current = syntheses.find((s) => s.id === selectedId) ?? syntheses[0]!;
  const sectionsByKey = new Map(current.content.sections.map((section) => [section.key, section.items]));

  return (
    <section aria-labelledby={titleId} className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id={titleId} className="text-lg font-semibold">
            Síntese do período{' '}
            <span className="rounded-full bg-bg px-2 py-0.5 align-middle text-xs font-medium text-muted">IA</span>
          </h2>
          <p className="text-sm text-muted">
            {period(current)} · Versão curta dos seus registros
          </p>
        </div>
        <button
          type="button"
          className={toggleClass}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? 'Fechar' : 'Abrir'}
        </button>
      </div>

      {open && (
        <div id={bodyId} className="flex flex-col gap-4 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">
              Período: {period(current)}
              {current.generatedAt ? ` · Gerada em ${formatDateTime(current.generatedAt)}` : ''}
            </p>
            {syntheses.length > 1 && (
              <div className="flex items-center gap-2">
                <label htmlFor={selectId} className="text-sm text-muted">
                  Período
                </label>
                <select
                  id={selectId}
                  className={`${fieldClasses} min-h-11 w-auto`}
                  value={current.id}
                  onChange={(event) => setSelectedId(event.target.value)}
                >
                  {syntheses.map((synthesis) => (
                    <option key={synthesis.id} value={synthesis.id}>
                      {period(synthesis)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <p className="rounded-md bg-bg px-3 py-2 text-sm text-muted">
            Gerada por IA a partir dos registros liberados. Não substitui a sua psicóloga e não identifica situações de
            crise.
          </p>

          <div className="flex flex-col gap-4">
            {SECTION_ORDER.map((key) => {
              const items = sectionsByKey.get(key) ?? [];
              if (items.length === 0) return null;
              return (
                <div key={key} className="flex flex-col gap-2">
                  <h3 className="font-semibold">{SECTION_TITLE[key]}</h3>
                  <ul className="flex flex-col gap-3">
                    {items.map((item, index) => (
                      <li key={`${key}-${index}`} className="flex flex-col gap-2">
                        <p>{item.text}</p>
                        {item.sources.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {item.sources.map((source) => (
                              <Link
                                key={`${source.area}-${source.id}`}
                                to={sourceHref(source)}
                                className={sourceClass}
                              >
                                {SOURCE_LABEL[source.area]} · {formatDayMonth(source.date)}
                              </Link>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
