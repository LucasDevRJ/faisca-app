#!/usr/bin/env node
// Preenche uma conta de paciente de TESTE com ~6 semanas de registros fictícios, pela API de
// verdade (as mesmas rotas e validações do app). Serve para ver o app "cheio", como a profissional
// vê os pacientes dela.
//
// Quem roda é a dona da conta, no próprio computador: o e-mail e a senha são digitados no terminal
// e não ficam salvos em lugar nenhum. Todo o conteúdo é fictício (regra 5 do AGENTS.md).
//
// Uso (Node 24, sem dependências):
//   node scripts/preencher-conta-teste.mjs            # produção (https://api.minhafaisca.com.br)
//   node scripts/preencher-conta-teste.mjs --weekly   # gera só 1 semana (variada pela data)
//   node scripts/preencher-conta-teste.mjs --dry-run  # só mostra o que seria criado, sem entrar
//   node scripts/preencher-conta-teste.mjs --api http://localhost:3333   # API local
//   node scripts/preencher-conta-teste.mjs --weekly --non-interactive    # CI (lê TEST_PATIENT_EMAIL/PASSWORD)
//
// O que ele NÃO faz: mudar as áreas liberadas, aceitar aviso de privacidade, mexer no vínculo,
// apagar ou editar registros que já existem, nem entrar na conta da profissional.

import { env, stdin, stdout } from 'node:process';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const WEEKLY = args.includes('--weekly');
const NON_INTERACTIVE = args.includes('--non-interactive');
const PRODUCTION_API = 'https://api.minhafaisca.com.br';

// Só a API de produção (https) ou uma API na própria máquina (http): qualquer outro endereço
// encerra antes de pedir o e-mail, para a senha nunca ir para um host errado.
export function resolveApi(argv) {
  const index = argv.indexOf('--api');
  if (index < 0) return PRODUCTION_API;
  let url;
  try {
    url = new URL(argv[index + 1] ?? '');
  } catch {
    throw new Error('Endereço da API inválido.');
  }
  const isLocal = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  const clean = url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;
  if (!clean || (url.origin !== PRODUCTION_API && !isLocal)) {
    throw new Error(`Endereço da API não permitido. Use ${PRODUCTION_API} ou http://localhost:<porta>.`);
  }
  return url.origin;
}

// Definidos no main, depois de conferir o --api.
let API = PRODUCTION_API;
let IS_LOCAL_API = false;
let loggedIn = false;

// Limite da API: 30 gravações por minuto em cada área (DEC-123). O script fica abaixo dele.
const WRITES_PER_MINUTE = 25;
const WEEKS = 6;

// ---------------------------------------------------------------------------------------------
// Datas no fuso do app (America/Sao_Paulo)

function todayInSaoPaulo() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

function addDays(date, days) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function weekday(date) {
  return new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = domingo
}

// ---------------------------------------------------------------------------------------------
// Sorteio repetível: a mesma data gera o mesmo conjunto (o --dry-run mostra o que vai entrar)

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEED = 20261209;
let random = seededRandom(SEED);
const pick = (list) => list[Math.floor(random() * list.length)];
const between = (min, max) => min + Math.floor(random() * (max - min + 1));

// ---------------------------------------------------------------------------------------------
// Conteúdo fictício: vida comum, sem crise, sem nomes reais, em primeira pessoa e sem gênero

const ACTIVITIES = [
  ['Caminhada de 20 minutos no fim da tarde', 'Estava com preguiça, mas voltei mais leve.'],
  ['Preparar um almoço caseiro', 'Fiz arroz, feijão e salada. Gostei de cozinhar com calma.'],
  ['Ler 10 páginas de um livro', 'Li no ônibus. Consegui me concentrar mais do que esperava.'],
  ['Ligar para uma pessoa querida', 'Conversamos uns 15 minutos e rimos bastante.'],
  ['Arrumar a mesa de trabalho', 'Ficou mais fácil começar o dia depois.'],
  ['Alongamento de manhã', 'Só 10 minutos, mas o corpo agradeceu.'],
  ['Regar as plantas da varanda', null],
  ['Ouvir um podcast lavando a louça', 'A louça passou rápido.'],
  ['Responder os e-mails atrasados', 'Era menos coisa do que parecia.'],
  ['Tomar café sem olhar o celular', 'Reparei no gosto do café, coisa rara.'],
  ['Ir à feira', 'Comprei frutas e conversei com o moço da banca.'],
  ['Desenhar por meia hora', 'Saiu torto, mas foi divertido.'],
  ['Organizar as roupas do armário', 'Separei algumas peças para doar.'],
  ['Pedalar no parque', 'Estava cheio, mas o vento ajudou.'],
  ['Assistir a um filme leve', 'Ri em várias partes.'],
  ['Fazer uma receita nova de bolo', 'Passou um pouco do ponto, mas ficou gostoso.'],
  ['Estudar 30 minutos para o curso', 'Entendi a parte que estava travando.'],
  ['Pagar as contas do mês', 'Tirei um peso das costas.'],
  ['Escrever no diário antes de dormir', null],
  ['Tomar sol por 15 minutos', 'Fiquei na janela com um chá.'],
];

