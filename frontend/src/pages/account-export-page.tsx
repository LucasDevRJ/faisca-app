import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { buttonClasses } from '../components/ui/button-styles';
import { fieldClasses } from '../components/ui/field-styles';
import { PasswordField } from '../components/ui/text-field';
import { getApiError } from '../features/auth/auth-api';
import type { CodeVia, TwoFactorStatus } from '../features/auth/two-factor-api';
import { ProofFields } from '../features/auth/two-factor-fields';
import { enabledVias, splitTwoFactorError } from '../features/auth/two-factor-helpers';
import { useSession } from '../features/auth/use-session';
import { useTwoFactorStatus } from '../features/auth/use-two-factor';
import { api } from '../lib/api';

type Scope = 'all' | 'account' | 'records' | 'files' | 'communication';
const scopes: { value: Scope; label: string }[] = [
  { value: 'all', label: 'Todos os meus dados' },
  { value: 'account', label: 'Conta e preferências' },
  { value: 'records', label: 'Registros e consultas' },
  { value: 'files', label: 'Arquivos e anexos' },
  { value: 'communication', label: 'Compartilhamento e comunicação' },
];
const panel = 'flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6';

function ConfirmExport({ scope, status, onCancel, onConfirmed, onRefresh }: {
  scope: Scope; status: TwoFactorStatus; onCancel: () => void; onConfirmed: () => void; onRefresh: () => void;
}) {
  const [password, setPassword] = useState('');
  const [via, setVia] = useState<CodeVia>(enabledVias(status)[0] ?? 'EMAIL');
  const [otp, setOtp] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ReturnType<typeof getApiError> | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const needsCode = status.emailEnabled || status.totpEnabled;
  const vias = enabledVias(status);
  const selectedVia = vias.includes(via) ? via : vias[0] ?? 'EMAIL';
  const errors = splitTwoFactorError(error);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !password || (needsCode && !otp.trim())) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError(null);
    try {
      const { data } = await api.get<{ csrfToken: string }>('/account/export/csrf', { signal: controller.signal });
      await api.post('/account/export/authorize', { password, scope, ...(needsCode ? { via: selectedVia, otp } : {}) }, {
        signal: controller.signal, headers: { 'X-CSRF-Token': data.csrfToken },
      });
      if (!controller.signal.aborted) onConfirmed();
    } catch (err) {
      if (!controller.signal.aborted) {
        const info = getApiError(err);
        setError(info);
        if (info.code === 'CODE_REQUIRED' || info.code === 'INVALID_CODE' || info.code === 'NOT_ENABLED') onRefresh();
      }
    } finally {
      if (!controller.signal.aborted) { setPending(false); setPassword(''); setOtp(''); }
      request.current = null;
    }
  }

  return (
    <form onSubmit={submit} className={panel}>
      <h2 className="text-xl font-semibold">Confirmação de segurança</h2>
      <PasswordField label="Sua senha" autoComplete="current-password" maxLength={200} value={password}
        onChange={(event) => setPassword(event.target.value)} error={errors.password} required disabled={pending} />
      {needsCode && status.available && (
        <ProofFields status={status} via={selectedVia} onViaChange={setVia} otp={otp} onOtpChange={setOtp} codeError={errors.code} />
      )}
      {needsCode && !status.available && <Alert tone="attention">A verificação em duas etapas está temporariamente indisponível. Tente novamente mais tarde.</Alert>}
      {(errors.top || (!needsCode && errors.code)) && <Alert tone="attention">{errors.top || errors.code}</Alert>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="submit" disabled={pending || !password || (needsCode && (!status.available || !otp.trim()))}>
          {pending ? 'Confirmando…' : 'Confirmar e preparar'}
        </Button>
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
      </div>
    </form>
  );
}

