import { useId, useState } from 'react';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { fieldClasses } from '../../components/ui/field-styles';
import { formatDayMonth } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import { formatDateTime } from '../links/link-format';
import type { SourceRef, Synthesis, SynthesisArea, SynthesisSectionKey } from './ai-synthesis-api';
import { usePatientSyntheses } from './use-ai-synthesis';

// "Síntese do período" na página do paciente, para a psicóloga (DEC-152, DEC-158). O texto vem da IA
// e é mostrado como texto simples: o React escapa tudo, e nada vira link, negrito ou lista. Os links
// são só as fontes, montados a partir dos códigos que o servidor conferiu.

const SECTION_TITLE: Record<SynthesisSectionKey, string> = {
  MAIS_APARECE: 'O que mais aparece',
  MUDOU: 'O que mudou',
  AJUDA: 'O que parece ajudar',
  HIPOTESES: 'Hipóteses para avaliar',
  PERGUNTAS: 'Perguntas para a sessão',
  NAO_DA_PARA_CONCLUIR: 'O que não dá para concluir',
};
const SECTION_ORDER = Object.keys(SECTION_TITLE) as SynthesisSectionKey[];

// Uma fonte ("Pensamento · 05/11") e as áreas da base ("Pensamentos, Tensão").
const SOURCE_LABEL: Record<SynthesisArea, string> = {
  THOUGHT_RECORDS: 'Pensamento',
  TENSION_EPISODES: 'Tensão',
  ACTIONS: 'Ação',
  ACTIVITIES: 'Atividade',
  PLANS: 'Plano',
  TASKS: 'Tarefa',
  SLEEP_MOOD: 'Sono e humor',
};
const AREA_LABEL: Record<SynthesisArea, string> = {
  THOUGHT_RECORDS: 'Pensamentos',
  TENSION_EPISODES: 'Tensão',
  ACTIONS: 'Ação',
  ACTIVITIES: 'Atividades',
  PLANS: 'Meus Planos',
  TASKS: 'Tarefas',
  SLEEP_MOOD: 'Sono e humor',
};

const cardClass = 'flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6';
// Alinhado ao texto do cartão (o Button tem recuo próprio), com alvo de toque de 44 px.
const toggleClass = 'inline-flex min-h-11 items-center font-medium text-primary-text underline underline-offset-4';
const sourceClass =
  'inline-flex min-h-11 items-center rounded-full border border-border px-3 text-sm font-medium text-primary-text underline underline-offset-4';

export type OpenSource = (source: SourceRef) => void;

function period(synthesis: Synthesis): string {
  return `${formatDayMonth(synthesis.periodFrom)} a ${formatDayMonth(synthesis.periodTo)}`;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

// No computador abre aberto; no celular, fechado, para não empurrar os registros para baixo.
function startsOpen(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(min-width: 640px)').matches;
}

export function AiSynthesisCard({ patientId, onOpenSource }: { patientId: string; onOpenSource: OpenSource }) {
  const query = usePatientSyntheses(patientId, true);
  const titleId = useId();
  const selectId = useId();
  const bodyId = useId();
  const [open, setOpen] = useState(startsOpen);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // O paciente desligou depois da lista carregar: o cartão some, sem erro (DEC-157).
  if (query.isError && getApiError(query.error).status === 403) return null;

  const syntheses = query.data ?? [];
  const current = syntheses.find((s) => s.id === selectedId) ?? syntheses[0];

  return (
    <section aria-labelledby={titleId} className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="text-lg font-semibold">
          Síntese do período{' '}
          <span className="rounded-full bg-bg px-2 py-0.5 align-middle text-xs font-medium text-muted">IA</span>
        </h2>
        {open && syntheses.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor={selectId} className="text-sm text-muted">
              Período
            </label>
            <select
              id={selectId}
              className={`${fieldClasses} min-h-11 w-auto`}
              value={current?.id}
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

      {query.isPending && (
        <p role="status" className="text-muted">
          Carregando a síntese…
        </p>
      )}
      {query.isError && (
        <div className="flex flex-col gap-2">
          <Alert tone="attention">Não foi possível carregar a síntese.</Alert>
          <div>
            <Button variant="secondary" onClick={() => query.refetch()}>
              Tentar de novo
            </Button>
          </div>
        </div>
      )}
      {query.isSuccess && !current && (
        <p className="text-muted">
          A primeira síntese aparece depois da madrugada de segunda-feira, se houver consulta marcada.
        </p>
      )}

      {current && (
        <>
          <p className="text-sm text-muted">
            {period(current)}
            {current.generatedAt && <> · gerada em {formatDateTime(current.generatedAt)}</>}
          </p>
          <div>
            <button
              type="button"
              className={toggleClass}
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? 'Esconder a síntese' : 'Ver a síntese'}
            </button>
          </div>
          {open && (
            <div id={bodyId} className="flex flex-col gap-3">
              <SynthesisBody synthesis={current} onOpenSource={onOpenSource} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

function SynthesisBody({ synthesis, onOpenSource }: { synthesis: Synthesis; onOpenSource: OpenSource }) {
  if (synthesis.status === 'BASE_INSUFICIENTE' || !synthesis.content) {
    return synthesis.status === 'FALHOU' ? (
      <p className="text-muted">Não foi possível gerar a síntese deste período.</p>
    ) : (
      <p className="text-muted">Ainda não há base suficiente neste período para uma síntese.</p>
    );
  }
  const { base, content } = synthesis;
  return (
    <>
      {base && (
        <p className="text-sm">
          Base: {plural(base.records, 'registro', 'registros')} em {plural(base.weeks, 'semana', 'semanas')}
          {base.areas.length > 0 && <> · {base.areas.map((area) => AREA_LABEL[area]).join(', ')}</>}
        </p>
      )}
      {/* Aviso fixo (DEC-152): vale para toda síntese, com ou sem registro delicado. */}
      <Alert tone="info">
        Gerada por IA a partir dos registros liberados. Não substitui a sua avaliação e não identifica situações de
        crise.
      </Alert>
      {SECTION_ORDER.map((key) => {
        const items = content.sections.find((section) => section.key === key)?.items ?? [];
        return (
          <section key={key} className="flex flex-col gap-1">
            <h3 className="font-semibold">{SECTION_TITLE[key]}</h3>
            {items.length === 0 ? (
              <p className="text-sm text-muted">Ainda há poucos registros para dizer algo sobre isso.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {items.map((item, index) => (
                  <li key={index} className="flex flex-col gap-1">
                    <p className="break-words">{item.text}</p>
                    {item.sources.length > 0 && <Sources sources={item.sources} onOpenSource={onOpenSource} />}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {/* Registros delicados (DEC-152): só uma frase fixa e neutra com os links, sem interpretar. */}
      {content.sensitive.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-border pt-3">
          <p>Alguns registros deste período pedem a sua leitura direta:</p>
          <Sources sources={content.sensitive} onOpenSource={onOpenSource} />
        </div>
      )}
    </>
  );
}

function Sources({ sources, onOpenSource }: { sources: SourceRef[]; onOpenSource: OpenSource }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Registros de origem">
      {sources.map((source) => (
        <li key={`${source.area}:${source.id}`}>
          <button type="button" className={sourceClass} onClick={() => onOpenSource(source)}>
            {SOURCE_LABEL[source.area]} · {formatDayMonth(source.date)}
          </button>
        </li>
      ))}
    </ul>
  );
}