const NOT_DONE = [
  'Choveu forte e preferi ficar em casa.',
  'O dia de trabalho se estendeu e não deu tempo.',
  'Acordei com dor de cabeça e descansei.',
  'Esqueci, e tudo bem. Amanhã tento de novo.',
];

const FUTURE_ACTIVITIES = [
  'Caminhada no fim da tarde',
  'Visitar a biblioteca do bairro',
  'Cozinhar algo diferente no fim de semana',
  'Ligar para uma pessoa querida',
  'Arrumar a estante de livros',
  'Ir ao cinema',
  'Alongamento de manhã',
];

const THOUGHTS = [
  {
    situation: 'Mandei uma mensagem para um amigo e ele não respondeu o dia todo.',
    automaticThought: 'Devo ter feito algo errado e ele está chateado comigo.',
    emotions: [['ANSIEDADE', 7], ['TRISTEZA', 4]],
    behavior: 'Fiquei olhando o celular várias vezes e não consegui me concentrar.',
    consequence: 'Passei a tarde com inquietação e dormi mais tarde.',
    alternative: 'Ele pode só estar ocupado. Ontem mesmo conversamos bem, e ele costuma demorar para responder.',
  },
  {
    situation: 'Na reunião, minha ideia não foi comentada por ninguém.',
    automaticThought: 'Minhas ideias nunca são boas o bastante.',
    emotions: [['FRUSTRACAO', 6], ['VERGONHA', 5]],
    behavior: 'Fiquei em silêncio até o fim da reunião.',
    consequence: 'Saí com a sensação de que não deveria ter falado.',
    alternative: 'A pauta estava corrida. Já tive ideias aceitas antes, e posso retomar essa por escrito.',
  },
  {
    situation: 'Acordei tarde e perdi o horário do ônibus.',
    automaticThought: 'O dia já começou estragado.',
    emotions: [['RAIVA', 5], ['ANSIEDADE', 6]],
    behavior: 'Saí correndo sem tomar café.',
    consequence: 'Cheguei com fome e de mau humor.',
    alternative: null,
  },
  {
    situation: 'Vi fotos de colegas viajando nas redes sociais.',
    automaticThought: 'Todo mundo está vivendo mais do que eu.',
    emotions: [['TRISTEZA', 6], ['SOLIDAO', 5]],
    behavior: 'Fiquei rolando a tela por quase uma hora.',
    consequence: 'Fui dormir com desânimo.',
    alternative: 'As redes mostram só os melhores momentos. Eu também tive dias bons nesta semana.',
  },
  {
    situation: 'Recebi um elogio pelo trabalho que entreguei.',
    automaticThought: 'Foi sorte, da próxima vez vão perceber que não sei tanto.',
    emotions: [['ALEGRIA', 4], ['ANSIEDADE', 5]],
    behavior: 'Mudei de assunto rápido.',
    consequence: 'Não consegui aproveitar o momento.',
    alternative: null,
  },
  {
    situation: 'Esqueci o aniversário de uma pessoa da família.',
    automaticThought: 'Sou uma pessoa descuidada.',
    emotions: [['CULPA', 7]],
    behavior: 'Mandei mensagem pedindo desculpas.',
    consequence: 'Ela respondeu com carinho, e senti mais calma.',
    alternative: 'Esquecer uma data não diz quem eu sou. Eu me importo, tanto que pedi desculpas.',
  },
];

const TENSIONS = [
  ['Reunião em que me interromperam duas vezes.', 'Respirei fundo e esperei a minha vez.', 'Consegui terminar o que queria dizer.'],
  ['Fila longa no mercado com pouco tempo.', 'Mexi no celular para me distrair.', 'A tensão passou quando saí de lá.'],
  ['Barulho de obra no vizinho a manhã toda.', 'Coloquei fones com música calma.', 'Ajudou um pouco a me concentrar.'],
  ['Discussão sobre a divisão das tarefas de casa.', 'Pedi uns minutos antes de responder.', 'Voltamos a conversar mais tranquilos.'],
  ['Trânsito parado a caminho de um compromisso.', 'Avisei que ia atrasar.', 'Fiquei mais aliviado depois de avisar.'],
  ['Prazo de entrega antecipado de última hora.', 'Fiz uma lista do que era mais urgente.', 'Entreguei o principal a tempo.'],
];

const MOOD_WORDS = ['tranquilidade', 'cansaço', 'leveza', 'esperança', 'sem energia', 'calma', 'agitação'];

