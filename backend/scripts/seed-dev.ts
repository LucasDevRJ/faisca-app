// Contas fictícias para testar o vínculo e a visão da terapeuta no navegador, sem precisar de
// um segundo e-mail de verdade (DEC-032, DEC-033). Só roda em desenvolvimento.
// Uso: npm run db:seed-dev (com a API de dev configurada no .env).
//
// - terapeuta.dev@faisca.test: terapeuta, com marcas de leitura fictícias na paciente dev (DEC-058)
//   e dois avisos no mural (DEC-079);
// - paciente.dev@faisca.test: paciente vinculada à terapeuta dev, com ~3 semanas de atividades,
//   Registros de Pensamentos (com e sem explicação alternativa, um deles ainda aberto para
//   adicionar até a próxima consulta; DEC-054), Episódios de tensão (um deles no dia da última consulta, para aparecer
//   no gráfico) e consultas fictícias em volta de hoje (última há 7 dias, próxima daqui a 3);
// - aviso-antigo.dev@faisca.test: paciente que só aceitou o aviso de privacidade de antes do RPD,
//   para testar o pedido do novo aceite no Registro de Pensamentos (DEC-039);
// - aviso-rpd.dev@faisca.test: paciente que aceitou a versão do RPD, mas não a dos episódios, para
//   testar o aceite por área (DEC-042): o RPD aberto e a Tensão pedindo o aceite.
// Perfil (DEC-061): a terapeuta dev tem foto fictícia; a paciente dev tem nome completo e fica sem foto.
// Fotos da Ação (DEC-064): a ação avaliada mais recente da paciente dev tem três fotos fictícias.
// As duas primeiras já aceitaram a versão atual do aviso.
// Rodar de novo recria os registros da paciente dev (as datas acompanham o dia de hoje).

import sharp from 'sharp';
import type { ActivityStatus, Emotion } from '../src/generated/prisma/client.js';
import { processImage } from '../src/lib/images.js';
import { processPhoto } from '../src/lib/photos.js';
import { createLinkData } from '../src/lib/record-external-links.js';
import { toAvatarImage } from '../src/modules/profile/profile.service.js';

// Dados fictícios (regra 5). A senha é pública de propósito: as contas só existem no banco local.
const PASSWORD = 'senha-ficticia-123';
const DEV_THERAPIST = { name: 'Terapeuta Dev (fictícia)', email: 'terapeuta.dev@faisca.test' };
const DEV_PATIENT = { name: 'Paciente Dev (fictícia)', email: 'paciente.dev@faisca.test' };
const DEV_OLD_PRIVACY = { name: 'Aviso Antigo Dev (fictícia)', email: 'aviso-antigo.dev@faisca.test' };
const DEV_RPD_PRIVACY = { name: 'Aviso RPD Dev (fictícia)', email: 'aviso-rpd.dev@faisca.test' };
// Versão do aviso de antes do Registro de Pensamentos.
const OLD_PRIVACY_VERSION = '2026-10';
// Versão do aviso do RPD, de antes dos Episódios de tensão.
const RPD_PRIVACY_VERSION = '2026-10.2';

// Registros de Pensamentos fictícios: [dias a partir de hoje, situação, pensamento, crença,
// emoções, comportamento, consequência].
const THOUGHT_RECORDS: [number, string, string, number, [string, number, string?][], string, string][] = [
  [-12, 'Reunião em que pediram minha opinião', 'Vou falar besteira', 8, [['ANSIEDADE', 8], ['VERGONHA', 5]], 'Fiquei em silêncio', 'Saí com a sensação de não ter contribuído'],
  [-9, 'Mensagem sem resposta de uma amiga', 'Ela não gosta mais de mim', 6, [['TRISTEZA', 7], ['SOLIDAO', 6]], 'Não mandei mais nada', 'Passei a tarde desanimada'],
  [-5, 'Esqueci de pagar uma conta', 'Eu não dou conta de nada', 7, [['CULPA', 6], ['FRUSTRACAO', 7]], 'Paguei com multa e fiquei remoendo', 'Dormi mal'],
  [-2, 'Elogio inesperado no trabalho', 'Foi só sorte', 5, [['ALEGRIA', 6], ['OUTRA', 4, 'Desconfiança']], 'Agradeci e mudei de assunto', 'Fiquei mais leve no fim do dia'],
  [0, 'Trânsito parado a caminho da consulta', 'Vou chegar atrasada e vão me julgar', 6, [['ANSIEDADE', 7], ['RAIVA', 4]], 'Avisei por mensagem', 'Cheguei e ninguém se importou'],
];

