import { Link, Navigate, useLocation } from 'react-router';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { buttonClasses } from '../components/ui/button-styles';
import { getApiError } from '../features/auth/auth-api';
import { AboutMeSection } from '../features/about-me/about-me-section';
import { AiJourneySettingSection } from '../features/ai-journey/ai-journey-setting';
import { DeleteAccountSection } from '../features/auth/delete-account-section';
import { SecuritySection } from '../features/auth/security-section';
import { useAddProfile, useSession } from '../features/auth/use-session';
import { TherapistLinkSection } from '../features/links/therapist-link-section';
import { ProfileSection } from '../features/profile/profile-section';
import { MedicationSettingSection } from '../features/daily-check-ins/medication-setting-section';
import { ProfessionalSection } from '../features/profile/professional-section';
import { ShareFaiscaSection } from '../features/profile/share-faisca-section';
import { TeamContactSection } from '../features/profile/team-contact-section';

const settings: ReadonlyArray<{ path: string; title: string; description: string; patientExtra?: string }> = [
  { path: 'personalizacao', title: 'Personalização', description: 'Paleta e cor de destaque', patientExtra: 'organização do início' },
  { path: 'acessibilidade', title: 'Acessibilidade', description: 'Leitura, linguagem, movimento, sons e formulários' },
  { path: 'notificacoes', title: 'Notificações', description: 'Novidades por e-mail, dicas e avisos de mensagens', patientExtra: 'lembretes' },
  { path: 'baixar-dados', title: 'Baixar meus dados', description: 'Uma cópia do seu histórico, configurações e arquivos' },
];

const accountLinkClasses = 'flex min-h-11 gap-1 rounded-lg border border-border bg-surface px-4 py-3 hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

const profileInfo = {
  patient: {
    label: 'Registrar minhas atividades',
    add: 'Também quero registrar minhas atividades',
  },
  therapist: {
    label: 'Acompanhar pacientes',
    add: 'Também quero acompanhar pacientes',
  },
} as const;

