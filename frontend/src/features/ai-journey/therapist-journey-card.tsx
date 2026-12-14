import { useId, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fieldClasses } from '../../components/ui/field-styles';
import { formatDayMonth } from '../activities/week';
import { formatDateTime } from '../links/link-format';
import type {
  JourneySectionKey,
  JourneySourceArea,
  JourneySourceRef,
  MonthlyMetricPoint,
  PublicJourneyAnalysis,
} from './ai-journey-api';
import { useTherapistPatientJourney } from './use-ai-journey';

// Cartão "Minha jornada do paciente" na visão da psicóloga (DEC-174).
// Somente leitura, recolhido por padrão, visível apenas quando o paciente escolheu compartilhar.

const SECTION_TITLE: Record<JourneySectionKey, string> = {
  MUDOU: 'O que mudou ao longo do tempo',
  SOBRE_MIM: 'Em relação ao “Sobre mim”',
  AJUDA: 'O que parece ajudar',
  TEMAS: 'Temas que costumam voltar',
  LIMITES: 'Limites desta leitura',
};
const SECTION_ORDER: readonly JourneySectionKey[] = ['MUDOU', 'SOBRE_MIM', 'AJUDA', 'TEMAS', 'LIMITES'];

const SOURCE_LABEL: Record<JourneySourceArea, string> = {
  THOUGHT_RECORDS: 'Pensamento',
  TENSION_EPISODES: 'Tensão',
  ACTIONS: 'Ação',
  ACTIVITIES: 'Atividade',
  PLANS: 'Plano',
  TASKS: 'Tarefa',
  SLEEP_MOOD: 'Sono e humor',
  ABOUT_ME: 'Sobre mim',
};

const cardClass = 'flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6';
const toggleClass = 'inline-flex min-h-11 items-center font-medium text-primary-text underline underline-offset-4';
const sourceClass =
  'inline-flex min-h-11 items-center rounded-full border border-border px-3 text-sm font-medium text-primary-text underline underline-offset-4';

function formatMonthLabel(ym: string): string {
  const [year, month] = ym.split('-');
  if (!year || !month) return ym;
  return `${month}/${year.slice(2)}`;
}

function formatDateBr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

function formatNum(value: number): string {
  return value.toFixed(1).replace('.', ',');
}

function rangeSummary(points: MonthlyMetricPoint[], key: 'avgMood' | 'avgSleepQuality'): string | null {
  const valid = points.map((p) => p[key]).filter((v): v is number => v !== null);
  if (valid.length === 0) return null;
  if (valid.length === 1) return formatNum(valid[0]!);
  return `${formatNum(valid[0]!)} → ${formatNum(valid[valid.length - 1]!)}`;
}

