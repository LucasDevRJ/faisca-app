import { createBrowserRouter, Outlet } from 'react-router';
import { LogoutProvider } from '../features/auth/logout-provider';
import { GuestOnly, HomeRedirect, RequireAuth, RequireProfile } from '../features/auth/route-guards';
import { HelpAssistant } from '../features/help-assistant/help-assistant';
import { EditActionPage, NewActionPage } from '../pages/action-form-page';
import { ActionsPage } from '../pages/actions-page';
import { CheckEmailPage } from '../pages/check-email-page';
import { AppointmentsPage } from '../pages/appointments-page';
import { AccountPage } from '../pages/account-page';
import { AccountSettingsPage } from '../pages/account-settings-page';
import { AccountExportPage } from '../pages/account-export-page';
import { AnnouncementsPage } from '../pages/announcements-page';
import { ConfirmEmailPage } from '../pages/confirm-email-page';
import { InvitePage } from '../pages/invite-page';
import { ErrorPage } from '../pages/error-page';
import { ForgotPasswordPage } from '../pages/forgot-password-page';
import { LoginPage } from '../pages/login-page';
import { MuralPage } from '../pages/mural-page';
import { MessagesPage } from '../pages/messages-page';
import { NotFoundPage } from '../pages/not-found-page';
import { NoticesPage } from '../pages/notices-page';
import { TeamMuralPage } from '../pages/team-mural-page';
import { TeamNoticesPage } from '../pages/team-notices-page';
import { TeamConversationPage } from '../pages/team-conversation-page';
import { TeamConversationsPage } from '../pages/team-conversations-page';
import { PatientPage } from '../pages/patient-page';
import { PrivacyPage } from '../pages/privacy-page';
import { HowItWorksPage } from '../pages/how-it-works-page';
import { CommunityPage } from '../pages/community-page';
import { CommunityModerationPage } from '../pages/community-moderation-page';
import { TherapistCommunityPage } from '../pages/therapist-community-page';
import { TherapistCommunityModerationPage } from '../pages/therapist-community-moderation-page';
import { PatientsPage } from '../pages/patients-page';
import { EditPlanEntryPage, NewPlanEntryPage } from '../pages/plan-entry-form-page';
import { EditPlanPage, NewPlanPage } from '../pages/plan-form-page';
import { PlanPage } from '../pages/plan-page';
import { TasksPage } from '../pages/tasks-page';
import { RecordSearchPage } from '../pages/record-search-page';
import { SleepMoodPage } from '../pages/sleep-mood-page';
import { PlansPage } from '../pages/plans-page';
import { RecordsPage } from '../pages/records-page';
import { AddAlternativePage, EditThoughtRecordPage, NewThoughtRecordPage } from '../pages/thought-record-form-page';
import { ThoughtsPage } from '../pages/thoughts-page';
import { EditTensionEpisodePage, NewTensionEpisodePage } from '../pages/tension-episode-form-page';
import { TensionPage } from '../pages/tension-page';
import { ResetPasswordPage } from '../pages/reset-password-page';
import { SignupPage } from '../pages/signup-page';
import { SharedRecordPage } from '../pages/shared-record-page';
import { ShareTargetPage } from '../pages/share-target-page';
import { AppLayout } from './app-layout';
import { PatientTabsLayout } from './patient-tabs-layout';
import { PracticePatientsPage } from '../pages/practice-patients-page';
import { PracticeAgendaPage } from '../pages/practice-agenda-page';
import { PracticeFinancePage } from '../pages/practice-finance-page';
import { ThinkingPracticePage } from '../pages/thinking-practice-page';