// Conta reúne os atalhos de preferências, o perfil, os vínculos e a segurança.
export function AccountPage() {
  const { data: user } = useSession();
  const { hash, search } = useLocation();
  if (!user) return null;
  if (hash === '#lembretes' || hash === '#novidades-email') {
    return <Navigate to={{ pathname: '/conta/notificacoes', hash, search }} replace />;
  }

  return (
    <>
      <div className="flex flex-col gap-2">
        {/* Volta para a tela principal do perfil (quem tem um só não vê a alternância no topo). */}
        <Link
          to={user.profiles.patient ? '/registros' : '/pacientes'}
          className="self-start font-medium text-primary-text underline underline-offset-4"
        >
          {user.profiles.patient ? '‹ Meus registros' : '‹ Meus pacientes'}
        </Link>
        <h1 className="text-4xl font-bold">Conta</h1>
        <p className="text-muted">
          {user.name} · <span className="break-all">{user.email}</span>
        </p>
      </div>

      <nav aria-label="Preferências da conta">
        <ul className="flex flex-col gap-2">
          {settings.map(({ path, title, description, patientExtra }) => (
            <li key={path}>
              <Link
                to={`/conta/${path}`}
                aria-labelledby={`account-${path}`}
                aria-describedby={`account-${path}-description`}
                className={`${accountLinkClasses} flex-col`}
              >
                <span id={`account-${path}`} className="font-semibold text-primary-text">{title}</span>
                <span id={`account-${path}-description`} className="text-sm text-muted">
                  {user.profiles.patient && patientExtra ? `${description} · ${patientExtra}` : description}
                </span>
              </Link>
            </li>
          ))}
          {user.isCommunityModerator && (
            <li>
              <Link to="/comunidade/moderacao" className={`${accountLinkClasses} items-center justify-between font-semibold text-primary-text`}>
                Revisão da comunidade <span aria-hidden="true">›</span>
              </Link>
            </li>
          )}
        </ul>
      </nav>

      <section aria-label="Ajuda para usar o Faísca" className="rounded-lg border border-border bg-surface p-4">
        <p className="text-muted">Quer conhecer os recursos e como funciona o compartilhamento?</p>
        <Link to="/como-funciona#vinculo" className="mt-2 inline-flex min-h-11 items-center font-medium text-primary-text underline underline-offset-4">
          Abrir o guia Como funciona
        </Link>
      </section>

      <ShareFaiscaSection />

      <ProfileSection />

      {/* A pergunta do remédio no registro do dia (DEC-107, DEC-108): só para quem é paciente. */}
      {user.profiles.patient && <MedicationSettingSection />}

      {/* "Sobre mim" (DEC-082): só para quem é paciente; a psicóloga vinculada lê. */}
      {user.profiles.patient && <AboutMeSection />}

      {/* Minha jornada com IA (DEC-173): leitura longitudinal sob demanda só do paciente. */}
      {user.profiles.patient && <AiJourneySettingSection />}

      {user.profiles.patient && <TherapistLinkSection />}

      {/* Tipo de profissional e conselho (DEC-099): só para quem acompanha pacientes. */}
      {user.profiles.therapist && <ProfessionalSection />}

      {/* Canal direto com a equipe do Faísca (#183, DEC-142, DEC-156): só para quem acompanha pacientes. */}
      {user.profiles.therapist && <TeamContactSection />}

      {/* Área da equipe (#400/#410, DEC-155/DEC-156): só para contas autorizadas em TEAM_SUPPORT_EMAILS com 2FA ativo. */}
      {user.isTeamSupport && (
        <section
          aria-labelledby="team-area-title"
          className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6"
        >
          <h2 id="team-area-title" className="text-2xl font-semibold">
            Área da equipe
          </h2>
          <p className="text-muted">Comunicados gerais e conversas com psicólogas e psiquiatras no Faísca.</p>
          <div className="flex flex-wrap gap-3">
            <Link to="/equipe/avisos" className={buttonClasses('secondary', 'py-2 text-center')}>
              Abrir mural da equipe
            </Link>
            <Link to="/equipe/conversas" className={buttonClasses('secondary', 'py-2 text-center')}>
              Conversas com profissionais
            </Link>
          </div>
        </section>
      )}

      <ProfilesSection profiles={user.profiles} />

      {/* Todas as novidades do app, inclusive as que já foram vistas (DEC-060). */}
      <section aria-labelledby="news-title" className="flex flex-col gap-3">
        <h2 id="news-title" className="text-2xl font-semibold">
          Novidades do Faísca
        </h2>
        <p className="text-muted">Tudo o que melhorou no app, mesmo o que você já viu.</p>
        <Link to="/novidades" className={buttonClasses('secondary', 'self-start')}>
          Ver o que há de novo
        </Link>
      </section>

      {/* Trocar senha e sair de todos os aparelhos (DEC-086), antes de "Excluir conta". */}
      <SecuritySection />

      <DeleteAccountSection isPatient={user.profiles.patient} />
    </>
  );
}

function ProfilesSection({ profiles }: { profiles: { patient: boolean; therapist: boolean } }) {
  const addProfile = useAddProfile();
  const active = (['patient', 'therapist'] as const).filter((key) => profiles[key]);
  const missing = (['patient', 'therapist'] as const).filter((key) => !profiles[key]);

  return (
    <section aria-labelledby="profiles-title" className="flex flex-col gap-4">
      <h2 id="profiles-title" className="text-2xl font-semibold">
        Perfis
      </h2>
      <ul className="flex flex-col gap-2">
        {active.map((key) => (
          <li key={key} className="rounded-md border border-border bg-surface px-4 py-3">
            {profileInfo[key].label}
          </li>
        ))}
      </ul>
      {addProfile.isError && <Alert tone="attention">{getApiError(addProfile.error).message}</Alert>}
      {missing.map((key) => (
        <div key={key}>
          <Button variant="secondary" disabled={addProfile.isPending} onClick={() => addProfile.mutate(key)}>
            {profileInfo[key].add}
          </Button>
        </div>
      ))}
    </section>
  );
}