export function TherapistJourneyCard({
  patientId,
  firstName,
  onOpenSource,
}: {
  patientId: string;
  firstName: string;
  onOpenSource: (source: JourneySourceRef) => void;
}) {
  const query = useTherapistPatientJourney(patientId, true);
  const titleId = useId();
  const selectId = useId();
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const analyses = query.data?.analyses ?? [];
  if (analyses.length === 0) return null;

  const current: PublicJourneyAnalysis = analyses.find((a) => a.id === selectedId) ?? analyses[0]!;
  if (!current.content) return null;

  const metrics = current.monthlyMetrics ?? [];
  const moodSummary = rangeSummary(metrics, 'avgMood');
  const sleepSummary = rangeSummary(metrics, 'avgSleepQuality');
  const hasChartData = metrics.some((m) => m.avgMood !== null || m.avgSleepQuality !== null);

  return (
    <section aria-labelledby={titleId} className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id={titleId} className="text-lg font-semibold">
            Minha jornada do paciente{' '}
            <span className="rounded-full bg-bg px-2 py-0.5 align-middle text-xs font-medium text-muted">IA</span>
          </h2>
          <p className="text-sm text-muted">
            Compartilhada por {firstName}
            {current.base ? ` · Histórico de ${current.base.months} ${current.base.months === 1 ? 'mês' : 'meses'}` : ''}
            {current.generatedAt ? ` · ${formatDateBr(current.generatedAt)}` : ''}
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
          <p className="rounded-md bg-bg px-3 py-2 text-sm text-muted">
            Leitura longitudinal gerada por IA a pedido do paciente e compartilhada com você. Mostra apenas trechos das
            áreas liberadas neste vínculo. Não traz diagnóstico, não fala de remédios e não identifica situações de
            crise.
          </p>

          {analyses.length > 1 && (
            <div className="flex items-center gap-2">
              <label htmlFor={selectId} className="text-sm text-muted">
                Leitura
              </label>
              <select
                id={selectId}
                className={`${fieldClasses} min-h-11 w-auto`}
                value={current.id}
                onChange={(event) => setSelectedId(event.target.value)}
              >
                {analyses.map((analysis) => (
                  <option key={analysis.id} value={analysis.id}>
                    {analysis.generatedAt ? formatDateTime(analysis.generatedAt) : analysis.periodTo}
                  </option>
                ))}
              </select>
            </div>
          )}

          {metrics.length > 0 && (
            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">
                Números ao longo dos meses (calculados pelo Faísca)
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-md border border-border bg-bg p-3">
                  <p className="text-xs text-muted">Meses ativos</p>
                  <p className="text-lg font-semibold">{current.base?.months ?? metrics.length}</p>
                </div>
                <div className="rounded-md border border-border bg-bg p-3">
                  <p className="text-xs text-muted">Registros</p>
                  <p className="text-lg font-semibold">{current.base?.records ?? 0}</p>
                </div>
                {moodSummary && (
                  <div className="rounded-md border border-border bg-bg p-3">
                    <p className="text-xs text-muted">Humor médio</p>
                    <p className="text-lg font-semibold">{moodSummary}</p>
                  </div>
                )}
                {sleepSummary && (
                  <div className="rounded-md border border-border bg-bg p-3">
                    <p className="text-xs text-muted">Sono médio</p>
                    <p className="text-lg font-semibold">{sleepSummary}</p>
                  </div>
                )}
              </div>

              {hasChartData && metrics.length >= 2 && (
                <div className="h-52 w-full" aria-label="Gráfico mensal de humor e qualidade do sono">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={metrics.map((m) => ({
                        ...m,
                        label: formatMonthLabel(m.month),
                      }))}
                      margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 10]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="avgMood"
                        name="Humor médio"
                        stroke="var(--color-primary)"
                        strokeWidth={2}
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey="avgSleepQuality"
                        name="Sono médio"
                        stroke="var(--color-muted)"
                        strokeWidth={2}
                        connectNulls
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-4">
            {SECTION_ORDER.map((key) => {
              const section = current.content?.sections.find((s) => s.key === key);
              const items = section?.items ?? [];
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
                              <button
                                key={`${source.area}-${source.id}`}
                                type="button"
                                className={sourceClass}
                                onClick={() => onOpenSource(source)}
                              >
                                {source.area === 'ABOUT_ME'
                                  ? SOURCE_LABEL.ABOUT_ME
                                  : `${SOURCE_LABEL[source.area]} · ${source.date ? formatDayMonth(source.date) : ''}`}
                              </button>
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

          {current.content.sensitive.length > 0 && (
            <div className="flex flex-col gap-2 rounded-md border border-border bg-bg p-3">
              <p className="text-sm">
                Alguns registros deste histórico mencionam temas delicados. A leitura com IA não interpreta esses
                relatos:
              </p>
              <div className="flex flex-wrap gap-2">
                {current.content.sensitive.map((source) => (
                  <button
                    key={`sens-${source.area}-${source.id}`}
                    type="button"
                    className={sourceClass}
                    onClick={() => onOpenSource(source)}
                  >
                    {source.area === 'ABOUT_ME'
                      ? SOURCE_LABEL.ABOUT_ME
                      : `${SOURCE_LABEL[source.area]} · ${source.date ? formatDayMonth(source.date) : ''}`}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