const ACTIONS_PLAN = [
  { offset: 0, name: 'Ouvir um disco inteiro sem celular', category: 'PRAZER', evaluated: true },
  { offset: 2, name: 'Mandar mensagem para um amigo antigo', category: 'CONEXAO' },
  { offset: 4, name: 'Terminar a organização da papelada', category: 'REALIZACAO' },
  { offset: 6, name: 'Passear no parque no domingo de manhã', category: 'PRAZER' },
];

const ACTIONS_POOL = [
  { name: 'Ouvir um disco inteiro sem celular', category: 'PRAZER', observation: 'Foi melhor do que eu esperava.' },
  { name: 'Mandar mensagem para um amigo antigo', category: 'CONEXAO', observation: 'A conversa fluiu super bem.' },
  { name: 'Terminar a organização da papelada', category: 'REALIZACAO', observation: 'Deu um alívio ver tudo em ordem.' },
  { name: 'Passear no parque no domingo de manhã', category: 'PRAZER', observation: 'Voltei com a cabeça mais leve.' },
  { name: 'Preparar um café da manhã caprichado', category: 'PRAZER', observation: 'Comecei o dia sem pressa.' },
  { name: 'Convidar um familiar para tomar um café', category: 'CONEXAO', observation: 'Rimos bastante e matei a saudade.' },
  { name: 'Revisar o orçamento do mês', category: 'REALIZACAO', observation: 'Ficou menos assustador depois de anotar.' },
  { name: 'Caminhar por uma rua nova do bairro', category: 'PRAZER', observation: 'Reparei em lugares que nunca tinha visto.' },
];

const TASKS_POOL = [
  {
    title: 'Anotar três momentos bons do dia',
    description: 'Antes de dormir, registrar três coisas pequenas que trouxeram alívio ou prazer durante a semana.',
    responseStatus: 'RESPONDIDA',
    responseText: 'Consegui anotar em cinco dias. Percebi que os momentos simples, como o café da manhã calmo, fazem diferença.',
  },
  {
    title: 'Testar pausa de respiração antes das reuniões',
    description: 'Fazer três respirações lentas antes de entrar nas reuniões mais tensas do trabalho.',
    responseStatus: 'RESPONDIDA',
    responseText: 'Lembrei de fazer na terça e na quinta. Entrei menos acelerado e consegui ouvir melhor.',
  },
  {
    title: 'Escolher uma atividade prazerosa para o fim de semana',
    description: 'Planejar com antecedência algo leve só para descansar, sem transformar em obrigação.',
    responseStatus: 'NAO_CONSEGUI',
    responseText: 'Acabei deixando para a última hora e fiquei sem energia no sábado. Quero tentar escolher já na quinta.',
  },
  {
    title: 'Observar pensamentos antes de dormir',
    description: 'Quando o sono demorar a chegar, anotar a preocupação principal para retomar no dia seguinte.',
    responseStatus: 'RESPONDIDA',
    responseText: 'Escrever num papel ao lado da cama tirou a sensação de que eu precisava resolver tudo naquela hora.',
  },
  {
    title: 'Reduzir o uso de telas 30 minutos antes de deitar',
    description: 'Trocar o celular por leitura leve ou música calma na última meia hora da noite.',
    responseStatus: 'RESPONDIDA',
    responseText: 'Nos dias em que consegui cumprir, acordei menos cansado no dia seguinte.',
  },
  {
    title: 'Pedir ajuda em uma tarefa prática da semana',
    description: 'Treinar dividir uma demanda pequena com alguém de confiança, em vez de assumir tudo sozinho.',
    responseStatus: 'NAO_CONSEGUI',
    responseText: 'Senti receio de incomodar e acabei fazendo tudo por conta própria. Podemos conversar sobre isso na sessão.',
  },
];

const PLAN = {
  title: 'Retomar a leitura aos poucos',
  questions: ['Quantas páginas li hoje?', 'Como me senti lendo?', 'O que ajudou ou atrapalhou?'],
  entries: [
    ['5 páginas', 'Com distração no começo, depois entrei na história.', 'Ler antes de abrir o celular ajudou.'],
    ['12 páginas', 'Gostei bastante, perdi a noção do tempo.', 'Silêncio em casa.'],
    ['0', 'Não li, estava sem energia.', 'Cheguei tarde do trabalho.'],
    ['8 páginas', 'Tranquilo.', 'Li no ônibus.'],
    ['15 páginas', 'Com vontade de saber o final.', 'Deixei o livro na mesa de cabeceira.'],
  ],
};

const MESSAGES = [
  'Oi! Essa semana foi mais tranquila. Queria falar sobre o sono na próxima sessão.',
  'Também consegui manter as caminhadas, mesmo nos dias corridos.',
];

