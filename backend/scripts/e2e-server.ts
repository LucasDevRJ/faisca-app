import express from 'express';
import { prepareTestDatabase, testDatabaseName, testDatabaseUrls } from './test-db.js';

// API para os testes do Playwright (tests/), no banco faisca_test ou no do agente (FAISCA_TEST_DB, DEC-026).
// Fica fora de src/: nunca entra no build nem em produção.
// Em cada subida: aplica as migrations, apaga os dados e cria os usuários fictícios.

const { appUrl } = testDatabaseUrls();
process.env.DATABASE_URL = appUrl;
process.env.PORT = process.env.E2E_API_PORT ?? '3334';
// Valores fictícios quando o .env não tiver (ex.: CI). Nenhum e-mail sai daqui: o mailer é em memória.
process.env.FRONTEND_URL ??= 'http://localhost:5173';
process.env.JWT_SECRET ??= 'segredo-ficticio-so-para-testes-e2e-0123456789';
process.env.LINK_CODE_SECRET ??= 'segredo-ficticio-dos-codigos-e2e-0123456789';
process.env.TWO_FACTOR_SECRET ??= 'segredo-ficticio-da-verificacao-em-duas-etapas-e2e-0123';
process.env.RESEND_API_KEY = 're_nao_usado_nos_testes';
process.env.EMAIL_FROM ??= 'Faísca <testes@faisca.test>';
process.env.LOG_LEVEL ??= 'warn';
// Registros de sessão (e2e/practice-notes.spec.ts, DEC-200): a área aberta só para a conta desse teste, com
// uma chave que não protege nada.
process.env.PRACTICE_ACCESS_EMAILS = 'consultorio-psicologa@faisca.test';
process.env.PRACTICE_NOTES_EMAILS = 'consultorio-psicologa@faisca.test';
process.env.PRACTICE_NOTES_KEYS = 'e2'.repeat(32);

await prepareTestDatabase();

// Import dinâmico: o env.ts valida process.env no carregamento, então precisa vir depois dos ajustes acima.
const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { logger } = await import('../src/lib/logger.js');
const { prisma } = await import('../src/lib/prisma.js');
const { hashPassword } = await import('../src/lib/password.js');
const { FakeMailer } = await import('../src/test/fake-mailer.js');
const { FakePushSender } = await import('../src/test/fake-push-sender.js');
const { runInline } = await import('../src/lib/background.js');
const { MESSAGES_PRIVACY_VERSION } = await import('../src/modules/auth/privacy.js');

