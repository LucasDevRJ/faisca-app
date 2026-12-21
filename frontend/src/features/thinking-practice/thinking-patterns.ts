// Treino "Que pensamento é esse?" (#531, DEC-188): conteúdo educativo, fixo no front.
// Nada daqui vai para a API nem fica guardado no aparelho. Textos aprovados pelo Lucas a partir de
// fontes da TCC (Beck; Burns; Centre for Clinical Interventions; NHS), escritos com palavras próprias.

export type ThinkingPatternId =
  | 'tudo-ou-nada'
  | 'generalizacao'
  | 'filtro-mental'
  | 'leitura-mental'
  | 'catastrofizacao'
  | 'raciocinio-emocional'
  | 'deveria'
  | 'rotulo';

export type ThinkingPattern = {
  readonly id: ThinkingPatternId;
  readonly name: string;
  // Tom padrão do app.
  readonly explanation: string;
  // Linguagem direta (DEC-076): literal e objetiva.
  readonly directExplanation: string;
  // "Para pensar": sempre uma pergunta, nunca uma ordem.
  readonly question: string;
};

export const THINKING_PATTERNS: readonly ThinkingPattern[] = [
  {
    id: 'tudo-ou-nada',
    name: 'Tudo ou nada',
    explanation:
      'Quando a gente vê as coisas só em dois extremos (perfeito ou fracasso, sempre ou nunca) e esquece tudo o que existe no meio.',
    directExplanation: 'Ver uma situação só como totalmente boa ou totalmente ruim, sem meio-termo.',
    question: 'Existe alguma coisa entre esses dois extremos?',
  },
  {
    id: 'generalizacao',
    name: 'Generalização',
    explanation:
      'Quando uma coisa que aconteceu uma vez vira regra para tudo: "nunca dá certo", "sempre acontece comigo".',
    directExplanation: 'Tirar uma regra geral a partir de um único acontecimento.',
    question: 'Isso aconteceu sempre, ou desta vez?',
  },
  {
    id: 'filtro-mental',
    name: 'Filtro mental',
    explanation: 'Quando a atenção fica presa no que deu errado, e o que deu certo passa quase sem ser visto.',
    directExplanation: 'Prestar atenção só no lado negativo e ignorar o positivo.',
    question: 'O que mais aconteceu, além disso?',
  },
  {
    id: 'leitura-mental',
    name: 'Leitura mental',
    explanation:
      'Quando a gente tem certeza do que o outro está pensando, quase sempre algo ruim sobre nós, sem que ele tenha dito.',
    directExplanation: 'Achar que sabe o que outra pessoa pensa, sem ela ter dito.',
    question: 'Que outras coisas essa pessoa poderia estar pensando?',
  },
  {
    id: 'catastrofizacao',
    name: 'Catastrofização',
    explanation: 'Quando a mente pula para o pior final possível e trata esse final como o mais provável.',
    directExplanation: 'Imaginar o pior resultado e acreditar que ele vai acontecer.',
    question: 'Qual é o resultado mais provável? E, se o pior acontecer, como eu lidaria?',
  },
  {
    id: 'raciocinio-emocional',
    name: 'Raciocínio emocional',
    explanation:
      'Quando sentir algo vira prova de que é verdade: "estou com medo, então é perigoso"; "me sinto um fracasso, então sou".',
    directExplanation: 'Usar o que sente como prova de que algo é verdade.',
    question: 'O que os fatos mostram, além do que estou sentindo?',
  },
  {
    id: 'deveria',
    name: '"Deveria"',
    explanation:
      'Quando regras rígidas ("eu deveria", "eu tenho que", "ele não podia") viram cobrança e deixam pouco espaço para ser humano.',
    directExplanation: 'Usar regras rígidas como "deveria" e "tenho que" para cobrar a si ou os outros.',
    question: 'Como eu falaria com um amigo na mesma situação?',
  },
  {
    id: 'rotulo',
    name: 'Rótulo',
    explanation:
      'Quando um erro ou um momento difícil vira um rótulo sobre quem a pessoa é: "sou um fracasso", "sou incapaz".',
    directExplanation: 'Descrever a pessoa inteira com uma palavra negativa por causa de uma ação.',
    question: 'O que eu fiz é diferente de quem eu sou?',
  },
];

export function patternById(id: ThinkingPatternId): ThinkingPattern {
  const pattern = THINKING_PATTERNS.find((item) => item.id === id);
  if (!pattern) throw new Error(`Padrão desconhecido: ${id}`);
  return pattern;
}

// Fontes citadas no próprio treino.
export const PRACTICE_SOURCES: readonly string[] = [
  'Judith S. Beck, Terapia Cognitivo-Comportamental: teoria e prática',
  'David D. Burns, Feeling Good (lista de distorções cognitivas)',
  'Centre for Clinical Interventions (CCI), ficha sobre estilos de pensamento',
  'NHS Every Mind Matters, registro de pensamentos',
];