// ---------------------------------------------------------------------------------------------
// Montagem do que vai ser criado (em ordem de data, misturando os tipos)

function seedForDate(date) {
  return Number(date.replaceAll('-', '')) || SEED;
}

function weekNumber(date) {
  return Math.floor(Date.parse(`${date}T12:00:00Z`) / (7 * 86_400_000));
}

function pickUnique(list, count) {
  const copy = [...list];
  const chosen = [];
  while (chosen.length < count && copy.length > 0) {
    const idx = Math.floor(random() * copy.length);
    chosen.push(copy.splice(idx, 1)[0]);
  }
  return chosen;
}

export function buildPlan(today, { weekly = false } = {}) {
  random = seededRandom(weekly ? seedForDate(today) : SEED);
  const start = addDays(today, weekly ? -6 : -WEEKS * 7);
  const tasks = [];

  for (let date = start; date <= today; date = addDays(date, 1)) {
    const isToday = date === today;
    const count = isToday ? 1 : between(2, 3);
    for (let i = 0; i < count; i += 1) {
      const [name, observation] = pick(ACTIVITIES);
      if (isToday) {
        tasks.push({ area: 'activities', kind: 'activity-planned', date, body: { status: 'PLANEJADA', name, activityDate: date } });
      } else if (random() < 0.12) {
        tasks.push({ area: 'activities', kind: 'activity-not-done', date, body: { status: 'PLANEJADA', name, activityDate: date }, observation: pick(NOT_DONE) });
      } else {
        const wantBefore = between(2, 7);
        tasks.push({
          area: 'activities',
          kind: 'activity-done',
          date,
          body: {
            status: 'CONCLUIDA',
            name,
            activityDate: date,
            wantBefore,
            pleasure: Math.min(10, wantBefore + between(0, 4)),
            achievement: between(4, 9),
            ...(observation && { observation }),
          },
        });
      }
    }
  }

  // Próximos dias: atividades planejadas (6 dias no modo semanal para não sobrepor a semana seguinte).
  const futureDays = weekly ? 6 : 7;
  const futureList = weekly ? pickUnique(FUTURE_ACTIVITIES, futureDays) : FUTURE_ACTIVITIES;
  for (let d = 1; d <= futureDays; d += 1) {
    const date = addDays(today, d);
    tasks.push({ area: 'activities', kind: 'activity-planned', date, body: { status: 'PLANEJADA', name: futureList[d - 1], activityDate: date } });
  }

  // Pensamentos: 2 por semana (segunda e quinta), sem repetir em seguida.
  let thoughtIndex = weekly ? Math.floor(random() * THOUGHTS.length) : 0;
  for (let date = start; date < today; date = addDays(date, 1)) {
    if (weekday(date) !== 1 && weekday(date) !== 4) continue;
    const t = THOUGHTS[thoughtIndex % THOUGHTS.length];
    thoughtIndex += 1;
    const withAlternative = t.alternative !== null;
    tasks.push({
      area: 'thoughtRecords',
      kind: 'thought',
      date,
      body: {
        situationDate: date,
        situation: t.situation,
        automaticThought: t.automaticThought,
        beliefLevel: between(5, 8),
        emotions: t.emotions.map(([emotion, intensity]) => ({
          emotion,
          intensity,
          ...(withAlternative && { intensityAfter: Math.max(0, intensity - between(2, 4)) }),
        })),
        behavior: t.behavior,
        consequence: t.consequence,
        ...(withAlternative && { alternativeExplanation: t.alternative }),
      },
    });
  }

  // Tensão: terça de toda semana e sábado em semanas alternadas.
  let tensionIndex = weekly ? Math.floor(random() * TENSIONS.length) : 0;
  let week = 0;
  for (let date = start; date < today; date = addDays(date, 1)) {
    if (weekday(date) === 0) week += 1;
    const isTuesday = weekday(date) === 2;
    const isAltSaturday = weekday(date) === 6 && (weekly ? weekNumber(today) % 2 === 0 : week % 2 === 0);
    if (!isTuesday && !isAltSaturday) continue;
    const [situation, behavior, consequence] = TENSIONS[tensionIndex % TENSIONS.length];
    tensionIndex += 1;
    tasks.push({
      area: 'tensionEpisodes',
      kind: 'tension',
      date,
      body: {
        episodeDate: date,
        episodeTime: `${String(between(9, 19)).padStart(2, '0')}:${pick(['00', '15', '30', '45'])}`,
        situation,
        tensionLevel: between(4, 8),
        vocalizeUrge: between(3, 8),
        behavior,
        consequence,
      },
    });
  }

  // Sono e humor: os últimos 7 dias (o limite da API), sem sobrescrever o que já existe.
  for (let d = 6; d >= 0; d -= 1) {
    const date = addDays(today, -d);
    tasks.push({
      area: 'sleepMood',
      kind: 'check-in',
      date,
      body: {
        bedTime: pick(['22:45', '23:00', '23:30', '00:15']),
        wakeTime: pick(['06:30', '07:00', '07:15', '08:00']),
        sleepQuality: between(4, 8),
        mood: between(4, 8),
        moodWord: pick(MOOD_WORDS),
      },
    });
  }

  // Ações: de hoje até 6/7 dias à frente (o limite da API); a de hoje já avaliada.
  if (weekly) {
    const offsets = [0, 2, 4, 6];
    const picked = pickUnique(ACTIONS_POOL, offsets.length);
    for (let i = 0; i < picked.length; i += 1) {
      const action = picked[i];
      const date = addDays(today, offsets[i]);
      tasks.push({
        area: 'actions',
        kind: 'action',
        date,
        body: i === 0
          ? { status: 'AVALIADA', actionDate: date, name: action.name, category: action.category, expectation: between(4, 6), pleasure: between(7, 9), achievement: between(6, 8), observation: action.observation }
          : { status: 'PLANEJADA', actionDate: date, name: action.name, category: action.category, expectation: between(4, 7) },
      });
    }
  } else {
    for (const action of ACTIONS_PLAN) {
      const date = addDays(today, action.offset);
      tasks.push({
        area: 'actions',
        kind: 'action',
        date,
        body: action.evaluated
          ? { status: 'AVALIADA', actionDate: date, name: action.name, category: action.category, expectation: 5, pleasure: 8, achievement: 6, observation: 'Foi melhor do que eu esperava.' }
          : { status: 'PLANEJADA', actionDate: date, name: action.name, category: action.category, expectation: between(4, 7) },
      });
    }
  }

  // Tarefas: 2 por semana (1 respondida e 1 pendente); 3 no modo completo (2 respondidas e 1 pendente).
  const taskCount = weekly ? 2 : 3;
  const pickedTasks = pickUnique(TASKS_POOL, taskCount);
  for (let i = 0; i < pickedTasks.length; i += 1) {
    const item = pickedTasks[i];
    const isAnswered = i < taskCount - 1;
    tasks.push({
      area: 'tasks',
      kind: isAnswered ? 'task-answered' : 'task-open',
      date: isAnswered ? addDays(today, -2) : today,
      body: { title: item.title, description: item.description },
      ...(isAnswered && {
        response: { responseStatus: item.responseStatus, responseText: item.responseText },
      }),
    });
  }

  // Plano com registros: no modo semanal, lança 2 entradas na semana (reaproveita plano ativo se existir).
  if (weekly) {
    const pickedEntries = pickUnique(PLAN.entries, 2);
    tasks.push({
      area: 'plans',
      kind: 'plan',
      date: addDays(today, -4),
      body: { title: PLAN.title, questions: PLAN.questions },
      reuseActivePlan: true,
      entries: [
        { entryDate: addDays(today, -4), answers: pickedEntries[0] },
        { entryDate: addDays(today, -1), answers: pickedEntries[1] },
      ],
    });
  } else {
    tasks.push({
      area: 'plans',
      kind: 'plan',
      date: start,
      body: { title: PLAN.title, questions: PLAN.questions },
      entries: PLAN.entries.map((answers, i) => ({ entryDate: addDays(today, -(WEEKS * 7) + 3 + i * 8), answers })),
    });
  }

  if (!weekly) {
    // Agenda semanal: toda quarta às 14h, começando há 6 semanas.
    let firstWednesday = start;
    while (weekday(firstWednesday) !== 3) firstWednesday = addDays(firstWednesday, 1);
    tasks.push({ area: 'appointmentSchedule', kind: 'schedule', date: firstWednesday, body: { startDate: firstWednesday, time: '14:00', frequency: 'SEMANAL' } });

    // Mensagens para a profissional, se a área estiver aceita pelas duas pessoas.
    for (const body of MESSAGES) tasks.push({ area: 'messages', kind: 'message', date: today, body: { topic: 'DUVIDA', body } });
  }

  return tasks.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const KIND_NAMES = {
  'activity-done': 'Atividades concluídas',
  'activity-not-done': 'Atividades não realizadas',
  'activity-planned': 'Atividades planejadas',
  thought: 'Pensamentos',
  tension: 'Episódios de tensão',
  'check-in': 'Sono e humor',
  action: 'Ações',
  'task-answered': 'Tarefas respondidas',
  'task-open': 'Tarefas pendentes',
  plan: 'Plano (com registros)',
  schedule: 'Agenda de consultas',
  message: 'Mensagens',
};

function orderedCounts(counts) {
  return Object.keys(KIND_NAMES).filter((kind) => counts[kind]).map((kind) => [kind, counts[kind]]);
}

function countByKind(tasks) {
  const counts = {};
  for (const task of tasks) counts[task.kind] = (counts[task.kind] ?? 0) + 1;
  return counts;
}

// ---------------------------------------------------------------------------------------------
// Conversa com a API (cookie httpOnly guardado só na memória deste processo)

const cookies = new Map();

async function request(method, path, body) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookies.size > 0) headers.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  // redirect: 'error': um redirecionamento nunca reenvia a senha para outro endereço.
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    redirect: 'error',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const line of res.headers.getSetCookie()) {
    const [pair] = line.split(';');
    const eq = pair.indexOf('=');
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (value === '' || /max-age=0|expires=thu, 01 jan 1970/i.test(line)) cookies.delete(name);
    else cookies.set(name, value);
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: res.status, data, retryAfter: Number(res.headers.get('retry-after')) || null };
}