// Usuários fictícios (regra 5). As mesmas credenciais estão em tests/fixtures/users.ts.
const SEED_PASSWORD = 'senha-ficticia-123';
// privacyVersion: versão do aviso já aceita. Sem ela, a conta é de antes do aviso (null).
const SEED_USERS: { name: string; email: string; patient: boolean; therapist: boolean; privacyVersion?: string }[] = [
  { name: 'Paciente Compartilhamento Fictício', email: 'compartilhamento-paciente@faisca.test', patient: true, therapist: false },
  { name: 'Psicóloga Compartilhamento Fictícia', email: 'compartilhamento-psicologa@faisca.test', patient: false, therapist: true },
  // Só para a pauta da sessão (e2e/session-priorities.spec.ts).
  { name: 'Paciente da Pauta Fictício', email: 'pauta-tela-paciente@faisca.test', patient: true, therapist: false },
  { name: 'Psicóloga da Pauta Fictícia', email: 'pauta-tela-psicologa@faisca.test', patient: false, therapist: true },
  { name: 'Ajuda Paciente Fictícia', email: 'ajuda-tela@faisca.test', patient: true, therapist: false },
  { name: 'Ajuda Profissional Fictícia', email: 'ajuda-profissional-tela@faisca.test', patient: false, therapist: true },
  { name: 'Paciente Mensagens Fictícia', email: 'mensagens-paciente@faisca.test', patient: true, therapist: false, privacyVersion: MESSAGES_PRIVACY_VERSION },
  { name: 'Profissional Mensagens Fictícia', email: 'mensagens-profissional@faisca.test', patient: false, therapist: true, privacyVersion: MESSAGES_PRIVACY_VERSION },
  // Só Sono, humor e remédio (api/daily-check-ins.spec.ts, DEC-107), com a versão que cita a área.
  { name: 'Paciente Sono Fictícia', email: 'sono-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-11.7' },
  { name: 'Psiquiatra Sono Fictícia', email: 'sono-psiquiatra@faisca.test', patient: false, therapist: true, privacyVersion: '2026-11.7' },
  // Só a tela do Sono e humor (e2e/sleep-mood.spec.ts): sem aceite, aceita no próprio cartão.
  { name: 'Sono Tela Fictícia', email: 'sono-tela@faisca.test', patient: true, therapist: false },
  // Só Tarefas (api/tasks.spec.ts e e2e/tasks.spec.ts).
  { name: 'Paciente Tarefas Fictícia', email: 'tarefas-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-11.6' },
  { name: 'Profissional Tarefas Fictícia', email: 'tarefas-terapeuta@faisca.test', patient: false, therapist: true, privacyVersion: '2026-11.6' },
  { name: 'Tarefas Tela Fictícia', email: 'tarefas-tela@faisca.test', patient: true, therapist: false },
  { name: 'Paciente Fictícia', email: 'paciente@faisca.test', patient: true, therapist: false },
  { name: 'Terapeuta Fictícia', email: 'terapeuta@faisca.test', patient: false, therapist: true },
  { name: 'Pessoa Fictícia', email: 'dois-perfis@faisca.test', patient: true, therapist: true },
  // Só para os testes de atividades no navegador: não mistura dados com os testes de API.
  { name: 'Dora Fictícia', email: 'registros@faisca.test', patient: true, therapist: false },
  // Só para a agenda no navegador; o aceite da galeria em atividades não interfere neste fluxo.
  { name: 'Agenda Tela Fictícia', email: 'agenda-tela@faisca.test', patient: true, therapist: false, privacyVersion: '2026-10.3' },
  // Só para a busca de registros no navegador (e2e/record-search.spec.ts).
  { name: 'Bela Fictícia', email: 'busca-registros@faisca.test', patient: true, therapist: false },
  // Só para os testes de vínculo: um vínculo ativo não interfere nos outros testes.
  { name: 'Vera Fictícia', email: 'vinculo-paciente@faisca.test', patient: true, therapist: false },
  { name: 'Tina Fictícia', email: 'vinculo-terapeuta@faisca.test', patient: false, therapist: true },
  // Só para criar plano pela psicóloga (api/therapist.spec.ts), já aceitaram o aviso que cita Meus Planos.
  { name: 'Lia Fictícia', email: 'plano-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-11.4' },
  { name: 'Mila Fictícia', email: 'plano-terapeuta@faisca.test', patient: false, therapist: true, privacyVersion: '2026-11.4' },
  { name: 'PDF Paciente Fictícia', email: 'pdf-ciclo-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-11.9' },
  { name: 'PDF Psicóloga Fictícia', email: 'pdf-ciclo-terapeuta@faisca.test', patient: false, therapist: true, privacyVersion: '2026-11.9' },
  { name: 'PDF Tela Fictícia', email: 'pdf-ciclo-tela@faisca.test', patient: true, therapist: false, privacyVersion: '2026-11.9' },
  // Baixar meus dados (#88), separados dos outros testes de API e navegador.
  { name: 'Cópia Paciente Fictícia', email: 'copia-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-12.19' },
  { name: 'Cópia Profissional Fictícia', email: 'copia-profissional@faisca.test', patient: false, therapist: true, privacyVersion: '2026-12.19' },
  { name: 'Cópia Tela Fictícia', email: 'copia-tela@faisca.test', patient: true, therapist: false, privacyVersion: '2026-12.19' },
  // Só para o teste de excluir a conta: some no meio da execução.
  { name: 'Edu Fictício', email: 'excluir@faisca.test', patient: true, therapist: false },
  // Só para o Registro de Pensamentos (api/thought-records.spec.ts): vínculo e aceite próprios.
  { name: 'Rita Fictícia', email: 'rpd-paciente@faisca.test', patient: true, therapist: false },
  { name: 'Lia Fictícia', email: 'rpd-terapeuta@faisca.test', patient: false, therapist: true },
  // Só para as telas do Registro de Pensamentos (e2e/thought-records.spec.ts).
  { name: 'Nina Fictícia', email: 'rpd-tela-paciente@faisca.test', patient: true, therapist: false },
  { name: 'Olga Fictícia', email: 'rpd-tela-terapeuta@faisca.test', patient: false, therapist: true },
  // Só para os Episódios de tensão (api/tension-episodes.spec.ts): já aceitaram a versão do RPD,
  // mas não a que cita os episódios (DEC-042).
  { name: 'Bia Fictícia', email: 'tensao-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-10.2' },
  { name: 'Cora Fictícia', email: 'tensao-terapeuta@faisca.test', patient: false, therapist: true, privacyVersion: '2026-10.2' },
  // Só para as telas dos Episódios de tensão (e2e/tension-episodes.spec.ts), também com a versão do RPD.
  { name: 'Duda Fictícia', email: 'tensao-tela-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-10.2' },
  { name: 'Eva Fictícia', email: 'tensao-tela-terapeuta@faisca.test', patient: false, therapist: true, privacyVersion: '2026-10.2' },
  // Só para a agenda (api/appointments.spec.ts): começam só com a versão dos episódios (DEC-045).
  { name: 'Ana Fictícia', email: 'agenda-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-10.3' },
  { name: 'Clara Fictícia', email: 'agenda-terapeuta@faisca.test', patient: false, therapist: true, privacyVersion: '2026-10.3' },
  // Só para a Ação (api/actions.spec.ts): começam só com a versão da agenda (DEC-051).
  { name: 'Iara Fictícia', email: 'acao-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-10.4' },
  { name: 'Joana Fictícia', email: 'acao-terapeuta@faisca.test', patient: false, therapist: true, privacyVersion: '2026-10.4' },
  // Só para as telas da Ação (e2e/actions.spec.ts), também com a versão da agenda.
  { name: 'Lara Fictícia', email: 'acao-tela@faisca.test', patient: true, therapist: false, privacyVersion: '2026-10.4' },
  // Só para o perfil (api/profile.spec.ts, DEC-061): foto vista pela terapeuta vinculada.
  { name: 'Mara Fictícia', email: 'perfil-paciente@faisca.test', patient: true, therapist: false },
  { name: 'Nara Fictícia', email: 'perfil-terapeuta@faisca.test', patient: false, therapist: true },
  // Só para as fotos da Ação (api/action-photos.spec.ts, DEC-064): já com a versão que cita as fotos.
  { name: 'Olívia Fictícia', email: 'fotos-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-10.6' },
  { name: 'Paula Fictícia', email: 'fotos-terapeuta@faisca.test', patient: false, therapist: true, privacyVersion: '2026-10.6' },
  // Só para o mural de avisos (api/notices.spec.ts, DEC-079).
  { name: 'Quésia Fictícia', email: 'mural-paciente@faisca.test', patient: true, therapist: false, privacyVersion: '2026-10.7' },
  { name: 'Rosa Fictícia', email: 'mural-terapeuta@faisca.test', patient: false, therapist: true, privacyVersion: '2026-10.7' },
  // Só para o "Sair de todos os aparelhos" (api/sessions.spec.ts, DEC-085): as sessões dela caem.
  { name: 'Sara Fictícia', email: 'sessoes@faisca.test', patient: true, therapist: false },
  // Só para a verificação em duas etapas (api/two-factor.spec.ts, DEC-092).
  { name: 'Tereza Fictícia', email: 'duas-etapas@faisca.test', patient: true, therapist: false },
  // Só para os registros de sessão do Consultório (e2e/practice-notes.spec.ts, DEC-193).
  { name: 'Psicóloga Consultório Fictícia', email: 'consultorio-psicologa@faisca.test', patient: false, therapist: true },
  // Só para os lembretes (api/reminders.spec.ts, DEC-089).
  { name: 'Teca Fictícia', email: 'lembretes@faisca.test', patient: true, therapist: false },
];