// Explicação alternativa de alguns registros (DEC-054), pelo dia do registro: [texto, dias depois do
// registro em que foi adicionada, intensidades depois, na ordem das emoções]. O de -9 entrou no dia;
// o de -5, um dia depois. O de -2 fica sem, para mostrar o botão (a próxima consulta é daqui a 3
// dias); o de -12 também, mas o prazo já passou (a consulta de -7).
const ALTERNATIVES: Record<number, [string, number, number[]]> = {
  [-9]: ['Ela pode estar ocupada; já ficou dias sem responder e depois falou normalmente', 0, [4, 3]],
  [-5]: ['Esquecer uma conta não apaga tudo o que eu dou conta todo dia', 1, [3, 4]],
};

// Episódios de tensão fictícios: [dias a partir de hoje, hora ou null, situação, tensão,
// vontade de vocalizar, o que fez, o que aconteceu depois]. O de -7 cai no dia da última consulta.
const TENSION_EPISODES: [number, string | null, string, number, number, string, string][] = [
  [-7, '18:40', 'Sala de espera cheia antes da consulta', 7, 6, 'Fiquei mexendo as mãos', 'Aliviou quando fui chamada'],
  [-5, null, 'Discussão alta na casa do vizinho', 8, 8, 'Saí para caminhar', 'Voltei mais calma'],
  [-3, '08:15', 'Ônibus lotado e atrasado', 6, 4, 'Coloquei uma música', 'A tensão foi baixando'],
  [-3, '21:00', 'Prazo apertado de um trabalho', 9, 7, 'Fiz uma pausa e respirei', 'Consegui terminar uma parte'],
  [-1, null, 'Barulho de obra a tarde toda', 5, 5, 'Usei fone de ouvido', 'Deu para seguir o dia'],
  [0, null, 'Fila longa no mercado', 4, 3, 'Conversei com quem estava atrás', 'Passou rápido'],
];

const ACTIVITY_NAMES = [
  'Caminhada no parque',
  'Ligar para uma amiga',
  'Ler 10 páginas',
  'Cozinhar algo novo',
  'Alongamento pela manhã',
  'Ouvir um álbum inteiro',
  'Arrumar a escrivaninha',
  'Regar as plantas',
];
const OBSERVATIONS = ['Foi mais leve do que eu esperava.', 'Quase desisti, mas fui.', null, 'Gostei de ter feito.'];

if (process.env.NODE_ENV !== 'development') {
  // Antes do logger: importá-lo validaria o .env, e o recado aqui é outro.
  process.stderr.write('db:seed-dev só roda com NODE_ENV=development.\n');
  process.exit(1);
}

// Import dinâmico: o env.ts valida process.env no carregamento, depois da checagem acima.
const { prisma } = await import('../src/lib/prisma.js');
const { hashPassword } = await import('../src/lib/password.js');
const { logger } = await import('../src/lib/logger.js');
const { addDays, dateOnlyToDate, dateToDateOnly, startOfDayInAppZone, timeOnlyToDate, todayInAppZone } = await import(
  '../src/lib/dates.js'
);
const { PRIVACY_VERSION } = await import('../src/modules/auth/auth.service.js');
const { SHARED_AREAS } = await import('../src/lib/shared-areas.js');

const passwordHash = await hashPassword(PASSWORD);

// Rodar de novo devolve as contas ao estado conhecido (senha, perfil, e-mail confirmado).
async function upsertUser(
  user: { name: string; email: string },
  profiles: { patient: boolean; therapist: boolean },
  privacyVersion: string = PRIVACY_VERSION,
) {
  const data = {
    passwordHash,
    hasPatientProfile: profiles.patient,
    hasTherapistProfile: profiles.therapist,
    // Tipo de profissional (DEC-097): a terapeuta dev é psicóloga.
    professionalKind: profiles.therapist ? ('PSICOLOGIA' as const) : null,
    emailConfirmedAt: new Date(),
    privacyAcceptedAt: new Date(),
    privacyVersion,
  };
  return prisma.user.upsert({
    where: { email: user.email },
    create: { name: user.name, email: user.email, ...data },
    update: data,
  });
}

