import type { TipId, TipsState } from './tips-api';

// Catálogo de textos e gatilhos das dicas discretas (DEC-163, issue #153).
// Tom sem cobrança ("Sabia que...", "Se quiser, ...") e versão objetiva para Linguagem direta.

export type TipAudience = 'TODOS' | 'PACIENTE' | 'TERAPEUTA';

export type TipTriggerContext = {
  pathname: string;
  signals: TipsState['signals'];
  isStandalonePwa: boolean;
};

export type TipDefinition = {
  id: TipId;
  audience: TipAudience;
  title: string;
  body: string;
  directTitle: string;
  directBody: string;
  learnMoreTo: string;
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
    learnMoreTo: '/conta/personalizacao',
    isTriggered: ({ pathname }) => pathname === '/conta',
  },
  {
    id: 'search-records',
    audience: 'PACIENTE',
    title: 'Sabia que dá para buscar nos seus registros antigos?',
    body: 'Você pode procurar por palavra ou período sem precisar rolar toda a lista.',
    directTitle: 'Busca nos seus registros',
    directBody: 'É possível pesquisar registros anteriores por palavra ou período.',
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
    learnMoreTo: '/como-funciona#instalar',
    isTriggered: ({ signals, isStandalonePwa }) => !isStandalonePwa && signals.accountAgeDays >= 2,
  },
  {
    id: 'dictation',
    audience: 'PACIENTE',
    title: 'Sabia que dá para ditar em vez de digitar?',
    body: 'Se estiver cansativo escrever, você pode usar o microfone do teclado do celular nos relatos.',
    directTitle: 'Ditar textos nos registros',
    directBody: 'Você pode usar o microfone do teclado do celular para preencher os campos de texto.',
    learnMoreTo: '/como-funciona#ditado',
    isTriggered: ({ signals }) => signals.patientRecordsCount >= 3,
  },
  {
    id: 'about-me',
    audience: 'PACIENTE',
    title: 'Quer contar um pouco sobre você no "Sobre mim"?',
    body: 'Se quiser, você pode preencher o "Sobre mim" em Conta para a profissional conhecer melhor o seu contexto.',
    directTitle: 'Seção "Sobre mim" em Conta',
    directBody: 'Em Conta você pode preencher informações de contexto na seção "Sobre mim".',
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
    learnMoreTo: '/como-funciona#profissionais',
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
