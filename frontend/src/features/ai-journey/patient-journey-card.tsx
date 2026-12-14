import { useId, useState } from 'react';
import { Link } from 'react-router';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { choiceCardClasses, fieldClasses } from '../../components/ui/field-styles';
import { formatDayMonth, startOfWeek } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import { PrivacyConsentGate } from '../auth/privacy-consent';
import { AI_JOURNEY_SHOWN } from '../auth/privacy-version';
import { useSession } from '../auth/use-session';
import { formatDateTime } from '../links/link-format';
import { firstName } from '../links/professional-labels';
import type {
  JourneySectionKey,
  JourneySourceArea,
  JourneySourceRef,
  MonthlyMetricPoint,
  PublicJourneyAnalysis,
} from './ai-journey-api';
import { useAiJourney, useGenerateAiJourney, useSetAiJourneyShare } from './use-ai-journey';

// Cartão "Minha jornada" em Meus registros (DEC-173): recolhido por padrão, sob demanda (1x a cada
// 30 dias), independente de vínculo com psicóloga. Números vêm do servidor (fora do texto da IA).

const SECTION_TITLE: Record<JourneySectionKey, string> = {
  MUDOU: 'O que mudou ao longo do tempo',
  SOBRE_MIM: 'Em relação ao que você escreveu no “Sobre mim”',
  AJUDA: 'O que costuma te ajudar',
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

function sourceHref(source: JourneySourceRef): string {
  if (source.area === 'ABOUT_ME') return '/conta';
  const week = source.date ? `?semana=${encodeURIComponent(startOfWeek(source.date))}` : '';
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

export function PatientJourneyCard() {
  const { data: user } = useSession();
  const enabled = AI_JOURNEY_SHOWN && Boolean(user?.profiles.patient);
  const query = useAiJourney(enabled);
  const generate = useGenerateAiJourney();
  const updateShare = useSetAiJourneyShare();
  const titleId = useId();
  const selectId = useId();
  const bodyId = useId();
  const shareHintId = useId();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shareConsentOpen, setShareConsentOpen] = useState(false);

  if (!enabled || !query.data || !query.data.enabled || !query.data.consented) return null;

  const { analyses, generating, nextAvailableAt, shareableLink } = query.data;

  function toggleShare(nextShared: boolean) {
    if (!shareableLink || updateShare.isPending) return;
    updateShare.mutate(
      { linkId: shareableLink.linkId, shared: nextShared },
      {
        onError: (error) => {
          if (getApiError(error).code === 'PRIVACY_CONSENT_REQUIRED') setShareConsentOpen(true);
        },
      },
    );
  }
  const readyAnalyses = analyses.filter((a) => a.status === 'PRONTA' && a.content !== null);
  const latest = analyses[0] ?? null;
  const current: PublicJourneyAnalysis | null =
    readyAnalyses.find((a) => a.id === selectedId) ?? readyAnalyses[0] ?? latest;

  const isBusy = generating || generate.isPending;
  const canGenerate = !isBusy && !nextAvailableAt;

  const subtitle =
    current?.status === 'PRONTA' && current.base
      ? `Histórico de ${current.base.months} ${current.base.months === 1 ? 'mês' : 'meses'}${
          current.generatedAt ? ` · Gerada em ${formatDateBr(current.generatedAt)}` : ''
        }`
      : 'Observe padrões e mudanças ao longo dos meses';

  const metrics = current?.monthlyMetrics ?? [];
  const moodSummary = rangeSummary(metrics, 'avgMood');
  const sleepSummary = rangeSummary(metrics, 'avgSleepQuality');
  const hasChartData = metrics.some((m) => m.avgMood !== null || m.avgSleepQuality !== null);

  return (
    <section aria-labelledby={titleId} className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id={titleId} className="text-lg font-semibold">
            Minha jornada{' '}
            <span className="rounded-full bg-bg px-2 py-0.5 align-middle text-xs font-medium text-muted">IA</span>
          </h2>
          <p className="text-sm text-muted">{subtitle}</p>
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
            Leitura gerada por IA a partir dos seus registros e do “Sobre mim”. É um apoio para você observar seu
            caminho — não é diagnóstico, não substitui acompanhamento profissional e não identifica situações de crise.
          </p>

          {isBusy && (
            <p role="status" className="text-sm text-muted" aria-busy="true">
              Preparando sua leitura… isso pode levar alguns instantes.
            </p>
          )}

          {generate.isError && <Alert tone="attention">{getApiError(generate.error).message}</Alert>}

          {!isBusy && current?.status === 'BASE_INSUFICIENTE' && (
            <p className="text-sm text-muted">
              Ainda há poucos registros ao longo do tempo para montar uma leitura da sua jornada. Quando você tiver
              registros em pelo menos dois meses diferentes (cobrindo 60 dias), pode tentar de novo.
            </p>
          )}

          {!isBusy && current?.status === 'FALHOU' && (
            <Alert tone="attention">Não foi possível concluir a última leitura. Você pode tentar gerar novamente.</Alert>
          )}

          {current?.status === 'PRONTA' && current.content && (
            <>
              {metrics.length > 0 && (
                <div className="flex flex-col gap-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">
                    Seus números ao longo dos meses (calculados pelo Faísca)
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
                                  <Link
                                    key={`${source.area}-${source.id}`}
                                    to={sourceHref(source)}
                                    className={sourceClass}
                                  >
                                    {source.area === 'ABOUT_ME'
                                      ? SOURCE_LABEL.ABOUT_ME
                                      : `${SOURCE_LABEL[source.area]} · ${source.date ? formatDayMonth(source.date) : ''}`}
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

              {current.content.sensitive.length > 0 && (
                <div className="flex flex-col gap-2 rounded-md border border-border bg-bg p-3">
                  <p className="text-sm">
                    Alguns registros deste histórico mencionam temas delicados. A leitura com IA não interpreta esses
                    relatos; se quiser revisitá-los ou levar para um acompanhamento, eles estão aqui:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {current.content.sensitive.map((source) => (
                      <Link key={`sens-${source.area}-${source.id}`} to={sourceHref(source)} className={sourceClass}>
                        {source.area === 'ABOUT_ME'
                          ? SOURCE_LABEL.ABOUT_ME
                          : `${SOURCE_LABEL[source.area]} · ${source.date ? formatDayMonth(source.date) : ''}`}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {shareableLink && (
            <div className="flex flex-col gap-2 border-t border-border pt-3">
              <label
                className={`flex min-h-11 items-start gap-3 p-3 has-focus-visible:outline-2 has-focus-visible:outline-primary ${choiceCardClasses}`}
              >
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={shareableLink.shared}
                  aria-disabled={updateShare.isPending}
                  aria-describedby={shareHintId}
                  onChange={(event) => toggleShare(event.target.checked)}
                />
                <span className="font-medium">
                  Compartilhar com {firstName(shareableLink.therapistName)} (psicóloga)
                </span>
              </label>
              <p id={shareHintId} role="status" className="text-sm text-muted">
                {shareableLink.shared
                  ? `${firstName(shareableLink.therapistName)} vê apenas os trechos das áreas que você já liberou para ela.`
                  : `Somente você vê esta leitura. ${firstName(shareableLink.therapistName)} não tem acesso.`}
              </p>
              {updateShare.isError && getApiError(updateShare.error).code !== 'PRIVACY_CONSENT_REQUIRED' && (
                <Alert tone="attention">{getApiError(updateShare.error).message}</Alert>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            {readyAnalyses.length > 1 ? (
              <div className="flex items-center gap-2">
                <label htmlFor={selectId} className="text-sm text-muted">
                  Leitura
                </label>
                <select
                  id={selectId}
                  className={`${fieldClasses} min-h-11 w-auto`}
                  value={current?.id ?? ''}
                  onChange={(event) => setSelectedId(event.target.value)}
                >
                  {readyAnalyses.map((analysis) => (
                    <option key={analysis.id} value={analysis.id}>
                      {analysis.generatedAt ? formatDateTime(analysis.generatedAt) : analysis.periodTo}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span />
            )}

            <div className="flex flex-wrap items-center gap-3">
              {nextAvailableAt ? (
                <p className="text-sm text-muted">Próxima leitura disponível em {formatDateBr(nextAvailableAt)}</p>
              ) : (
                <Button
                  variant={readyAnalyses.length > 0 ? 'secondary' : 'primary'}
                  disabled={!canGenerate}
                  onClick={() => generate.mutate()}
                >
                  {readyAnalyses.length > 0 ? 'Gerar nova leitura' : 'Gerar minha jornada'}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
      {shareConsentOpen && (
        <Dialog title="Compartilhar Minha jornada com IA" onClose={() => setShareConsentOpen(false)}>
          <PrivacyConsentGate
            area="aiJourneyShare"
            onCancel={() => setShareConsentOpen(false)}
            onAccepted={() => setShareConsentOpen(false)}
          />
        </Dialog>
      )}
    </section>
  );
}
