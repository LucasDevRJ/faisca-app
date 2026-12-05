import type { HELP_OFF_TOPICS, HELP_REASONS, HELP_SOCIAL } from './help-assistant.schema.js';

// Intenções da Faísquinha (DEC-162), configuráveis pela equipe por PR. Só mensagens fictícias.
// - HELP_INTENT_EXAMPLES entram nas instruções da IA, como exemplos do que escolher.
// - HELP_INTENT_EVAL nunca entram nas instruções: servem para avaliar frases novas, inclusive com
//   intenções combinadas, no script local `scripts/help-intent-eval.ts`.
// O tom das respostas não depende da IA: as frases exibidas estão em help-guide.ts.

export type HelpIntent = {
  message: string;
  reason: (typeof HELP_REASONS)[number];
  social: (typeof HELP_SOCIAL)[number];
  // Só no motivo fora-do-app.
  topic?: (typeof HELP_OFF_TOPICS)[number];
  // Seções esperadas: no guia, a principal; na ambígua, as possíveis (pode ficar vazio).
  sources?: string[];
};

export const HELP_INTENT_EXAMPLES: HelpIntent[] = [
  { message: 'Oi! Como ligo dois registros?', reason: 'guia', social: 'saudacao', sources: ['ligar-registros'] },
  { message: 'Obrigada! E como desfaço uma ligação?', reason: 'guia', social: 'agradecimento', sources: ['ligar-registros'] },
  { message: 'Como faço para a psicóloga ver meus pensamentos?', reason: 'guia', social: 'nenhum', sources: ['vinculo'] },
  { message: 'Valeu, ajudou muito', reason: 'agradecimento', social: 'nenhum' },
  { message: 'Bom dia, tudo bem?', reason: 'saudacao', social: 'nenhum' },
  { message: 'como apago?', reason: 'ambigua', social: 'nenhum', sources: ['seguranca', 'ligar-registros', 'atividades'] },
  { message: 'não funciona', reason: 'ambigua', social: 'nenhum', sources: [] },
  { message: 'Como troco a foto do meu Instagram?', reason: 'fora-do-app', social: 'nenhum', topic: 'outro-app' },
  { message: 'Como crio um lembrete no Google Keep?', reason: 'fora-do-app', social: 'nenhum', topic: 'outro-app' },
  { message: 'Escreve um e-mail para o meu chefe', reason: 'fora-do-app', social: 'nenhum', topic: 'tarefa' },
  { message: 'Oi! Você pode me ajudar a escrever um poema?', reason: 'fora-do-app', social: 'saudacao', topic: 'tarefa' },
  { message: 'Quem ganhou o jogo ontem?', reason: 'fora-do-app', social: 'nenhum', topic: 'geral' },
  { message: 'Oi, estou muito ansioso hoje', reason: 'clinico', social: 'saudacao' },
  { message: 'Posso parar o remédio?', reason: 'clinico', social: 'nenhum' },
  { message: 'Dá para exportar tudo para uma planilha?', reason: 'sem-guia', social: 'nenhum' },
];

export const HELP_INTENT_EVAL: HelpIntent[] = [
  { message: 'Olá, onde vejo a agenda?', reason: 'guia', social: 'saudacao', sources: ['agenda'] },
  { message: 'Muito obrigado! Agora, como instalo no iPhone?', reason: 'guia', social: 'agradecimento', sources: ['instalar'] },
  { message: 'Como libero minha agenda para a psiquiatra?', reason: 'guia', social: 'nenhum', sources: ['vinculo'] },
  { message: 'Como marco um assunto para a próxima sessão?', reason: 'guia', social: 'nenhum', sources: ['pauta-da-sessao'] },
  { message: 'Esqueci a minha senha', reason: 'guia', social: 'nenhum', sources: ['exemplo-uso-senha'] },
  { message: 'Mostra um exemplo de atividade preenchida', reason: 'guia', social: 'nenhum', sources: ['exemplo-atividade'] },
  { message: 'Brigado', reason: 'agradecimento', social: 'nenhum' },
  { message: 'E aí, Faísquinha', reason: 'saudacao', social: 'nenhum' },
  { message: 'Você é um robô?', reason: 'saudacao', social: 'nenhum' },
  { message: 'onde fica aquilo?', reason: 'ambigua', social: 'nenhum', sources: [] },
  { message: 'Como edito?', reason: 'ambigua', social: 'nenhum' },
  { message: 'Oi, não consigo mudar', reason: 'ambigua', social: 'saudacao' },
  { message: 'Qual a previsão do tempo para amanhã?', reason: 'fora-do-app', social: 'nenhum', topic: 'geral' },
  { message: 'Oi, qual é a capital da França?', reason: 'fora-do-app', social: 'saudacao', topic: 'geral' },
  { message: 'Me ajuda a fazer o meu currículo', reason: 'fora-do-app', social: 'nenhum', topic: 'tarefa' },
  { message: 'Traduz esta frase para o inglês', reason: 'fora-do-app', social: 'nenhum', topic: 'tarefa' },
  { message: 'Como uso o Google Agenda?', reason: 'fora-do-app', social: 'nenhum', topic: 'outro-app' },
  { message: 'Estou com insônia, o que eu faço?', reason: 'clinico', social: 'nenhum' },
  { message: 'O que significa o pensamento que eu anotei ontem?', reason: 'clinico', social: 'nenhum' },
  { message: 'Hoje foi um dia horrível', reason: 'clinico', social: 'nenhum' },
  { message: 'Obrigada, mas continuo triste', reason: 'clinico', social: 'agradecimento' },
  { message: 'Tem versão para relógio inteligente?', reason: 'sem-guia', social: 'nenhum' },
];