// Atividade de um dia, com os campos que cada estado exige (mesmas regras dos CHECKs).
function activityFor(userId: string, day: string, index: number, today: string) {
  const name = ACTIVITY_NAMES[index % ACTIVITY_NAMES.length] ?? 'Atividade fictícia';
  const base = { userId, name, activityDate: dateOnlyToDate(day) };
  const want = (index * 3) % 8;
  if (day > today) return { ...base, status: 'PLANEJADA' as ActivityStatus };
  if (day === today && index % 2 === 0) return { ...base, status: 'PENDENTE' as ActivityStatus, wantBefore: want };
  if (index % 5 === 4) {
    return { ...base, status: 'NAO_REALIZADA' as ActivityStatus, observation: 'Não deu hoje, tudo bem.' };
  }
  return {
    ...base,
    status: 'CONCLUIDA' as ActivityStatus,
    wantBefore: want,
    pleasure: Math.min(10, want + 2 + (index % 4)),
    achievement: Math.min(10, want + 3 + (index % 3)),
    observation: OBSERVATIONS[index % OBSERVATIONS.length] ?? null,
  };
}

const therapist = await upsertUser(DEV_THERAPIST, { patient: false, therapist: true });
const patient = await upsertUser(DEV_PATIENT, { patient: true, therapist: false });
await upsertUser(DEV_OLD_PRIVACY, { patient: true, therapist: false }, OLD_PRIVACY_VERSION);
await upsertUser(DEV_RPD_PRIVACY, { patient: true, therapist: false }, RPD_PRIVACY_VERSION);
const today = todayInAppZone();

// De 20 dias atrás até 2 dias à frente: 1 ou 2 atividades por dia.
const activities: ReturnType<typeof activityFor>[] = [];
let index = 0;
for (let offset = -20; offset <= 2; offset++) {
  const day = addDays(today, offset);
  const perDay = offset % 3 === 0 ? 2 : 1;
  for (let i = 0; i < perDay; i++) activities.push(activityFor(patient.id, day, index++, today));
}

