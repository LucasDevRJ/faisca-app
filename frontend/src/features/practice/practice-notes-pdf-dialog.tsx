import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { skipToken, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { FieldError } from '../../components/ui/field-error';
import { choiceCardClasses, fieldClasses } from '../../components/ui/field-styles';
import { PasswordField } from '../../components/ui/text-field';
import { savePdf } from '../../lib/pdf-download';
import { todayInAppZone } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import { useSession } from '../auth/use-session';
import { useProfile } from '../profile/use-profile';
import { notesTextKey } from './notes-locking';
import {
  fetchNotesPdf, fetchNotesSummary, FIRST_NOTE_DATE, notesPdfTitle, type NotesPdfType, type NotesPeriod,
  type NotesSummary,
} from './practice-notes-api';

// Os registros de uma ficha em PDF (DEC-201, DEC-204).

// O nome do arquivo não leva o do paciente: ele fica no histórico de downloads.
const fileLabel: Record<NotesPdfType, string> = { COMPLETE: 'registros', PATIENT_COPY: 'copia-paciente' };

type DateField = 'from' | 'to';
type PeriodProblem = { field: DateField; message: string; empty?: boolean };

function periodProblem({ from, to }: Record<DateField, string>): PeriodProblem | null {
  if (!from && !to) return { field: 'from', message: 'Escolha ao menos uma data.', empty: true };
  if (from && from < FIRST_NOTE_DATE) return { field: 'from', message: 'Confira o ano da data.' };
  if (to && to < FIRST_NOTE_DATE) return { field: 'to', message: 'Confira o ano da data.' };
  if (from && to && from > to) return { field: 'to', message: 'A data final deve ser igual ou posterior à inicial.' };
  return null;
}

const amount = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const joined = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

// Diz o nome e o registro que vão no cabeçalho do PDF quando falta algo no perfil. Não impede de baixar.
function MissingProfile() {
  const { data: user } = useSession();
  const { data: profile } = useProfile();
  if (!user || !profile) return null;
  const noName = !profile.fullName;
  const noCouncil = !!profile.professional && !profile.professional.councilNumber;
  if (!noName && !noCouncil) return null;
  const missing = noName && noCouncil ? 'Seu nome completo e seu CRP não estão no perfil.'
    : noName ? 'Seu nome completo não está no perfil.' : 'Seu CRP não está no perfil.';
  const result = !noName ? 'O PDF vai sair sem ele.' : `O PDF vai sair com o nome “${user.name}”${noCouncil ? ' e sem CRP' : ''}.`;
  return (
    <Alert tone="attention" announce={false}>
      <span className="[overflow-wrap:anywhere]">{missing} {result}</span>{' '}
      <Link to={noName ? '/conta#profile-title' : '/conta#professional-title'}
        className="inline-flex min-h-11 items-center font-medium text-primary-text underline underline-offset-4">
        Completar em Conta
      </Link>
    </Alert>
  );
}

function isEmpty(type: NotesPdfType, { finalized, reserved, drafts, voided }: NotesSummary) {
  return type === 'PATIENT_COPY' ? finalized === 0 : finalized + reserved + drafts + voided === 0;
}

function SummaryText({ type, summary, wholeRecord }: { type: NotesPdfType; summary: NotesSummary; wholeRecord: boolean }) {
  const { finalized, reserved, drafts, voided } = summary;
  const empty = isEmpty(type, summary);
  if (type === 'COMPLETE') {
    return (
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">Vai no PDF</h3>
        {empty ? <p>{wholeRecord ? 'Nenhum registro nesta ficha.' : 'Nenhum registro neste período.'}</p> : (
          <ul className="list-disc pl-5">
            {finalized > 0 && <li>{amount(finalized, 'finalizado', 'finalizados')}, com as versões anteriores</li>}
            {reserved > 0 && <li>{amount(reserved, 'reservado, marcado', 'reservados, marcados')}</li>}
            {drafts > 0 && <li>{amount(drafts, 'rascunho, marcado como não finalizado', 'rascunhos, marcados como não finalizados')}</li>}
            {voided > 0 && <li>{amount(voided, 'anulado', 'anulados')}, com a data</li>}
          </ul>
        )}
      </div>
    );
  }
  const left = [
    reserved > 0 && amount(reserved, 'reservado', 'reservados'),
    drafts > 0 && amount(drafts, 'rascunho', 'rascunhos'),
    voided > 0 && amount(voided, 'anulado', 'anulados'),
  ].filter((item) => item !== false);
  return (
    <>
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">Vai no PDF</h3>
        <p>
          {empty ? (wholeRecord ? 'Nenhum registro desta ficha entra na cópia.' : 'Nenhum registro deste período entra na cópia.')
            : finalized === 1 ? '1 registro finalizado. Se foi corrigido, leva só o texto atual e a data da correção.'
              : `${finalized} registros finalizados, do mais antigo ao mais novo. Os corrigidos levam só o texto atual e a data da correção.`}
        </p>
      </div>
      {left.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold">Fica fora</h3>
          <p>{joined.format(left)}.{!empty && ' O PDF diz que esses tipos de registro não fazem parte da cópia.'}</p>
        </div>
      )}
    </>
  );
}