// Caminhos em pt-BR, os mesmos usados nos links dos e-mails (backend/src/modules/auth/auth.emails.ts).
export const routes = [
  {
    path: '/',
    // A saída da conta cobre todas as telas até terminar (DEC-198).
    element: <LogoutProvider><Outlet /><HelpAssistant /></LogoutProvider>,
    errorElement: <ErrorPage />,
    children: [
      {
        element: <RequireAuth />,
        children: [
          { index: true, element: <HomeRedirect /> },
          {
            element: <AppLayout />,
            children: [
              { path: 'r/:id', element: <SharedRecordPage /> },
              { path: 'conta', element: <AccountPage /> },
              { path: 'conta/personalizacao', element: <AccountSettingsPage section="personalizacao" /> },
              { path: 'conta/acessibilidade', element: <AccountSettingsPage section="acessibilidade" /> },
              { path: 'conta/notificacoes', element: <AccountSettingsPage section="notificacoes" /> },
              { path: 'conta/baixar-dados', element: <AccountExportPage /> },
              { path: 'mensagens', element: <MessagesPage /> },
              { path: 'mensagens/avisos', element: <MessagesPage settings /> },
              { path: 'mensagens/:linkId', element: <MessagesPage /> },
              { path: 'novidades', element: <AnnouncementsPage /> },
              // Treino de padrões de pensamento, para qualquer perfil com sessão (#531, DEC-188).
              { path: 'praticar', element: <ThinkingPracticePage /> },
              {
                element: <RequireProfile profile="patient" />,
                children: [
                  // Abas dos registros e recursos de apoio do paciente (DEC-040, DEC-043, DEC-052,
                  // DEC-095, DEC-106, DEC-107, DEC-113).
                  {
                    element: <PatientTabsLayout />,
                    children: [
                      { path: 'registros', element: <RecordsPage /> },
                      { path: 'buscar', element: <RecordSearchPage /> },
                      { path: 'pensamentos', element: <ThoughtsPage /> },
                      { path: 'tensao', element: <TensionPage /> },
                      { path: 'acao', element: <ActionsPage /> },
                      { path: 'planos', element: <PlansPage /> },
                      { path: 'tarefas', element: <TasksPage /> },
                      { path: 'sono-humor', element: <SleepMoodPage /> },
                      { path: 'comunidade', element: <CommunityPage /> },
                      { path: 'planos/:id', element: <PlanPage /> },
                    ],
                  },
                  { path: 'pensamentos/novo', element: <NewThoughtRecordPage /> },
                  { path: 'pensamentos/:id/editar', element: <EditThoughtRecordPage /> },
                  { path: 'pensamentos/:id/alternativa', element: <AddAlternativePage /> },
                  { path: 'tensao/novo', element: <NewTensionEpisodePage /> },
                  { path: 'tensao/:id/editar', element: <EditTensionEpisodePage /> },
                  { path: 'compartilhar', element: <ShareTargetPage /> },
                  { path: 'acao/nova', element: <NewActionPage /> },
                  { path: 'acao/:id/editar', element: <EditActionPage /> },
                  { path: 'planos/novo', element: <NewPlanPage /> },
                  { path: 'planos/:id/editar', element: <EditPlanPage /> },
                  { path: 'planos/:id/registrar', element: <NewPlanEntryPage /> },
                  { path: 'planos/registros/:entryId/editar', element: <EditPlanEntryPage /> },
                  { path: 'consultas', element: <AppointmentsPage /> },
                  // Avisos de quem acompanha (DEC-080).
                  { path: 'avisos', element: <NoticesPage /> },
                ],
              },
              {
                element: <RequireProfile profile="therapist" />,
                children: [
                  { path: 'pacientes', element: <PatientsPage /> },
                  { path: 'consultorio/pacientes/:id?', element: <PracticePatientsPage /> },
                  { path: 'consultorio/agenda', element: <PracticeAgendaPage /> },
                  { path: 'consultorio/financeiro', element: <PracticeFinancePage /> },
                  { path: 'pacientes/:patientId', element: <PatientPage /> },
                  { path: 'pacientes/:patientId/buscar', element: <RecordSearchPage audience="therapist" /> },
                  // Mural de avisos da terapeuta (DEC-079, DEC-080).
                  { path: 'mural', element: <MuralPage /> },
                  // Avisos da equipe do Faísca para profissionais (DEC-155).
                  { path: 'avisos-equipe', element: <TeamNoticesPage /> },
                  // Conversa privada da profissional com a equipe do Faísca (DEC-156).
                  { path: 'conversa-equipe', element: <TeamConversationPage /> },
                  { path: 'comunidade-psicologa', element: <TherapistCommunityPage /> },
                  { path: 'comunidade-psicologa/moderacao', element: <TherapistCommunityModerationPage /> },
                ],
              },
              { path: 'comunidade/moderacao', element: <CommunityModerationPage /> },
              // Gestão do mural e das conversas da equipe (DEC-155, DEC-156): exige conta autorizada com 2FA ativo.
              { path: 'equipe/avisos', element: <TeamMuralPage /> },
              { path: 'equipe/conversas', element: <TeamConversationsPage /> },
              { path: 'equipe/conversas/:conversationId', element: <TeamConversationsPage /> },
            ],
          },
        ],
      },
      {
        element: <GuestOnly />,
        children: [
          { path: 'entrar', element: <LoginPage /> },
          { path: 'cadastro', element: <SignupPage /> },
          { path: 'esqueci-a-senha', element: <ForgotPasswordPage /> },
        ],
      },
      // Abertas pelos links do e-mail: funcionam com ou sem sessão.
      { path: 'verifique-seu-email', element: <CheckEmailPage /> },
      { path: 'confirmar-email', element: <ConfirmEmailPage /> },
      { path: 'redefinir-senha', element: <ResetPasswordPage /> },
      { path: 'convite', element: <InvitePage /> },
      // Pública: o cadastro linka para cá antes de existir conta (DEC-036).
      { path: 'privacidade', element: <PrivacyPage /> },
      // Página pública de orientação inicial (#140).
      { path: 'como-funciona', element: <HowItWorksPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
