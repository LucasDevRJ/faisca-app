import type { ThinkingPatternId } from './thinking-patterns';

// Os 15 exemplos inventados do treino "Que pensamento é esse?" (#531, DEC-188), aprovados pelo
// Lucas. Sem temas pesados e sem marcar gênero de quem lê.
export type PracticeExample = {
  readonly id: string;
  readonly situation: string;
  readonly thought: string;
  // Padrões principais. Vazio = preocupação que faz sentido (nenhum padrão forte).
  readonly main: readonly ThinkingPatternId[];
  // Outros padrões que também cabem.
  readonly also: readonly ThinkingPatternId[];
  readonly explanation: string;
  readonly directExplanation: string;
  // "Para pensar" próprio do exemplo; sem ele, vale a pergunta do primeiro padrão principal.
  readonly question?: string;
  // Este exemplo vem logo depois de outro, com a mesma situação (contraste do par do chefe).
  readonly after?: string;
};

export const PRACTICE_EXAMPLES: readonly PracticeExample[] = [
  {
    id: 'trabalho-entregue',
    situation: 'Você entregou um trabalho e recebeu um pedido de correção.',
    thought: '"Estraguei tudo. Todo mundo achou péssimo."',
    main: ['tudo-ou-nada', 'leitura-mental'],
    also: ['filtro-mental'],
    explanation:
      'Um pedido de correção virou "estraguei tudo", e o que os outros pensam foi dado como certo. A atenção também ficou só na correção, e o resto do trabalho sumiu.',
    directExplanation:
      'Um pedido de correção virou "estraguei tudo". O pensamento afirma o que os outros acharam, sem eles terem dito. Ele também ignora o resto do trabalho.',
    question: 'Existe algo entre "perfeito" e "péssimo"?',
  },
  {
    id: 'resposta-demorada',
    situation: 'Uma amiga demorou para responder a sua mensagem.',
    thought: '"Ela está chateada comigo."',
    main: ['leitura-mental'],
    also: [],
    explanation:
      'A demora virou certeza sobre o que ela sente. Ela pode estar ocupada, sem bateria ou ainda não ter visto a mensagem.',
    directExplanation:
      'O pensamento afirma o que a amiga sente sem ela ter dito. Existem outros motivos possíveis: ela pode estar ocupada, sem bateria ou não ter visto.',
  },
  {
    id: 'aniversario-esquecido',
    situation: 'Você esqueceu o aniversário de um primo.',
    thought: '"Sou uma pessoa horrível."',
    main: ['rotulo'],
    also: ['tudo-ou-nada'],
    explanation:
      'Um esquecimento virou um rótulo sobre quem você é. E uma pessoa inteira não cabe em "horrível" por causa de um dia.',
    directExplanation:
      'Uma ação (esquecer) virou uma palavra negativa sobre a pessoa inteira. O pensamento também vê só um extremo.',
  },
  {
    id: 'resultado-exame',
    situation: 'O médico pediu um exame para confirmar um resultado.',
    thought: '"Fico com medo do que pode dar."',
    main: [],
    also: [],
    explanation:
      'Aqui não aparece um padrão forte. Ficar com medo quando falta uma informação importante é compreensível: mostra que algo importa para você.',
    directExplanation:
      'Nenhum padrão forte. O medo faz sentido quando falta uma informação importante.',
    question: 'O que ajuda você a esperar o resultado com mais calma?',
  },
  {
    id: 'encontro-cancelado',
    situation: 'Um amigo cancelou um encontro marcado há semanas.',
    thought: '"Todo mundo sempre me dá um bolo."',
    main: ['generalizacao'],
    also: ['tudo-ou-nada'],
    explanation: '"Todo mundo" e "sempre" saíram de uma única vez. Um cancelamento virou uma regra sobre todas as pessoas.',
    directExplanation: 'Um único cancelamento virou uma regra sobre todas as pessoas ("todo mundo", "sempre").',
    question: 'Quantas vezes isso aconteceu de verdade?',
  },
  {
    id: 'apresentacao',
    situation: 'Você vai apresentar um projeto para o time amanhã.',
    thought: '"Vou travar, vão rir de mim e vou perder o emprego."',
    main: ['catastrofizacao'],
    also: ['leitura-mental'],
    explanation:
      'A mente foi direto para o pior final e tratou esse final como o mais provável. Também supôs que as pessoas vão rir.',
    directExplanation:
      'O pensamento imagina o pior resultado e acredita nele. Ele também supõe a reação das pessoas, que vão rir.',
  },
  {
    id: 'coracao-acelerado',
    situation: 'Antes de uma entrevista, seu coração está acelerado.',
    thought: '"Estou com tanto medo que algo vai dar errado."',
    main: ['raciocinio-emocional'],
    also: [],
    explanation:
      'O medo virou prova de que algo ruim vai acontecer. Sentir medo antes de uma entrevista é comum, e não diz como ela vai ser.',
    directExplanation: 'O pensamento usa o medo como prova de que algo vai dar errado. Sentir medo não mostra o resultado.',
  },
  {
    id: 'casa-desarrumada',
    situation: 'Você chegou em casa no fim do dia, com pouca energia, e não arrumou nada.',
    thought: '"Eu deveria dar conta de tudo. Não posso parar."',
    main: ['deveria'],
    also: ['tudo-ou-nada'],
    explanation:
      'Uma regra rígida virou cobrança e deixou pouco espaço para o cansaço. E "dar conta de tudo" é um extremo difícil para qualquer pessoa.',
    directExplanation: 'O pensamento usa uma regra rígida ("deveria", "não posso") para se cobrar. Ele também exige "tudo".',
    question: 'Como eu falaria com um amigo no mesmo dia?',
  },
  {
    id: 'avaliacao-elogios',
    situation: 'Na avaliação, você recebeu cinco elogios e um comentário crítico.',
    thought: '"Só consigo pensar no comentário."',
    main: ['filtro-mental'],
    also: [],
    explanation: 'A atenção ficou presa no que foi negativo, e os cinco elogios passaram quase sem ser vistos.',
    directExplanation: 'O pensamento presta atenção só no comentário negativo e ignora os cinco elogios.',
    question: 'O que mais foi dito, além do comentário?',
  },
  {
    id: 'receita',
    situation: 'Você errou uma receita pela primeira vez.',
    thought: '"Eu nunca vou aprender a cozinhar."',
    main: ['generalizacao'],
    also: ['rotulo'],
    explanation:
      'Um erro, na primeira tentativa, virou "nunca". Também pode aparecer um rótulo escondido, como "não levo jeito".',
    directExplanation: 'Um único erro virou uma regra ("nunca"). O pensamento também pode virar um rótulo ("não levo jeito").',
  },
  {
    id: 'conta-para-pagar',
    situation: 'Você tem uma conta importante para pagar amanhã e ainda precisa organizar o dinheiro.',
    thought: '"Preciso resolver isso hoje."',
    main: [],
    also: [],
    explanation:
      'Aqui não aparece um padrão forte. A preocupação aponta para um problema real e para um passo prático.',
    directExplanation: 'Nenhum padrão forte. A preocupação mostra um problema real e uma ação possível.',
    question: 'O que dá para fazer agora, mesmo que seja pouco?',
  },
  {
    id: 'chefe-tranquilo',
    situation: 'Seu chefe escreveu: "Podemos conversar amanhã?"',
    thought: '"Não sei o motivo, e isso me deixa com um pouco de inquietação."',
    main: [],
    also: [],
    explanation:
      'Aqui não aparece um padrão forte. Falta informação, e a inquietação é compreensível. "Não tenho certeza" também é uma boa resposta.',
    directExplanation: 'Nenhum padrão forte. Falta informação, e a inquietação faz sentido.',
    question: 'O que você sabe de fato até agora?',
  },
  {
    id: 'chefe-demissao',
    situation: 'Seu chefe escreveu: "Podemos conversar amanhã?"',
    thought: '"Vou perder o emprego."',
    main: ['catastrofizacao'],
    also: ['leitura-mental'],
    explanation:
      'Com a mesma mensagem, o pensamento foi direto para o pior final. Também supôs o que o chefe tem em mente.',
    directExplanation: 'A mesma mensagem levou ao pior resultado possível. O pensamento também supõe a intenção do chefe.',
    after: 'chefe-tranquilo',
  },
  {
    id: 'atraso-reuniao',
    situation: 'Você chegou alguns minutos depois da hora marcada em uma reunião.',
    thought: '"Sou uma pessoa desorganizada."',
    main: ['rotulo'],
    also: ['generalizacao'],
    explanation: 'Um atraso virou um rótulo sobre quem você é, e uma vez virou "sou assim".',
    directExplanation: 'Uma ação (um atraso) virou uma palavra negativa sobre a pessoa inteira. Uma vez virou regra.',
  },
  {
    id: 'festa',
    situation: 'Em uma festa, ninguém veio conversar com você logo que chegou.',
    thought: '"Devem achar minha companhia sem graça. Me sinto fora do lugar, então não pertenço aqui."',
    main: ['leitura-mental'],
    also: ['raciocinio-emocional'],
    explanation:
      'O pensamento deu como certo o que os outros acham. E "me sinto fora do lugar" virou "não pertenço".',
    directExplanation:
      'O pensamento afirma o que os outros pensam sem eles terem dito. Ele também usa um sentimento como prova.',
  },
];

// Ordem da visita: sorteada a cada vez, sem repetir. O exemplo com `after` vem colado no seu par.
// `random` é injetável para os testes.
export function shuffleExamples(
  examples: readonly PracticeExample[] = PRACTICE_EXAMPLES,
  random: () => number = Math.random,
): PracticeExample[] {
  const followers = new Map(examples.filter((item) => item.after).map((item) => [item.after as string, item]));
  const units = examples.filter((item) => !item.after).map((item) => {
    const follower = followers.get(item.id);
    return follower ? [item, follower] : [item];
  });
  for (let i = units.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = units[i] as PracticeExample[];
    units[i] = units[j] as PracticeExample[];
    units[j] = swap;
  }
  return units.flat();
}