export function NotesPdfDialog({ type, patientId, patientName, userId, guarded, onDownloaded, onClose }: {
  type: NotesPdfType;
  patientId: string;
  patientName: string;
  userId: string;
  guarded: <T>(request: Promise<T>) => Promise<T>;
  onDownloaded: () => void;
  onClose: () => void;
}) {
  const [custom, setCustom] = useState(false);
  const [dates, setDates] = useState<Record<DateField, string>>({ from: '', to: '' });
  // As datas só acusam erro depois que ela sai do campo ou tenta baixar: enquanto digita, o ano está incompleto.
  const [left, setLeft] = useState(false);
  const [typing, setTyping] = useState<DateField | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<{ field: boolean; message: string } | null>(null);
  const [pending, setPending] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  // Fora do cache do app, para a senha não ficar guardada nele. Fechar a janela, ou os registros, cancela: ela pode
  // precisar cobrir a tela no meio do pedido.
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const dateId = useId();

  const invalid = custom ? periodProblem(dates) : null;
  const dateProblem = invalid && (submitted || (left && !invalid.empty && typing !== invalid.field)) ? invalid : null;
  const period: NotesPeriod = custom ? { ...(dates.from && { from: dates.from }), ...(dates.to && { to: dates.to }) } : {};
  const summary = useQuery({
    queryKey: [...notesTextKey(userId), 'summary', patientId, period.from ?? '', period.to ?? ''],
    queryFn: invalid ? skipToken : ({ signal }) => guarded(fetchNotesSummary(patientId, period, signal)),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const empty = !invalid && !!summary.data && isEmpty(type, summary.data);

  // O que deu errado ganha o foco: no celular, pode estar fora da vista. Só o erro da senha abre o teclado.
  const failure = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (problem?.field) form.current?.querySelector<HTMLInputElement>('input[name="password"]')?.focus();
    else if (problem) failure.current?.focus();
  }, [problem]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || empty) return;
    setSubmitted(true);
    setProblem(null);
    if (invalid) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!password) return setProblem({ field: true, message: 'Digite a sua senha.' });
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    try {
      const pdf = await guarded(fetchNotesPdf(patientId, { type, password, ...period }, controller.signal));
      if (controller.signal.aborted) return;
      savePdf(pdf, `faisca-${fileLabel[type]}-${todayInAppZone()}.pdf`);
      onDownloaded();
    } catch (error) {
      if (controller.signal.aborted) return;
      const { code, message } = getApiError(error);
      // Como ao abrir os registros: a senha que não serviu sai do campo, porque ela pode se afastar do aparelho.
      setPassword('');
      setPending(false);
      setProblem({ field: code === 'INVALID_PASSWORD', message });
    }
  }

  const dateInput = (field: DateField, label: string) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={`${dateId}-${field}`} className="text-sm font-medium">{label}</label>
      <input id={`${dateId}-${field}`} type="date" min={FIRST_NOTE_DATE} value={dates[field]}
        className={`min-h-11 w-full min-w-0 ${fieldClasses}`} aria-invalid={dateProblem?.field === field ? true : undefined}
        aria-describedby={[`${dateId}-hint`, dateProblem?.field === field && `${dateId}-error`].filter(Boolean).join(' ')}
        onFocus={() => setTyping(field)} onBlur={() => { setTyping(null); setLeft(true); }} onChange={(event) => setDates({ ...dates, [field]: event.target.value })} />
    </div>
  );

  return (
    <Dialog title={notesPdfTitle[type]} description={<span className="[overflow-wrap:anywhere]">{patientName}</span>}
      onClose={onClose}>
      <form ref={form} noValidate onSubmit={(event) => { void submit(event); }} className="flex flex-col gap-5">
        <MissingProfile />
        {type === 'COMPLETE' && <p>Este é para você guardar. Para entregar, use a Cópia para o paciente.</p>}
        <fieldset disabled={pending} className="flex min-w-0 flex-col gap-3">
          <legend className="mb-2 font-semibold">Período</legend>
          <div className="grid grid-cols-2 gap-2">
            {[false, true].map((value) => (
              <label key={String(value)} className={`flex min-h-11 min-w-0 items-center gap-2 px-3 py-2 ${choiceCardClasses}`}>
                <input type="radio" name="period" checked={custom === value} onChange={() => { setCustom(value); setSubmitted(false); }} />
                <span className="min-w-0">{value ? 'Escolher datas' : 'Tudo'}</span>
              </label>
            ))}
          </div>
          {custom && (
            <>
              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                {dateInput('from', 'De')}
                {dateInput('to', 'Até')}
              </div>
              <p id={`${dateId}-hint`} className="text-sm text-muted">Vale o dia do atendimento. Se quiser, preencha só uma das datas.</p>
              {dateProblem && <FieldError id={`${dateId}-error`}>{dateProblem.message}</FieldError>}
            </>
          )}
        </fieldset>
        <div role="status" className="flex flex-col gap-4 empty:sr-only">
          {!invalid && (summary.data
            ? <SummaryText type={type} summary={summary.data} wholeRecord={!custom} />
            : summary.isFetching && <p className="text-muted">Contando os registros…</p>)}
        </div>
        {!invalid && !summary.data && summary.isError && !summary.isFetching && (
          <Alert tone="attention">
            Não deu para contar os registros agora. Você pode baixar o PDF mesmo assim.{' '}
            <button type="button" onClick={() => { void summary.refetch(); }}
              className="inline-flex min-h-11 items-center font-medium text-primary-text underline underline-offset-4">
              Contar de novo
            </button>
          </Alert>
        )}
        <Alert announce={false}>
          O PDF fica fora do controle do Faísca, e quem tiver o arquivo consegue ler. Guarde em um lugar seguro,
          principalmente em aparelho compartilhado.
        </Alert>
        <fieldset disabled={pending} className="min-w-0">
          <PasswordField label="Sua senha" name="password" autoComplete="current-password" value={password}
            onChange={(event) => setPassword(event.target.value)}
            hint="Pedimos a cada PDF. Avisamos você por e-mail, até 5 vezes em 24 horas, sem o nome do paciente."
            error={problem?.field ? problem.message : undefined} />
        </fieldset>
        {problem && !problem.field && (
          <div ref={failure} tabIndex={-1} className="scroll-mb-28 focus:outline-none"><Alert tone="attention">{problem.message}</Alert></div>
        )}
        <p role="status" className="text-sm text-primary-text empty:sr-only">
          {pending ? 'Preparando o arquivo. Pode levar alguns segundos.' : ''}
        </p>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={pending || empty}>{pending ? 'Gerando o PDF…' : 'Baixar PDF'}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
