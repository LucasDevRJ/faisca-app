import type { ThinkingPatternId } from './thinking-patterns';

// Os 30 exemplos inventados do treino "Que pensamento é esse?" (#531, DEC-188; #536, DEC-189), aprovados
// pelo Lucas. Sem temas pesados e sem marcar gênero de quem lê.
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
    also: ['filtro-mental', 'generalizacao'],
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
    also: ['catastrofizacao'],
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
    also: ['rotulo', 'catastrofizacao'],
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
  {
    id: 'vizinho',
    situation: 'Um vizinho passou sem cumprimentar você.',
    thought: '"Fiz algo que o incomodou."',
    main: ['leitura-mental'],
    also: [],
    explanation:
      'O motivo foi dado como certo. Ele pode estar distraído ou não ter visto você.',
    directExplanation:
      'O pensamento afirma o motivo do vizinho sem ele ter dito. Ele pode estar distraído ou não ter visto.',
  },
  {
    id: 'caminhada',
    situation: 'Você ficou um dia sem fazer a caminhada.',
    thought: '"Já que falhei, não adianta continuar."',
    main: ['tudo-ou-nada'],
    also: ['generalizacao'],
    explanation:
      'Um dia sem caminhar virou o fim do plano inteiro.',
    directExplanation:
      'Um único dia sem caminhar foi tratado como o fim de todo o plano.',
  },
  {
    id: 'senha',
    situation: 'Uma senha foi recusada duas vezes.',
    thought: '"Nada funciona para mim."',
    main: ['generalizacao'],
    also: [],
    explanation:
      'Um problema com uma senha virou regra para tudo.',
    directExplanation:
      'Um problema com uma senha virou uma regra sobre todas as coisas ("nada").',
  },
  {
    id: 'dia-onibus',
    situation: 'O dia teve uma conversa boa, um almoço gostoso e um ônibus atrasado.',
    thought: '"Que dia horrível."',
    main: ['filtro-mental'],
    also: ['tudo-ou-nada'],
    explanation:
      'O atraso ocupou o dia todo, e o resto quase sumiu.',
    directExplanation:
      'O pensamento presta atenção só no atraso e ignora a conversa e o almoço.',
  },
  {
    id: 'dor-de-cabeca',
    situation: 'Você sentiu uma dor de cabeça.',
    thought: '"Deve ser algo muito grave."',
    main: ['catastrofizacao'],
    also: [],
    explanation:
      'O pensamento foi direto para a pior causa, entre muitas possíveis.',
    directExplanation:
      'O pensamento imagina a pior causa e acredita nela. Há outras causas possíveis.',
    question: 'Que outras causas são possíveis?',
  },
  {
    id: 'ligacao',
    situation: 'Você precisa fazer uma ligação e sente vergonha.',
    thought: '"Se sinto vergonha, é porque vou passar vergonha."',
    main: ['raciocinio-emocional'],
    also: ['catastrofizacao'],
    explanation:
      'O sentimento virou previsão do que vai acontecer.',
    directExplanation:
      'O pensamento usa a vergonha como prova do que vai acontecer.',
  },
  {
    id: 'prazo-colega',
    situation: 'Um colega não fez a parte dele no prazo.',
    thought: '"Ele tinha que ter feito. É inadmissível."',
    main: ['deveria'],
    also: [],
    explanation:
      'Uma regra rígida sobre o outro aumentou a irritação. O atraso ainda pode ser um problema a conversar.',
    directExplanation:
      'O pensamento usa uma regra rígida ("tinha que") sobre o colega. O atraso pode ser um problema real para conversar.',
    question: 'O que você gostaria de combinar com o colega?',
  },
  {
    id: 'copo',
    situation: 'Você derrubou um copo na mesa.',
    thought: '"Só faço trapalhada."',
    main: ['rotulo'],
    also: ['generalizacao'],
    explanation:
      'Um acidente virou uma descrição sobre quem você é.',
    directExplanation:
      'Um único acidente virou uma descrição sobre a pessoa inteira.',
  },
  {
    id: 'pediu-ajuda',
    situation: 'Você pediu ajuda, e a pessoa disse que hoje não podia.',
    thought: '"Ninguém se importa comigo."',
    main: ['generalizacao'],
    also: ['leitura-mental'],
    explanation:
      'Um "hoje não" virou uma regra sobre todas as pessoas, e também sobre o que elas sentem.',
    directExplanation:
      'Uma única resposta virou uma regra sobre todas as pessoas. O pensamento também supõe o que elas sentem.',
  },
  {
    id: 'descanso',
    situation: 'Você tirou um dia para descansar.',
    thought: '"Eu deveria estar produzindo."',
    main: ['deveria'],
    also: [],
    explanation:
      'Uma regra rígida tratou o descanso como falha.',
    directExplanation:
      'O pensamento usa "deveria" para tratar o descanso como um erro.',
  },
  {
    id: 'manha-desanimo',
    situation: 'Você acordou com desânimo.',
    thought: '"Hoje vai dar tudo errado."',
    main: ['raciocinio-emocional'],
    also: ['catastrofizacao', 'generalizacao'],
    explanation:
      'O humor da manhã virou previsão para o dia inteiro.',
    directExplanation:
      'O pensamento usa o desânimo como prova de que o dia todo será ruim.',
  },
  {
    id: 'elogio',
    situation: 'Alguém elogiou o que você fez.',
    thought: '"Só disse isso por educação."',
    main: ['leitura-mental'],
    also: ['filtro-mental'],
    explanation:
      'A intenção de quem elogiou foi dada como certa, e o elogio ficou de fora.',
    directExplanation:
      'O pensamento afirma a intenção da pessoa sem ela ter dito e descarta o elogio.',
  },
  {
    id: 'mudanca-horario',
    situation: 'Vai haver uma mudança no seu horário de trabalho.',
    thought: '"Preciso entender como isso afeta minha rotina."',
    main: [],
    also: [],
    explanation:
      'Aqui não aparece um padrão forte. É uma necessidade real, com um passo prático.',
    directExplanation:
      'Nenhum padrão forte. É uma necessidade real e existe uma ação possível.',
    question: 'O que você precisa saber primeiro?',
  },
  {
    id: 'viagem',
    situation: 'Uma pessoa querida vai fazer uma viagem longa.',
    thought: '"Vou sentir falta."',
    main: [],
    also: [],
    explanation:
      'Aqui não aparece um padrão forte. A saudade faz sentido e mostra que o vínculo importa.',
    directExplanation:
      'Nenhum padrão forte. Sentir falta de alguém importante é esperado.',
    question: 'Como você gostaria de manter contato?',
  },
  {
    id: 'lugar-novo',
    situation: 'Você vai a um lugar pela primeira vez.',
    thought: '"Vou sair mais cedo, porque não conheço o caminho."',
    main: [],
    also: [],
    explanation:
      'Aqui não aparece um padrão forte. É um cuidado proporcional à situação.',
    directExplanation:
      'Nenhum padrão forte. Sair mais cedo é um cuidado adequado à situação.',
    question: 'O que mais ajudaria você a chegar com calma?',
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