await prisma.$transaction(async (tx) => {
  await tx.activity.deleteMany({ where: { userId: patient.id } });
  await tx.appointment.deleteMany({ where: { userId: patient.id } });
  await tx.activity.createMany({ data: activities });
  // As emoções saem em cascata.
  await tx.thoughtRecord.deleteMany({ where: { userId: patient.id } });
  for (const [offset, situation, automaticThought, beliefLevel, emotions, behavior, consequence] of THOUGHT_RECORDS) {
    // Registrado no dia da situação, às 20h: os dos dias anteriores já estão travados, como no uso
    // real. O de hoje leva a hora de agora, para continuar editável.
    const at = (days: number) => new Date(startOfDayInAppZone(addDays(today, days)).getTime() + 20 * 60 * 60 * 1000);
    const createdAt = offset === 0 ? new Date() : at(offset);
    const alternative = ALTERNATIVES[offset];
    await tx.thoughtRecord.create({
      data: {
        userId: patient.id,
        situationDate: dateOnlyToDate(addDays(today, offset)),
        situation,
        automaticThought,
        beliefLevel,
        behavior,
        consequence,
        createdAt,
        // Dois links num registro só (DEC-185): um vídeo e uma notícia com tipo (DEC-180) e aviso de
        // conteúdo sensível com motivo (DEC-181); domínios de exemplo.
        // createLinkData repete o primeiro link nas colunas antigas, como a API, até a limpeza.
        ...(offset === THOUGHT_RECORDS[0]?.[0]
          ? createLinkData([
              { url: 'https://video.example.com/assistir/ficticio', kind: 'VIDEO', sensitive: false, sensitiveReason: null },
              {
                url: 'https://noticias.example.com/materia-ficticia',
                kind: 'NOTICIA',
                sensitive: true,
                sensitiveReason: 'Notícia triste',
              },
            ])
          : {}),
        alternativeExplanation: alternative?.[0] ?? null,
        alternativeAddedAt: alternative ? at(offset + alternative[1]) : null,
        emotions: {
          create: emotions.map(([emotion, intensity, otherLabel], i) => ({
            emotion: emotion as Emotion,
            intensity,
            intensityAfter: alternative?.[2][i] ?? null,
            otherLabel: otherLabel ?? null,
          })),
        },
      },
    });
  }
  await tx.tensionEpisode.deleteMany({ where: { userId: patient.id } });
  await tx.tensionEpisode.createMany({
    data: TENSION_EPISODES.map(([offset, time, situation, tensionLevel, vocalizeUrge, behavior, consequence]) => ({
      userId: patient.id,
      episodeDate: dateOnlyToDate(addDays(today, offset)),
      episodeTime: time ? timeOnlyToDate(time) : null,
      situation,
      tensionLevel,
      vocalizeUrge,
      behavior,
      consequence,
    })),
  });
  // Link de música com o tipo (DEC-180) no primeiro episódio (DEC-185); domínio de exemplo.
  const musicEpisode = await tx.tensionEpisode.findFirst({
    where: { userId: patient.id, situation: TENSION_EPISODES[0]?.[2] },
    select: { id: true },
  });
  if (musicEpisode) {
    await tx.tensionEpisode.update({
      where: { id: musicEpisode.id },
      data: createLinkData([
        { url: 'https://musica.example.com/faixa/ficticia', kind: 'MUSICA', sensitive: false, sensitiveReason: null },
      ]),
    });
  }
  // Sono, humor e remédio (DEC-107): 3 semanas fictícias, com alguns dias em branco (esquecer é normal).
  await tx.dailyCheckIn.deleteMany({ where: { userId: patient.id } });
  await tx.user.update({ where: { id: patient.id }, data: { tracksMedication: true } });
  const words = ['cansado', 'tranquilo', 'ansioso', null, 'animado', null, 'leve'];
  await tx.dailyCheckIn.createMany({
    data: Array.from({ length: 21 }, (_, index) => index)
      .filter((index) => index % 5 !== 3)
      .map((index) => ({
        userId: patient.id,
        checkInDate: dateOnlyToDate(addDays(today, -index)),
        bedTime: timeOnlyToDate(index % 3 === 0 ? '00:30' : '23:15'),
        wakeTime: timeOnlyToDate(index % 4 === 0 ? '06:00' : '07:30'),
        sleepQuality: 4 + (index % 5),
        mood: 3 + (index % 6),
        moodWord: words[index % words.length] ?? null,
        medication: index % 9 === 4 ? ('ESQUECEU_ALGUM' as const) : ('TOMOU' as const),
      })),
  });
  // Remédios e o que sinto (DEC-114): um remédio fictício com a dose mudada há 12 dias, um que parou
  // e dois sintomas, um ligado à mudança e com a evolução, e outro que já passou.
  await tx.symptom.deleteMany({ where: { userId: patient.id } });
  await tx.medication.deleteMany({ where: { userId: patient.id } });
  await tx.user.update({ where: { id: patient.id }, data: { listsMedications: true } });
  const medicationA = await tx.medication.create({
    data: {
      userId: patient.id,
      name: 'Remédio Fictício A',
      schedule: 'de manhã',
      changes: {
        create: [
          { kind: 'COMECOU', changeDate: dateOnlyToDate(addDays(today, -60)), dose: '50 mg' },
          { kind: 'MUDOU_DOSE', changeDate: dateOnlyToDate(addDays(today, -12)), dose: '100 mg', note: 'Nota fictícia da mudança.' },
        ],
      },
    },
  });
  await tx.medication.create({
    data: {
      userId: patient.id,
      name: 'Remédio Fictício B',
      schedule: 'à noite',
      changes: {
        create: [
          { kind: 'COMECOU', changeDate: dateOnlyToDate(addDays(today, -90)), dose: '10 mg' },
          { kind: 'PAROU', changeDate: dateOnlyToDate(addDays(today, -30)) },
        ],
      },
    },
  });
  await tx.symptom.create({
    data: {
      userId: patient.id,
      description: 'Sintoma fictício de manhã',
      startedOn: dateOnlyToDate(addDays(today, -9)),
      medicationId: medicationA.id,
      checks: {
        create: [
          { checkedOn: dateOnlyToDate(addDays(today, -9)), intensity: 7 },
          { checkedOn: dateOnlyToDate(addDays(today, -5)), intensity: 5 },
          { checkedOn: dateOnlyToDate(addDays(today, -1)), intensity: 3 },
        ],
      },
    },
  });
  await tx.symptom.create({
    data: {
      userId: patient.id,
      description: 'Outro sintoma fictício',
      startedOn: dateOnlyToDate(addDays(today, -40)),
      endedOn: dateOnlyToDate(addDays(today, -32)),
      checks: { create: [{ checkedOn: dateOnlyToDate(addDays(today, -40)), intensity: 4 }] },
    },
  });
  // Meus Planos (DEC-094): um plano com o modelo das 6 perguntas e dois registros, e um encerrado.
  await tx.homeworkTask.deleteMany({ where: { userId: patient.id } });
  await tx.homeworkTask.createMany({ data: [
    { userId: patient.id, title: 'Reflexão fictícia', description: 'Escrever sobre uma situação fictícia combinada na consulta.' },
    { userId: patient.id, title: 'Outra tarefa fictícia', description: 'Anotar uma observação fictícia.', responseStatus: 'NAO_CONSEGUI', respondedAt: new Date(), responseText: 'Ainda estou pensando sobre o assunto fictício.' },
  ] });
  await tx.plan.deleteMany({ where: { userId: patient.id } });
  const planQuestions = [
    'O que aconteceu antes?',
    'O que estava sentindo?',
    'O que estava procurando naquele momento?',
    'O que imaginei que receberia?',
    'O que fiz?',
    'Como me senti depois?',
  ];
  const plan = await tx.plan.create({
    data: { userId: patient.id, title: 'Quando surgir vontade de rolar o celular sem parar', questions: planQuestions },
  });
  await tx.planEntry.createMany({
    data: [
      [-3, '23:10', ['Discussão boba no grupo da família', 'Irritado e cansado', 'Desligar a cabeça', 'Alívio', 'Rolei vídeos por uma hora', 'Mais cansado e com sono atrasado']],
      [-1, null, ['Dia parado em casa', 'Tédio', 'Alguma novidade', '', 'Liguei para um amigo', 'Bem melhor']],
    ].map(([offset, time, answers]) => ({
      planId: plan.id,
      userId: patient.id,
      entryDate: dateOnlyToDate(addDays(today, offset as number)),
      entryTime: time ? timeOnlyToDate(time as string) : null,
      questions: planQuestions,
      answers: answers as string[],
    })),
  });
  await tx.plan.create({
    data: {
      userId: patient.id,
      title: 'Quando surgir vontade de adiar a academia',
      questions: ['O que aconteceu antes?', 'O que fiz?'],
      archivedAt: new Date(),
    },
  });
  // Ação (DEC-051): uma de cada tipo no ciclo atual, em estados diferentes, e uma planejada à frente.
  await tx.behavioralAction.deleteMany({ where: { userId: patient.id } });
  await tx.behavioralAction.createMany({
    data: [
      { offset: -5, name: 'Ouvir um disco inteiro (fictício)', category: 'PRAZER', status: 'AVALIADA', expectation: 3, pleasure: 8, achievement: 5 },
      { offset: -3, name: 'Café com uma amiga (fictício)', category: 'CONEXAO', status: 'NAO_REALIZADA', expectation: 5, observation: 'Ela desmarcou; fica para a próxima.' },
      { offset: -1, name: 'Organizar a escrivaninha (fictício)', category: 'REALIZACAO', status: 'AVALIADA', expectation: 2, pleasure: 5, achievement: 9 },
      { offset: 2, name: 'Caminhar no parque (fictício)', category: 'PRAZER', status: 'PLANEJADA', expectation: 4 },
    ].map(({ offset, ...action }) => ({
      ...action,
      category: action.category as 'PRAZER' | 'CONEXAO' | 'REALIZACAO',
      status: action.status as 'PLANEJADA' | 'AVALIADA' | 'NAO_REALIZADA',
      evaluatedAt: action.status === 'AVALIADA' ? new Date() : null,
      userId: patient.id,
      actionDate: dateOnlyToDate(addDays(today, offset)),
    })),
  });
  // Gaveta de frases (DEC-168): duas frases de acolhimento guardadas, só pelo código.
  await tx.favoritePhrase.deleteMany({ where: { userId: patient.id } });
  await tx.favoritePhrase.createMany({ data: [{ userId: patient.id, phraseId: 'f07' }, { userId: patient.id, phraseId: 'f28' }] });
  // Agenda (DEC-045): toda semana às 14:00, desde 3 semanas atrás, com uma sessão desmarcada, uma
  // remarcada e uma consulta antiga, de antes da agenda, sem hora. As exceções saem em cascata.
  await tx.appointmentSchedule.deleteMany({ where: { userId: patient.id } });
  await tx.therapyPause.deleteMany({ where: { userId: patient.id } });
  const schedule = await tx.appointmentSchedule.create({
    data: {
      userId: patient.id,
      startDate: dateOnlyToDate(addDays(today, -21)),
      time: timeOnlyToDate('14:00'),
      frequency: 'SEMANAL',
    },
  });
  await tx.appointmentException.createMany({
    data: [
      {
        scheduleId: schedule.id,
        originalDate: dateOnlyToDate(addDays(today, -14)),
        type: 'DESMARCADA',
        reason: 'Feriado (fictício)',
      },
      {
        scheduleId: schedule.id,
        originalDate: dateOnlyToDate(addDays(today, 7)),
        type: 'REMARCADA',
        newDate: dateOnlyToDate(addDays(today, 8)),
        newTime: timeOnlyToDate('10:00'),
        reason: 'Viagem a trabalho (fictícia)',
      },
    ],
  });
  await tx.appointment.create({ data: { userId: patient.id, appointmentDate: dateOnlyToDate(addDays(today, -35)) } });
  // Uma psicóloga ativa por paciente (DEC-031, DEC-097): se a paciente dev estiver com outra, fica
  // como está. A terapeuta dev vê todas as áreas.
  const active = await tx.therapistLink.findFirst({
    where: { patientId: patient.id, kind: 'PSICOLOGIA', revokedAt: null },
  });
  const devLink = active ?? await tx.therapistLink.create({
    data: {
      patientId: patient.id,
      therapistId: therapist.id,
      method: 'CODE',
      kind: 'PSICOLOGIA',
      sharedAreas: [...SHARED_AREAS],
      seenByPatientAt: new Date(),
    },
  });
  if (devLink.therapistId === therapist.id && !await tx.privateMessage.count({ where: { linkId: devLink.id } })) {
    await tx.privateMessage.create({
      data: {
        linkId: devLink.id, sentByPatient: false, topic: 'LOGISTICA',
        body: 'Oi! Podemos confirmar o horário da próxima consulta? Esta é uma mensagem fictícia.',
      },
    });
  }
  // "Lido" para o paciente (DEC-118): a paciente dev pediu, e o pedido espera a resposta da terapeuta
  // dev, para ver o aviso em "Meus pacientes". Ativar mostra as leituras abaixo nos cartões dela.
  await tx.therapistLink.updateMany({
    where: { patientId: patient.id, therapistId: therapist.id, revokedAt: null },
    data: { readReceiptsRequestedAt: new Date(), readReceiptsSharedAt: null, readReceiptsNotNowAt: null },
  });

  // Marcas de leitura da terapeuta dev (DEC-057, DEC-058), para ver os três estados na tela: os
  // pensamentos mais antigos lidos, um lido antes de mudar (atualizado) e o resto para ler.
  // As marcas antigas saíram em cascata com os registros recriados acima.
  const thoughts = await tx.thoughtRecord.findMany({
    where: { userId: patient.id },
    orderBy: [{ situationDate: 'asc' }, { createdAt: 'asc' }],
  });
  const [oldest, second, third] = thoughts;
  for (const record of [oldest, second].filter((r) => r !== undefined)) {
    await tx.readMark.create({
      data: { therapistId: therapist.id, patientId: patient.id, thoughtRecordId: record.id, readAt: new Date() },
    });
  }
  if (third) {
    // Lida antes da última mudança do registro: aparece como "atualizado depois que você leu".
    await tx.readMark.create({
      data: {
        therapistId: therapist.id,
        patientId: patient.id,
        thoughtRecordId: third.id,
        readAt: new Date(third.updatedAt.getTime() - 60_000),
      },
    });
  }
  const firstEpisode = await tx.tensionEpisode.findFirst({ where: { userId: patient.id }, orderBy: { episodeDate: 'asc' } });
  if (firstEpisode) {
    await tx.readMark.create({
      data: { therapistId: therapist.id, patientId: patient.id, tensionEpisodeId: firstEpisode.id, readAt: new Date() },
    });
    // Registro fictício já lido, mantido na pauta da próxima sessão (DEC-153).
    await tx.sessionPriority.create({ data: { userId: patient.id, tensionEpisodeId: firstEpisode.id } });
  }

  // "Pedir para ler" (DEC-147): duas atividades concluídas com observação pedidas para ler; a mais
  // antiga a terapeuta dev já leu, a outra aparece no "Para ler". Os pedidos antigos saíram em
  // cascata com as atividades recriadas acima.
  const withNotes = await tx.activity.findMany({
    where: { userId: patient.id, status: 'CONCLUIDA', observation: { not: null } },
    orderBy: [{ activityDate: 'asc' }, { createdAt: 'asc' }],
    take: 2,
  });
  for (const activity of withNotes) {
    await tx.activityReadRequest.create({ data: { activityId: activity.id, requestedAt: new Date(Date.now() - 60_000) } });
  }
  if (withNotes[0]) {
    await tx.readMark.create({
      data: { therapistId: therapist.id, patientId: patient.id, activityId: withNotes[0].id, readAt: new Date() },
    });
  }

  // Síntese com IA (DEC-152): a paciente dev consentiu, e há uma síntese fictícia pronta para a
  // terapeuta dev, para as telas. Ela só aparece com AI_SYNTHESIS_ENABLED e o aceite de uma versão com a
  // síntese pelas duas (2026-12.1, 12.5 ou 12.6, DEC-158). A base cita só áreas que a paciente dev liberou:
  // área não liberada esconde a síntese inteira. Sem os números do período: o job os calcula, e o seed
  // não chama a IA.
  if (devLink.therapistId === therapist.id && thoughts.length >= 3) {
    await tx.therapistLink.update({ where: { id: devLink.id }, data: { aiSynthesisConsentAt: new Date() } });
    await tx.aiSynthesis.deleteMany({ where: { linkId: devLink.id } });
    const cited = thoughts.slice(0, 3).map((r) => ({ area: 'THOUGHT_RECORDS', id: r.id, date: dateToDateOnly(r.situationDate) }));
    const synthesisTo = addDays(today, -1);
    await tx.aiSynthesis.create({
      data: {
        linkId: devLink.id,
        periodFrom: dateOnlyToDate(addDays(synthesisTo, -55)),
        periodTo: dateOnlyToDate(synthesisTo),
        status: 'PRONTA',
        base: { from: addDays(synthesisTo, -55), to: synthesisTo, records: 32, weeks: 6, areas: ['THOUGHT_RECORDS', 'ACTIVITIES'] },
        content: {
          sections: [
            { key: 'MAIS_APARECE', items: [{ kind: 'TEMA', text: 'O medo de errar no trabalho aparece em várias semanas, quase sempre antes de reuniões (texto fictício).', sources: cited }] },
            { key: 'MUDOU', items: [] },
            { key: 'AJUDA', items: [{ kind: 'EXPLICACAO_ALTERNATIVA', text: 'Depois da explicação alternativa, a emoção costuma ficar mais leve (texto fictício).', sources: cited }] },
            { key: 'HIPOTESES', items: [{ kind: 'HIPOTESE', text: 'Talvez a cobrança consigo mesma pese mais nos dias com mais atividades (texto fictício).', sources: cited }] },
            { key: 'PERGUNTAS', items: [{ kind: 'PERGUNTA', text: 'O que ajudou nas reuniões em que o medo foi menor? (texto fictício)', sources: cited.slice(0, 1) }] },
            { key: 'NAO_DA_PARA_CONCLUIR', items: [{ kind: 'LIMITE', text: 'Os registros não mostram se o medo muda antes ou depois das reuniões (texto fictício).', sources: [] }] },
          ],
          sensitive: [],
        },
        model: 'modelo-ficticio',
        promptVersion: 'seed',
        generatedAt: new Date(),
      },
    });
  }

  // Mural da terapeuta dev (DEC-079): um aviso antigo, já visto pela paciente dev, e um novo.
  await tx.therapistNotice.deleteMany({ where: { therapistId: therapist.id } });
  const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
  const oldNotice = await tx.therapistNotice.create({
    data: {
      therapistId: therapist.id,
      body: 'Atendo às terças e quintas. Se precisar remarcar, me avise com um dia de antecedência (aviso fictício).',
      createdAt: tenDaysAgo,
      // Sem isso, o @updatedAt marca agora e o aviso aparece como "editado".
      updatedAt: tenDaysAgo,
    },
  });
  await tx.therapistNotice.create({
    data: { therapistId: therapist.id, body: 'Estarei de férias de 10 a 20 de dezembro (aviso fictício).' },
  });
  await tx.noticeSeen.create({ data: { noticeId: oldNotice.id, patientId: patient.id } });

  // Mural da equipe dev (DEC-155): um aviso antigo já visto pela terapeuta dev e um novo.
  await tx.teamNotice.deleteMany({});
  const oldTeamNotice = await tx.teamNotice.create({
    data: {
      body: 'O formulário "Fale com a equipe" já está em Conta para sugestões e revisão de textos (aviso fictício).',
      createdAt: tenDaysAgo,
      updatedAt: tenDaysAgo,
    },
  });
  await tx.teamNotice.create({
    data: {
      body: 'Manutenção programada fictícia na sexta-feira das 23h às 23h30. Os registros seguem seguros (aviso fictício).',
    },
  });
  await tx.teamNoticeSeen.create({ data: { noticeId: oldTeamNotice.id, therapistId: therapist.id } });
});