function errorText(res) {
  const message = res.data?.error?.message ?? res.data?.message;
  const issues = (res.data?.error?.issues ?? []).map((i) => `${(i.path ?? []).join('.')}: ${i.message}`).join('; ');
  if (!message) return `HTTP ${res.status}`;
  return issues ? `${res.status} ${message} (${issues})` : `${res.status} ${message}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Janela deslizante por área: no máximo WRITES_PER_MINUTE gravações em 60 s.
const writesByArea = new Map();
async function paced(area, fn) {
  const list = writesByArea.get(area) ?? [];
  const now = Date.now();
  while (list.length > 0 && now - list[0] > 60_000) list.shift();
  if (list.length >= WRITES_PER_MINUTE) await sleep(60_000 - (now - list[0]) + 200);
  list.push(Date.now());
  writesByArea.set(area, list);
  let res = await fn();
  // 429: espera o que a API pedir e tenta uma vez só.
  if (res.status === 429) {
    await sleep(((res.retryAfter ?? 60) + 1) * 1000);
    res = await fn();
  }
  return res;
}

// ---------------------------------------------------------------------------------------------
// Terminal (sem readline: um leitor só, em modo raw, para a senha nunca ecoar nem ir para histórico)

// Entrada redirecionada (sem terminal) só com a API local, para testar o script: em produção a
// senha é sempre digitada, escondida, num terminal de verdade.
let pipedLines = null;
async function nextPipedLine() {
  if (pipedLines === null) {
    if (!IS_LOCAL_API) throw new Error('Rode o script num terminal de verdade, para a senha ficar escondida.');
    let text = '';
    for await (const chunk of stdin) text += chunk;
    pipedLines = text.split(/\r?\n/);
  }
  return (pipedLines.shift() ?? '').trim();
}

async function prompt(question, { hidden = false } = {}) {
  if (!stdin.isTTY) {
    stdout.write(`${question}\n`);
    return nextPipedLine();
  }
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          finish();
          resolve(value.trim());
          return;
        }
        if (char === '\u0003') {
          finish();
          reject(new Error('Cancelado.'));
          return;
        }
        if (char === '\u007f' || char === '\b') {
          if (value.length > 0 && !hidden) stdout.write('\b \b');
          value = value.slice(0, -1);
        } else if (char >= ' ') {
          value += char;
          if (!hidden) stdout.write(char);
        }
      }
    };
    stdin.on('data', onData);
  });
}

// ---------------------------------------------------------------------------------------------
// Execução

export function resolveCredentials(source = env) {
  const email = (source.TEST_PATIENT_EMAIL ?? '').trim();
  const password = source.TEST_PATIENT_PASSWORD ?? '';
  if (!email || !password) {
    throw new Error('Defina TEST_PATIENT_EMAIL e TEST_PATIENT_PASSWORD para rodar com --non-interactive.');
  }
  return { email, password };
}

async function login() {
  const { email, password } = NON_INTERACTIVE
    ? resolveCredentials()
    : {
        email: await prompt('E-mail da conta de paciente de TESTE: '),
        password: await prompt('Senha (não aparece enquanto digita): ', { hidden: true }),
      };
  let res = await request('POST', '/auth/login', { email, password });
  if (res.status === 200 && res.data?.twoFactor) {
    if (NON_INTERACTIVE) {
      throw new Error('Esta conta exige 2FA; no modo --non-interactive use uma conta de teste sem 2FA.');
    }
    const methods = res.data.twoFactor.methods ?? [];
    let via = methods.includes('TOTP') ? 'TOTP' : 'EMAIL';
    if (via === 'EMAIL') {
      const sent = await request('POST', '/auth/2fa/login/email', {});
      if (sent.status >= 400) throw new Error(`Não deu para enviar o código por e-mail: ${errorText(sent)}`);
      console.log('Enviamos um código para o e-mail da conta.');
    }
    const otp = await prompt(via === 'TOTP' ? 'Código do app autenticador: ' : 'Código recebido por e-mail: ');
    res = await request('POST', '/auth/2fa/login/verify', { via, otp });
  }
  if (res.status !== 200 || !res.data?.user) throw new Error(`Não deu para entrar: ${errorText(res)}`);
  return res.data.user;
}

async function existingCounts(today) {
  const from = addDays(today, -41);
  const [activities, thoughts, tensions, plans] = await Promise.all([
    request('GET', `/activities?from=${from}&to=${today}`),
    request('GET', `/thought-records?from=${from}&to=${today}`),
    request('GET', `/tension-episodes?from=${from}&to=${today}`),
    request('GET', '/plans'),
  ]);
  return {
    activities: activities.data?.activities?.length ?? 0,
    thoughts: thoughts.data?.thoughtRecords?.length ?? 0,
    tensions: tensions.data?.tensionEpisodes?.length ?? 0,
    plans: plans.data?.plans?.length ?? 0,
  };
}

async function run(task, ctx) {
  switch (task.kind) {
    case 'activity-done':
    case 'activity-planned':
      return paced(task.area, () => request('POST', '/activities', task.body));
    case 'activity-not-done': {
      const created = await paced(task.area, () => request('POST', '/activities', task.body));
      if (created.status !== 201) return created;
      return paced(task.area, () => request('POST', `/activities/${created.data.activity.id}/not-done`, { observation: task.observation }));
    }
    case 'thought':
      return paced(task.area, () => request('POST', '/thought-records', task.body));
    case 'tension':
      return paced(task.area, () => request('POST', '/tension-episodes', task.body));
    case 'check-in':
      if (ctx.checkInDates.has(task.date)) return { status: 0, skipped: 'já havia registro neste dia' };
      return paced(task.area, () => request('PUT', `/daily-check-ins/${task.date}`, task.body));
    case 'action':
      return paced(task.area, () => request('POST', '/actions', task.body));
    case 'task-open':
      return paced(task.area, () => request('POST', '/tasks', task.body));
    case 'task-answered': {
      const created = await paced(task.area, () => request('POST', '/tasks', task.body));
      if (created.status !== 201) return created;
      return paced(task.area, () => request('PUT', `/tasks/${created.data.task.id}/response`, task.response));
    }
    case 'plan': {
      let planId = task.reuseActivePlan ? ctx.activePlanId : null;
      let result = null;
      if (!planId) {
        const created = await paced(task.area, () => request('POST', '/plans', task.body));
        if (created.status !== 201) return created;
        planId = created.data.plan.id;
        result = created;
      }
      for (const entry of task.entries) {
        const res = await paced(task.area, () => request('POST', `/plans/${planId}/entries`, entry));
        if (res.status !== 201) return res;
        result = res;
      }
      return result ?? { status: 200 };
    }
    case 'schedule':
      if (ctx.hasSchedule) return { status: 0, skipped: 'a conta já tem agenda de consultas' };
      return paced(task.area, () => request('PUT', '/appointments/schedule', task.body));
    case 'message':
      if (!ctx.conversationId) return { status: 0, skipped: 'mensagens não disponíveis neste vínculo' };
      return paced(task.area, () => request('POST', `/messages/${ctx.conversationId}`, task.body));
    default:
      throw new Error(`Tipo desconhecido: ${task.kind}`);
  }
}

async function main() {
  API = resolveApi(args);
  IS_LOCAL_API = API !== PRODUCTION_API;
  const today = todayInSaoPaulo();
  const tasks = buildPlan(today, { weekly: WEEKLY });
  const planned = countByKind(tasks);

  console.log(`\nFaísca: preencher conta de TESTE${WEEKLY ? ' (semanal)' : ''} (${API})`);
  console.log(`Período: ${addDays(today, WEEKLY ? -6 : -WEEKS * 7)} até ${addDays(today, WEEKLY ? 6 : 7)}\n`);
  for (const [kind, count] of orderedCounts(planned)) console.log(`  ${KIND_NAMES[kind]}: ${count}`);

  if (DRY_RUN) {
    console.log('\n--dry-run: nada foi enviado. Exemplos:');
    for (const [kind] of orderedCounts(planned)) console.log(`\n[${KIND_NAMES[kind]}]`, JSON.stringify(tasks.find((t) => t.kind === kind).body, null, 2));
    return;
  }

  // Ctrl+C no meio da gravação: encerra a sessão antes de sair, para ela não ficar aberta.
  process.once('SIGINT', async () => {
    console.log('\nInterrompido. Encerrando a sessão...');
    if (loggedIn) await request('POST', '/auth/logout').catch(() => {});
    process.exit(130);
  });

  try {
    const user = await login();
    loggedIn = true;
    if (!user.profiles?.patient) throw new Error('Esta conta não tem perfil de paciente. Nada foi gravado.');

    const [link, checkIns, agenda, conversations, plansRes, existing] = await Promise.all([
      request('GET', '/link'),
      request('GET', `/daily-check-ins?from=${addDays(today, -6)}&to=${today}`),
      request('GET', '/appointments'),
      request('GET', '/messages'),
      request('GET', '/plans'),
      NON_INTERACTIVE ? Promise.resolve(null) : existingCounts(today),
    ]);

    if (!NON_INTERACTIVE) {
      console.log(`\nConta: ${user.name}`);
      const links = link.data?.links ?? [];
      if (links.length === 0) console.log('Vínculo: nenhum (os registros ficam só na conta do paciente).');
      for (const l of links) {
        const kind = l.kind === 'PSIQUIATRIA' ? 'psiquiatra' : 'psicóloga';
        console.log(`Vínculo com ${l.therapist.name} (${kind}). Áreas liberadas: ${l.sharedAreas.length ? l.sharedAreas.join(', ') : 'nenhuma'}`);
      }
      console.log(`Já existem nas últimas 6 semanas: ${existing.activities} atividades, ${existing.thoughts} pensamentos, ${existing.tensions} episódios de tensão, ${existing.plans} planos.`);
      if (existing.activities + existing.thoughts + existing.tensions > 0) {
        console.log('Atenção: rodar de novo DUPLICA os registros (nada é apagado).');
      }
      console.log('\nConfira: os registros novos aparecem para a profissional nas áreas liberadas, e ela pode receber avisos.');
      console.log('Use só com uma conta de TESTE vinculada a uma conta profissional de TESTE.');

      const answer = await prompt('\nDigite "sim" para cadastrar: ');
      if (answer.toLowerCase() !== 'sim') {
        console.log('Tudo bem, nada foi gravado.');
        return;
      }
    }

    const activePlans = (plansRes.data?.plans ?? []).filter((p) => !p.archived);
    const matchingPlan = activePlans.find(
      (p) => p.title === PLAN.title && Array.isArray(p.questions) && p.questions.length === PLAN.questions.length,
    );

    const ctx = {
      checkInDates: new Set((checkIns.data?.checkIns ?? []).map((c) => c.date)),
      hasSchedule: Boolean(agenda.data?.schedule),
      conversationId: (Array.isArray(conversations.data) ? conversations.data : []).find((c) => c.available)?.id ?? null,
      activePlanId: matchingPlan?.id ?? null,
    };

    const done = {};
    const skipped = [];
    const failed = [];
    const blockedAreas = new Map();
    const started = Date.now();
    let index = 0;

    for (const task of tasks) {
      index += 1;
      if (blockedAreas.has(task.area)) {
        skipped.push(`${KIND_NAMES[task.kind]} (${task.date}): ${blockedAreas.get(task.area)}`);
        continue;
      }
      const res = await run(task, ctx);
      if (res.skipped) {
        skipped.push(`${KIND_NAMES[task.kind]} (${task.date}): ${res.skipped}`);
      } else if (res.status >= 200 && res.status < 300) {
        done[task.kind] = (done[task.kind] ?? 0) + 1;
      } else if (res.status === 401) {
        throw new Error('A sessão caiu (401). Rode de novo mais tarde.');
      } else if (res.status === 403) {
        // Aviso de privacidade não aceito nesta área, ou área sem acesso: não insiste.
        blockedAreas.set(task.area, errorText(res));
        failed.push(`${KIND_NAMES[task.kind]} (${task.date}): ${errorText(res)}`);
      } else {
        failed.push(`${KIND_NAMES[task.kind]} (${task.date}): ${errorText(res)}`);
      }
      if (!NON_INTERACTIVE && (index % 10 === 0 || index === tasks.length)) {
        const minutes = ((Date.now() - started) / 60_000).toFixed(1);
        stdout.write(`\r  ${index}/${tasks.length} (${minutes} min)   `);
      }
    }

    console.log('\n\nResumo:');
    for (const [kind, count] of orderedCounts(planned)) console.log(`  ${KIND_NAMES[kind]}: ${done[kind] ?? 0} de ${count}`);
    if (skipped.length) {
      console.log('\nPulados:');
      for (const line of [...new Set(skipped)]) console.log(`  - ${line}`);
    }
    if (failed.length) {
      console.log('\nNão entraram:');
      for (const line of failed) console.log(`  - ${line}`);
      if (NON_INTERACTIVE && Object.values(done).reduce((a, b) => a + b, 0) === 0) {
        process.exitCode = 1;
      }
    }
  } finally {
    if (loggedIn) await request('POST', '/auth/logout');
    loggedIn = false;
  }
}

// Só roda quando chamado pelo terminal; o teste importa o buildPlan sem entrar em nada.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`\n${error.message}`);
    process.exitCode = 1;
  });
}
