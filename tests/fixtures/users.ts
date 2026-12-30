// Usuários fictícios criados pelo backend/scripts/e2e-server.ts a cada execução (regra 5).
export const SEED_PASSWORD = 'senha-ficticia-123';

export const users = {
  recordSharePatient: { email: 'compartilhamento-paciente@faisca.test', password: SEED_PASSWORD },
  recordShareTherapist: { email: 'compartilhamento-psicologa@faisca.test', password: SEED_PASSWORD },
  priorityPatient: { email: 'pauta-tela-paciente@faisca.test', password: SEED_PASSWORD },
  priorityTherapist: { email: 'pauta-tela-psicologa@faisca.test', password: SEED_PASSWORD },
  helpPatient: { email: 'ajuda-tela@faisca.test', password: SEED_PASSWORD },
  helpProfessional: { email: 'ajuda-profissional-tela@faisca.test', password: SEED_PASSWORD },
  messagesPatient: { email: 'mensagens-paciente@faisca.test', password: SEED_PASSWORD },
  messagesProfessional: { email: 'mensagens-profissional@faisca.test', password: SEED_PASSWORD },
  // Só Tarefas (API e telas), separados para não disputar dados.
  sleepPatient: { email: 'sono-paciente@faisca.test', password: SEED_PASSWORD },
  sleepTherapist: { email: 'sono-psiquiatra@faisca.test', password: SEED_PASSWORD },
  sleepScreenPatient: { email: 'sono-tela@faisca.test', password: SEED_PASSWORD },
  taskPatient: { email: 'tarefas-paciente@faisca.test', password: SEED_PASSWORD },
  taskTherapist: { email: 'tarefas-terapeuta@faisca.test', password: SEED_PASSWORD },
  taskScreenPatient: { email: 'tarefas-tela@faisca.test', password: SEED_PASSWORD },
  patient: { email: 'paciente@faisca.test', password: SEED_PASSWORD },
  therapist: { email: 'terapeuta@faisca.test', password: SEED_PASSWORD },
  bothProfiles: { email: 'dois-perfis@faisca.test', password: SEED_PASSWORD },
  // Usada só nos testes de atividades no navegador (e2e/activities.spec.ts).
  records: { email: 'registros@faisca.test', password: SEED_PASSWORD },
  agendaScreenPatient: { email: 'agenda-tela@faisca.test', password: SEED_PASSWORD },
  // Usada só no fluxo de busca de registros no navegador (e2e/record-search.spec.ts).
  recordSearchPatient: { email: 'busca-registros@faisca.test', password: SEED_PASSWORD },
  // Usadas só nos testes de vínculo (api/links.spec.ts).
  linkPatient: { email: 'vinculo-paciente@faisca.test', password: SEED_PASSWORD },
  linkTherapist: { email: 'vinculo-terapeuta@faisca.test', password: SEED_PASSWORD },
  // Usadas só no fluxo de criação de plano pela psicóloga (api/therapist.spec.ts), com o aviso atual aceito.
  planPatient: { email: 'plano-paciente@faisca.test', password: SEED_PASSWORD },
  planTherapist: { email: 'plano-terapeuta@faisca.test', password: SEED_PASSWORD },
  pdfPatient: { email: 'pdf-ciclo-paciente@faisca.test', password: SEED_PASSWORD },
  pdfTherapist: { email: 'pdf-ciclo-terapeuta@faisca.test', password: SEED_PASSWORD },
  pdfScreenPatient: { email: 'pdf-ciclo-tela@faisca.test', password: SEED_PASSWORD },
  exportPatient: { email: 'copia-paciente@faisca.test', password: SEED_PASSWORD },
  exportProfessional: { email: 'copia-profissional@faisca.test', password: SEED_PASSWORD },
  exportScreenPatient: { email: 'copia-tela@faisca.test', password: SEED_PASSWORD },
  // Usada só no teste de excluir a conta (e2e/account.spec.ts): some durante o teste.
  toDelete: { email: 'excluir@faisca.test', password: SEED_PASSWORD },
  // Usadas só nos testes do Registro de Pensamentos (api/thought-records.spec.ts). Começam sem o
  // aceite da versão atual do aviso de privacidade, como as contas de antes do RPD.
  rpdPatient: { email: 'rpd-paciente@faisca.test', password: SEED_PASSWORD },
  rpdTherapist: { email: 'rpd-terapeuta@faisca.test', password: SEED_PASSWORD },
  // Usadas só nas telas do Registro de Pensamentos (e2e/thought-records.spec.ts), também sem o aceite.
  rpdScreenPatient: { email: 'rpd-tela-paciente@faisca.test', password: SEED_PASSWORD },
  rpdScreenTherapist: { email: 'rpd-tela-terapeuta@faisca.test', password: SEED_PASSWORD },
  // Usadas só nos testes dos Episódios de tensão (api/tension-episodes.spec.ts). Já aceitaram a
  // versão do aviso do RPD, mas não a que cita os episódios (DEC-042).
  tensionPatient: { email: 'tensao-paciente@faisca.test', password: SEED_PASSWORD },
  tensionTherapist: { email: 'tensao-terapeuta@faisca.test', password: SEED_PASSWORD },
  // Usadas só nas telas dos Episódios de tensão (e2e/tension-episodes.spec.ts), também com a versão do RPD.
  tensionScreenPatient: { email: 'tensao-tela-paciente@faisca.test', password: SEED_PASSWORD },
  tensionScreenTherapist: { email: 'tensao-tela-terapeuta@faisca.test', password: SEED_PASSWORD },
  // Usadas só nos testes da agenda (api/appointments.spec.ts). Já aceitaram a versão dos episódios,
  // mas não a que cita a agenda (DEC-045).
  agendaPatient: { email: 'agenda-paciente@faisca.test', password: SEED_PASSWORD },
  agendaTherapist: { email: 'agenda-terapeuta@faisca.test', password: SEED_PASSWORD },
  // Usadas só nos testes da Ação (api/actions.spec.ts). Já aceitaram a versão da agenda, mas não a
  // que cita a Ação (DEC-051).
  actionPatient: { email: 'acao-paciente@faisca.test', password: SEED_PASSWORD },
  actionTherapist: { email: 'acao-terapeuta@faisca.test', password: SEED_PASSWORD },
  // Usada só nas telas da Ação (e2e/actions.spec.ts), também sem o aceite da Ação.
  actionScreenPatient: { email: 'acao-tela@faisca.test', password: SEED_PASSWORD },
  // Usadas só nos testes do perfil (api/profile.spec.ts, DEC-061).
  profilePatient: { email: 'perfil-paciente@faisca.test', password: SEED_PASSWORD },
  profileTherapist: { email: 'perfil-terapeuta@faisca.test', password: SEED_PASSWORD },
  // Usadas só nos testes das fotos da Ação (api/action-photos.spec.ts, DEC-064).
  photosPatient: { email: 'fotos-paciente@faisca.test', password: SEED_PASSWORD },
  photosTherapist: { email: 'fotos-terapeuta@faisca.test', password: SEED_PASSWORD },
  // Usadas só nos testes do mural de avisos (api/notices.spec.ts, DEC-079).
  noticesPatient: { email: 'mural-paciente@faisca.test', password: SEED_PASSWORD },
  noticesTherapist: { email: 'mural-terapeuta@faisca.test', password: SEED_PASSWORD },
  // Usada só no "Sair de todos os aparelhos" (api/sessions.spec.ts, DEC-085): as sessões dela caem.
  sessions: { email: 'sessoes@faisca.test', password: SEED_PASSWORD },
  // Usada só na verificação em duas etapas (api/two-factor.spec.ts, DEC-092).
  twoFactor: { email: 'duas-etapas@faisca.test', password: SEED_PASSWORD },
  // Usada só nos registros de sessão do Consultório (e2e/practice-notes.spec.ts, DEC-193).
  practiceNotes: { email: 'consultorio-psicologa@faisca.test', password: SEED_PASSWORD },
  // Usada só nos lembretes (api/reminders.spec.ts, DEC-089).
  reminders: { email: 'lembretes@faisca.test', password: SEED_PASSWORD },
} as const;
