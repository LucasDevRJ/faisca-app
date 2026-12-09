import type { TipId, TipsState } from './tips-api';

// Catálogo de textos e gatilhos das dicas discretas (DEC-163, issue #153).
// Tom sem cobrança ("Sabia que...", "Se quiser, ...") e versão objetiva para Linguagem direta.

export type TipAudience = 'TODOS' | 'PACIENTE' | 'TERAPEUTA';

export type TipTriggerContext = {
  pathname: string;
  signals: TipsState['signals'];
  isStandalonePwa: boolean;
};

export type TipAction = {
  label: string;
  to: string;
};

export type TipDefinition = {
  id: TipId;
  audience: TipAudience;
  title: string;
  body: string;
  directTitle: string;
  directBody: string;
  toggleLabel: string;
  steps: ReadonlyArray<string>;
  directSteps: ReadonlyArray<string>;
  action?: TipAction;
  learnMoreTo: string;
  learnMoreLabel?: string;
  isTriggered: (ctx: TipTriggerContext) => boolean;
};

export const TIP_CATALOG: ReadonlyArray<TipDefinition> = [
  {
    id: 'account-appearance',
    audience: 'TODOS',
    title: 'Você pode deixar o Faísca com a sua cara',
    body: 'Aqui em Conta dá para mudar as cores e ligar ajustes que deixam a leitura mais confortável.',
    directTitle: 'Cores e leitura em Conta',
    directBody: 'Em Conta você pode escolher a paleta de cores e ativar ajustes de acessibilidade.',
    toggleLabel: 'Como personalizar',
    steps: [
      'Toque em Personalização (no topo de Conta) para escolher a paleta de cores e o tema claro ou escuro.',
      'Em Acessibilidade, você pode ligar a Linguagem direta, ajustar o tamanho da letra e o movimento.',
      'As escolhas são salvas na hora na sua conta.',
    ],
    directSteps: [
      'Acesse Conta → Personalização para escolher paleta de cores e tema.',
      'Acesse Conta → Acessibilidade para ajustar texto, linguagem direta e movimento.',
      'As alterações são salvas automaticamente.',
    ],
    action: { label: 'Ir para Personalização', to: '/conta/personalizacao' },
    learnMoreTo: '/conta/acessibilidade',
    learnMoreLabel: 'Abrir Acessibilidade',
    isTriggered: ({ pathname }) => pathname === '/conta',
  },
  {
    id: 'search-records',
    audience: 'PACIENTE',
    title: 'Sabia que dá para buscar nos seus registros antigos?',
    body: 'Você pode procurar por palavra ou período sem precisar rolar toda a lista.',
    directTitle: 'Busca nos seus registros',
    directBody: 'É possível pesquisar registros anteriores por palavra ou período.',
    toggleLabel: 'Como buscar',
    steps: [
      'Abra a aba Buscar no menu de registros.',
      'Digite uma palavra que lembre ou escolha um período e o tipo de registro.',
      'Toque em um resultado para abrir o registro completo.',
    ],
    directSteps: [
      'Abra a aba Buscar.',
      'Informe uma palavra-chave, período ou filtro de área.',
      'Selecione um resultado para abrir o registro.',
    ],
    action: { label: 'Abrir Busca', to: '/buscar' },
    learnMoreTo: '/como-funciona#buscar-registros',
    isTriggered: ({ signals }) => signals.patientRecordsCount >= 5,
  },
  {
    id: 'install-pwa',
    audience: 'TODOS',
    title: 'Você pode instalar o Faísca no celular',
    body: 'Se quiser, dá para adicionar o Faísca à tela inicial e abrir como um app.',
    directTitle: 'Instalar o Faísca no celular',
    directBody: 'Você pode adicionar o Faísca à tela inicial do celular para abrir como aplicativo.',
    toggleLabel: 'Como instalar',
    steps: [
      'No Android (Chrome): toque no menu ⋮ e escolha "Instalar app" ou "Adicionar à tela inicial".',
      'No iPhone (Safari): toque em Compartilhar e escolha "Adicionar à Tela de Início".',
      'Confirme para criar o ícone do Faísca na tela inicial do aparelho.',
    ],
    directSteps: [
      'Android (Chrome): menu ⋮ → "Instalar app" ou "Adicionar à tela inicial".',
      'iPhone (Safari): Compartilhar → "Adicionar à Tela de Início".',
      'Confirme para criar o atalho.',
    ],
    learnMoreTo: '/como-funciona#instalar',
    learnMoreLabel: 'Abrir guia de instalação',
    isTriggered: ({ signals, isStandalonePwa }) => !isStandalonePwa && signals.accountAgeDays >= 2,
  },
  {
    id: 'dictation',
    audience: 'PACIENTE',
    title: 'Sabia que dá para ditar em vez de digitar?',
    body: 'Se estiver cansativo escrever, você pode usar o microfone do teclado do celular nos relatos.',
    directTitle: 'Ditar textos nos registros',
    directBody: 'Você pode usar o microfone do teclado do celular para preencher os campos de texto.',
    toggleLabel: 'Como usar',
    steps: [
      'Abra qualquer campo de texto no celular, como observações ou pensamentos.',
      'Toque no ícone de microfone no teclado do aparelho e fale naturalmente.',
      'Revise o texto antes de salvar — o Faísca recebe só o texto, sem gravar áudio.',
    ],
    directSteps: [
      'Abra um campo de texto no celular.',
      'Toque no microfone do teclado do aparelho para ditar.',
      'Revise o texto antes de salvar. O áudio não é gravado pelo app.',
    ],
    learnMoreTo: '/como-funciona#ditado',
    learnMoreLabel: 'Ver guia de ditado',
    isTriggered: ({ signals }) => signals.patientRecordsCount >= 3,
  },
  {
    id: 'about-me',
    audience: 'PACIENTE',
    title: 'Quer contar um pouco sobre você no "Sobre mim"?',
    body: 'Se quiser, você pode preencher o "Sobre mim" em Conta para a profissional conhecer melhor o seu contexto.',
    directTitle: 'Seção "Sobre mim" em Conta',
    directBody: 'Em Conta você pode preencher informações de contexto na seção "Sobre mim".',
    toggleLabel: 'Como preencher',
    steps: [
      'Abra Conta e role até a seção "Sobre mim".',
      'Preencha apenas o que fizer sentido para você — nenhum campo é obrigatório.',
      'Se quiser que sua profissional leia, libere a área "Sobre mim" no vínculo.',
    ],
    directSteps: [
      'Acesse Conta → Sobre mim.',
      'Preencha os campos opcionais desejados e salve.',
      'Para compartilhar com a profissional, libere a área "Sobre mim" no vínculo.',
    ],
    action: { label: 'Abrir Sobre mim', to: '/conta#sobre-mim' },
    learnMoreTo: '/como-funciona#sobre-mim',
    isTriggered: ({ signals }) => signals.accountAgeDays >= 4 && !signals.hasAboutMe,
  },
  {
    id: 'security-2fa',
    audience: 'TODOS',
    title: 'Sua conta pode ter uma camada extra de proteção',
    body: 'Em Conta você pode ativar a verificação em duas etapas e sair de todos os aparelhos quando precisar.',
    directTitle: 'Verificação em duas etapas',
    directBody: 'Em Conta você pode ativar a verificação em duas etapas e encerrar sessões abertas.',
    toggleLabel: 'Como ativar',
    steps: [
      'Abra Conta e role até a seção Segurança.',
      'Em Verificação em duas etapas, escolha código por e-mail ou por aplicativo autenticador.',
      'Conclua a confirmação na tela e guarde os códigos de recuperação em um lugar seguro.',
    ],
    directSteps: [
      'Acesse Conta → Segurança.',
      'Em Verificação em duas etapas, escolha e-mail ou aplicativo autenticador.',
      'Conclua a confirmação e salve os códigos de recuperação.',
    ],
    action: { label: 'Ir para Segurança', to: '/conta#seguranca' },
    learnMoreTo: '/como-funciona#seguranca',
    isTriggered: ({ signals }) => signals.accountAgeDays >= 6 && !signals.has2fa,
  },
  {
    id: 'therapist-workflow',
    audience: 'TERAPEUTA',
    title: 'Sabia que dá para ver o que ainda falta ler?',
    body: 'Em cada paciente você encontra o que ainda não foi lido e o resumo do período para preparar a consulta.',
    directTitle: 'Marcas de leitura e resumo do período',
    directBody: 'Na página de cada paciente há a lista do que falta ler e o resumo do período.',
    toggleLabel: 'Como usar',
    steps: [
      'Toque no nome de uma pessoa vinculada na lista abaixo.',
      'Use a seção "Para ler" para ver o que ainda não foi marcado como lido e as prioridades da sessão.',
      'Consulte o resumo do período para preparar a próxima conversa.',
    ],
    directSteps: [
      'Selecione um paciente vinculado na lista.',
      'Consulte a seção "Para ler" para registros não lidos e prioridades.',
      'Use o resumo do período para acompanhar o intervalo entre consultas.',
    ],
    learnMoreTo: '/como-funciona#profissionais',
    learnMoreLabel: 'Ver guia para profissionais',
    isTriggered: ({ pathname, signals }) => pathname === '/pacientes' && signals.accountAgeDays >= 1,
  },
];

function isForProfiles(audience: TipAudience, profiles: { patient: boolean; therapist: boolean }): boolean {
  if (audience === 'PACIENTE') return profiles.patient;
  if (audience === 'TERAPEUTA') return profiles.therapist;
  return true;
}

export function selectEligibleTip(
  state: TipsState,
  profiles: { patient: boolean; therapist: boolean },
  ctx: TipTriggerContext,
): TipDefinition | null {
  if (state.disabled || state.seenToday) return null;
  const seen = new Set(state.seenTips);
  for (const tip of TIP_CATALOG) {
    if (seen.has(tip.id)) continue;
    if (!isForProfiles(tip.audience, profiles)) continue;
    if (tip.isTriggered(ctx)) return tip;
  }
  return null;
}