export function AccountExportPage() {
  const { data: user } = useSession();
  const status = useTwoFactorStatus();
  const [step, setStep] = useState<'overview' | 'confirm' | 'ready' | 'requested'>('overview');
  const [scope, setScope] = useState<Scope>('all');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [step]);
  if (!user) return null;

  const title = step === 'overview' ? 'Baixar meus dados' : step === 'confirm' ? 'Confirme sua identidade' : step === 'ready' ? 'Identidade confirmada' : 'Download solicitado';
  return (
    <>
      <div className="flex flex-col gap-2">
        {step === 'overview' ? (
          <Link to="/conta" className="inline-flex min-h-11 self-start items-center font-medium text-primary-text underline underline-offset-4">‹ Voltar para Conta</Link>
        ) : (
          <button type="button" onClick={() => setStep('overview')} className="min-h-11 self-start font-medium text-primary-text underline underline-offset-4">‹ Baixar meus dados</button>
        )}
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold sm:text-4xl">{title}</h1>
        {step === 'overview' && <p className="text-muted">Você pode guardar uma cópia dos seus dados do Faísca, de todo o período da sua conta.</p>}
        {step === 'confirm' && <p className="text-muted">Para proteger suas informações, confirme que é você quem está solicitando a cópia.</p>}
      </div>
      {step === 'overview' && <>
        <section className={panel} aria-labelledby="export-contents">
          <h2 id="export-contents" className="text-xl font-semibold">O que vai na sua cópia?</h2>
          <ul className="flex flex-col gap-3">
            <li><strong>Conta e preferências</strong><p className="text-sm text-muted">Perfil, configurações e aceites.</p></li>
            {user.profiles.patient && <li><strong>Seus registros e consultas</strong><p className="text-sm text-muted">Atividades, Pensamentos, Tensão, Ação, Tarefas, Meus Planos, sono, humor e demais áreas.</p></li>}
            <li><strong>Seus arquivos</strong><p className="text-sm text-muted">Foto de perfil, fotos, vídeos e GIFs disponíveis.</p></li>
            <li><strong>Compartilhamento e comunicação</strong><p className="text-sm text-muted">Vínculos, suas publicações e conversas que você ainda pode acessar.</p></li>
          </ul>
          {user.profiles.therapist && <p className="text-sm text-muted">As fichas, anotações de sessão e os demais dados de pacientes do Consultório seguem as exportações próprias dessa área.</p>}
          <div className="rounded-md bg-bg p-4"><h3 className="font-semibold">Um arquivo ZIP</h3><p className="text-sm text-muted">Com páginas para ler sem internet, dados em JSON e os anexos.</p></div>
          <details className="rounded-md border border-border p-3">
            <summary className="min-h-11 cursor-pointer font-medium text-primary-text">Baixar por partes</summary>
            <label className="mt-2 flex flex-col gap-2 font-medium">Escolha o conteúdo da cópia
              <select className={`min-h-11 ${fieldClasses}`} value={scope} onChange={(event) => setScope(event.target.value as Scope)}>
                {scopes.filter((item) => user.profiles.patient || item.value !== 'records').map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
          </details>
          {scope !== 'all' && <p className="text-sm text-muted">Cópia selecionada: {scopes.find((item) => item.value === scope)?.label}.</p>}
        </section>
        <Alert tone="attention"><strong>Guarde sua cópia em um lugar seguro.</strong> Ela contém informações pessoais. Depois de baixar, quem tiver acesso ao arquivo poderá ler seu conteúdo.</Alert>
        <div className="flex flex-col items-start gap-2"><Button className="w-full sm:w-auto" onClick={() => { void status.refetch(); setStep('confirm'); }}>Preparar minha cópia</Button>
          <p className="text-sm text-muted">Você precisará confirmar sua identidade antes de baixar.</p></div>
      </>}
      {step === 'confirm' && (!status.data && status.isFetching ? <p role="status" className="text-muted">Conferindo a segurança da conta…</p> : !status.data ? (
        <div className={panel}><Alert tone="attention">Não foi possível conferir a verificação em duas etapas.</Alert><Button onClick={() => void status.refetch()}>Tentar novamente</Button></div>
      ) : <ConfirmExport scope={scope} status={status.data} onCancel={() => setStep('overview')} onConfirmed={() => setStep('ready')} onRefresh={() => void status.refetch()} />)}
      {step === 'ready' && <section className={panel}><p>Sua cópia será gerada quando você iniciar o download. Guarde o arquivo em um local seguro.</p>
        <div className="rounded-md bg-bg p-4"><h2 className="font-semibold break-all">faisca-meus-dados.zip</h2><p className="text-sm text-muted">Leia-me · meus-dados.html · meus-dados.json · anexos</p></div>
        <a href="/api/account/export/download" onClick={() => setTimeout(() => setStep('requested'), 0)} className={buttonClasses('primary', 'self-start')}>Baixar arquivo ZIP</a>
        <p className="text-sm text-muted">A confirmação vale por cinco minutos e para um único download.</p></section>}
      {step === 'requested' && <section className={panel}><p role="status">Acompanhe o download no navegador. Arquivos grandes podem demorar. Se o download falhar, solicite outra cópia e tente baixar por partes.</p>
        <p className="text-muted">Depois de baixar, extraia o ZIP e abra meus-dados.html para ler sua cópia sem internet.</p>
        <Button variant="secondary" className="self-start" onClick={() => setStep('overview')}>Solicitar outra cópia</Button>
        <Link to="/conta" className="inline-flex min-h-11 self-start items-center font-medium text-primary-text underline underline-offset-4">Voltar à Conta</Link></section>}
    </>
  );
}