await prisma.activity.deleteMany();
await prisma.thoughtRecord.deleteMany();
await prisma.tensionEpisode.deleteMany();
await prisma.behavioralAction.deleteMany();
await prisma.appointment.deleteMany();
await prisma.appointmentSchedule.deleteMany();
await prisma.therapyPause.deleteMany();
await prisma.authToken.deleteMany();
await prisma.linkCodeAttempt.deleteMany();
await prisma.linkCode.deleteMany();
await prisma.linkInvite.deleteMany();
await prisma.therapistLink.deleteMany();
await prisma.notificationLog.deleteMany();
await prisma.pushSubscription.deleteMany();
await prisma.reminderSettings.deleteMany();
await prisma.user.deleteMany();
const passwordHash = await hashPassword(SEED_PASSWORD);
await prisma.user.createMany({
  data: SEED_USERS.map((u) => ({
    name: u.name,
    email: u.email,
    passwordHash,
    hasPatientProfile: u.patient,
    hasTherapistProfile: u.therapist,
    // Tipo de profissional (DEC-097): as terapeutas do seed são psicólogas.
    professionalKind: u.therapist ? ('PSICOLOGIA' as const) : null,
    emailConfirmedAt: new Date(),
    privacyAcceptedAt: u.privacyVersion ? new Date() : null,
    privacyVersion: u.privacyVersion ?? null,
  })),
});

const mailer = new FakeMailer();
const pushSender = new FakePushSender();
const server = express();

// Caixa de entrada dos testes: devolve o último e-mail enviado para um endereço.
// Existe só neste servidor de testes, nunca no app de verdade.
server.get('/__test__/emails/latest', (req, res) => {
  const message = typeof req.query.to === 'string' ? mailer.lastTo(req.query.to) : undefined;
  if (!message) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Nenhum e-mail para este endereço.' } });
    return;
  }
  res.json(message);
});
// Os testes leem o e-mail logo depois do pedido: o envio acontece antes da resposta (DEC-073).
server.use(createApp({ mailer, pushSender, runAfterResponse: runInline,
  ...(process.env.E2E_HELP_MOCK === 'true' && { helpProvider: async () => ({ sources: ['ligar-registros'] }) }),
}));

server.listen(env.PORT, () => {
  logger.warn({ port: env.PORT }, `API de testes E2E no ar (banco ${testDatabaseName()})`);
});