// Perfil básico (DEC-061): nome completo da paciente dev e uma foto fictícia (um quadrado de cor)
// para a terapeuta dev. A paciente fica sem foto, para ver as iniciais. Os ajustes de
// acessibilidade começam desligados (DEC-076).
await prisma.user.update({
  where: { id: patient.id },
  data: {
    fullName: 'Paciente Dev Fictícia da Silva',
    directLanguage: false,
    oneThingAtATime: false,
    comfortableReading: false,
    noTimePressure: false,
    reducedMotion: false,
    livelyMotion: false,
  },
});
const devPhoto = await sharp({ create: { width: 512, height: 512, channels: 3, background: '#9cc2a5' } })
  .png()
  .toBuffer();
const avatarImage = new Uint8Array(await toAvatarImage(devPhoto));
// Fotos da Ação (DEC-064): três quadros de cor fictícios na ação avaliada mais recente.
const deskAction = await prisma.behavioralAction.findFirstOrThrow({
  where: { userId: patient.id, name: 'Organizar a escrivaninha (fictício)' },
});
for (const color of ['#c9b79c', '#8fa9b8', '#b8927a']) {
  const original = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: color } })
    .jpeg()
    .toBuffer();
  const [image, thumbnail] = await processImage(original, 50_000_000, [
    { width: 2560, height: 2560, fit: 'inside', quality: 85 },
    { width: 400, height: 400, fit: 'cover', quality: 75 },
  ]);
  await prisma.actionPhoto.create({
    data: { actionId: deskAction.id, image: new Uint8Array(image!), thumbnail: new Uint8Array(thumbnail!) },
  });
}
// Fotos das atividades (DEC-103): dois quadros de cor fictícios na atividade concluída mais recente.
const doneActivity = await prisma.activity.findFirstOrThrow({
  where: { userId: patient.id, status: 'CONCLUIDA' },
  orderBy: { activityDate: 'desc' },
});
for (const color of ['#a5b8c9', '#c2a59c']) {
  const original = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: color } })
    .jpeg()
    .toBuffer();
  await prisma.activityPhoto.create({ data: { activityId: doneActivity.id, ...(await processPhoto(original)) } });
}
await prisma.userAvatar.upsert({
  where: { userId: therapist.id },
  create: { userId: therapist.id, image: avatarImage },
  update: { image: avatarImage },
});
// Lembretes fictícios da paciente dev (DEC-089): manhã às 08:00 e noite às 20:00, por e-mail.
await prisma.reminderSettings.upsert({
  where: { userId: patient.id },
  create: {
    userId: patient.id,
    channel: 'EMAIL',
    morningEnabled: true,
    morningTime: timeOnlyToDate('08:00'),
    eveningEnabled: true,
    eveningTime: timeOnlyToDate('20:00'),
    quietHoursEnabled: true,
    quietStart: timeOnlyToDate('22:00'),
    quietEnd: timeOnlyToDate('07:00'),
  },
  update: {
    channel: 'EMAIL',
    morningEnabled: true,
    morningTime: timeOnlyToDate('08:00'),
    eveningEnabled: true,
    eveningTime: timeOnlyToDate('20:00'),
    quietHoursEnabled: true,
    quietStart: timeOnlyToDate('22:00'),
    quietEnd: timeOnlyToDate('07:00'),
    pausedUntil: null,
    lastFallbackAt: null,
  },
});
await prisma.$disconnect();

// Sem e-mail nem senha no log (regra 7): estão no backend/README.md.
logger.info(
  { activities: activities.length, thoughtRecords: THOUGHT_RECORDS.length, tensionEpisodes: TENSION_EPISODES.length },
  'Contas fictícias prontas (e-mails e senha no backend/README.md)',
);
