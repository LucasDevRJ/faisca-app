import type { ReactNode } from 'react';
import { AI_SYNTHESIS_SHOWN } from '../auth/privacy-version';

// Textos das novidades do app (DEC-054, DEC-055, DEC-060, DEC-166), por id. A API só diz qual
// novidade a pessoa ainda não viu; o card e a página "O que há de novo" leem daqui. Um id que o
// front não conhece não mostra nada.
export type AnnouncementText = {
  title: string;
  // Emoji ao lado do título, escondido do leitor de tela (senão ele lê "brilhos" no nome da região).
  icon?: string;
  // Dia em que a novidade entrou no ar (AAAA-MM-DD), mostrado na página "O que há de novo".
  date: string;
  // Texto para quem usa como paciente, como terapeuta (psicóloga ou psiquiatra) ou só como
  // psicóloga (DEC-166). Sem texto para nenhum perfil da pessoa, a novidade não é para ela.
  patient?: ReactNode;
  therapist?: ReactNode;
  psychologist?: ReactNode;
  // Quando false, a novidade fica oculta (atrás de flag desligada no app, DEC-166).
  enabled?: boolean;
  // Atalho para a parte nova, no perfil de paciente.
  link?: { to: string; label: string };
};

export type Profiles = { patient: boolean; therapist: boolean };
export type ProfessionalKind = 'PSICOLOGIA' | 'PSIQUIATRIA' | null | undefined;

export const ANNOUNCEMENT_TEXTS: Record<string, AnnouncementText> = {
  // Síntese do período com IA (DEC-152, DEC-158, DEC-166): só para psicólogas e só com a flag ligada.
  '2026-12-sintese-ia': {
    title: 'Síntese do período com IA',
    icon: '✨',
    date: '2026-12-08',
    enabled: AI_SYNTHESIS_SHOWN,
    psychologist: (
      <>
        <p>
          Quando um paciente liberar a opção em Conta e vocês dois aceitarem o aviso de privacidade, uma IA prepara uma
          síntese das últimas semanas antes da consulta — cruzando as áreas já liberadas, com links para os registros de
          origem.
        </p>
        <p>
          Ela traz hipóteses marcadas como hipóteses e perguntas para a sessão, sem diagnóstico, tratamento ou avaliação
          de crise. Você vê o cartão na página do paciente; se não houver base suficiente no período, nada é gerado.
        </p>
      </>
    ),
  },
  // Destacar uma atividade (DEC-147). Diz que as outras continuam visíveis, para ninguém achar que só
  // as destacadas chegam à profissional.
  '2026-11-destacar-atividade': {
    title: 'Destaque uma atividade',
    icon: '⭐',
    date: '2026-11-29',
    patient: (
      <p>
        Se você libera as Atividades para uma profissional, agora dá para destacar uma atividade que tenha algo
        importante: use "Destacar para a profissional" no cartão dela. A atividade passa a aparecer na lista do que
        ela tem para ler. As outras atividades continuam como estão, e você tira o destaque quando quiser.
      </p>
    ),
    link: { to: '/registros', label: 'Ver minhas atividades' },
  },
  '2026-11-novidades-email': {
    title: 'Avisos por e-mail sobre novidades',
    icon: '✉️',
    date: '2026-11-20',
    patient: <p>Agora você pode receber por e-mail um aviso breve quando uma novidade importante do Faísca entrar no ar. A preferência fica em Conta → Notificações e pode ser alterada quando quiser.</p>,
    therapist: <p>Agora você pode receber por e-mail um aviso breve quando uma novidade importante do Faísca entrar no ar. A preferência fica em Conta → Notificações e pode ser alterada quando quiser.</p>,
    link: { to: '/conta/notificacoes#novidades-email', label: 'Ver preferência' },
  },
  '2026-11-lido-paciente': {
    title: 'Ver quando a profissional leu',
    icon: '👀',
    date: '2026-11-20',
    patient: (
      <p>
        Se quiser, peça em Conta para ver quando a sua psicóloga ou a sua psiquiatra ler os seus registros. Quando ela
        ativar, aparece em cada registro a data em que ela leu. Nunca aparece o que falta ler, e você pode desligar
        quando quiser.
      </p>
    ),
    link: { to: '/conta', label: 'Abrir Conta' },
  },
  '2026-11-comunidade': {
    title: 'Comunidade de apoio',
    icon: '💬',
    date: '2026-11-19',
    patient: <p>Você pode participar da comunidade opcional da sua psicóloga com um apelido. As publicações e os comentários passam por revisão humana antes de aparecer. Você escolhe se quer avisar o grupo quando entrar.</p>,
    therapist: <p>Agora você pode criar uma comunidade opcional para pacientes adultos com vínculo ativo. A entrada depende de aprovação, e as publicações e os comentários passam por revisão humana antes de aparecer.</p>,
    link: { to: '/comunidade', label: 'Abrir comunidade' },
  },
  '2026-11-remedios': {
    title: 'Remédios e o que sinto',
    icon: '💊',
    date: '2026-11-19',
    patient: (
      <p>
        Se quiser, anote em Sono e humor os remédios que toma, as mudanças de dose com data e o que tem sentido, para
        levar à consulta. Ligue a opção em Conta, em Sono e humor. Você escolhe com quais profissionais compartilhar. O
        Faísca não avalia remédios nem sintomas.
      </p>
    ),
    therapist: (
      <p>
        Os pacientes podem anotar os remédios, as mudanças de dose e o que têm sentido, com a intensidade. Quando
        liberarem a área “Remédios e o que sinto” para você, isso aparece na aba Sono e humor e no Resumo do período,
        só para leitura.
      </p>
    ),
    link: { to: '/sono-humor', label: 'Ver meus remédios' },
  },
  '2026-11-sono-humor': {
    title: 'Sono e humor', date: '2026-11-18',
    patient: <p>Registre como dormiu e como está o dia em menos de um minuto, no cartão de Meus registros. Se quiser, ligue em Conta a pergunta “Tomou o remédio como combinado?”. Você escolhe com quais profissionais compartilhar.</p>,
    therapist: <p>Os pacientes podem registrar o sono, o humor e, se quiserem, se tomaram o remédio como combinado. Quando liberarem a área para você, aparece a aba Sono e humor, com o gráfico, e os números entram no Resumo do período.</p>,
    link: { to: '/sono-humor', label: 'Ver meu sono e humor' },
  },
  '2026-11-tarefas': {
    title: 'Tarefas combinadas na consulta', date: '2026-11-15',
    patient: <p>Anote o que você combinou na consulta e responda no seu tempo. Você escolhe com quais profissionais compartilhar a área Tarefas.</p>,
    therapist: <p>Os pacientes podem anotar tarefas e responder em texto livre. Quando liberarem a área Tarefas para você, as respostas também aparecem em Para ler.</p>,
    link: { to: '/tarefas', label: 'Ver minhas tarefas' },
  },
  '2026-10-explicacao-alternativa': {
    title: 'Novidade no Registro de Pensamentos',
    icon: '✨',
    date: '2026-10-15',
    patient: (
      <>
        <p>
          Agora você pode escrever uma <strong>explicação alternativa</strong>: outro jeito de olhar para a situação.
          Se quiser, depois diz <strong>como se sente agora</strong> em cada emoção.
        </p>
        <p>
          É opcional. Se a alternativa só vier depois, tudo bem: você pode adicioná-la ao registro até a hora da sua
          próxima consulta.
        </p>
      </>
    ),
    therapist: (
      <p>
        Nos registros dos seus pacientes, o Registro de Pensamentos agora pode trazer a{' '}
        <strong>explicação alternativa</strong> e a intensidade das emoções depois dela (antes → agora). Quando a
        alternativa é adicionada depois do dia do registro, aparece a data em que entrou.
      </p>
    ),
    link: { to: '/pensamentos', label: 'Ver meus pensamentos' },
  },
  // Só para a terapeuta (DEC-058): para a paciente, nada muda.
  '2026-10-lido': {
    title: 'Novidade: o que você ainda tem para ler',
    icon: '📋',
    date: '2026-10-25',
    therapist: (
      <>
        <p>
          Agora você pode marcar os Pensamentos, os Episódios de tensão e as Ações dos seus pacientes como{' '}
          <strong>lidos</strong>, e ver, fora do ciclo, tudo o que está para ler.
        </p>
        <p>
          Se um registro mudar depois que você leu, ele volta para a lista, com o aviso "atualizado". A marca é só sua: o
          paciente não a vê.
        </p>
      </>
    ),
  },
  // Fotos nas ações avaliadas (DEC-065).
  '2026-10-fotos-acao': {
    title: 'Novidade: fotos na Ação',
    icon: '📷',
    date: '2026-10-25',
    patient: (
      <>
        <p>
          Depois de contar como foi uma ação, você pode <strong>adicionar até 10 fotos</strong> a ela, como lembrança
          do que fez. É opcional.
        </p>
        <p>
          As fotos aparecem para a sua psicóloga. Dá para adicionar ou remover até a hora da sua próxima consulta.
        </p>
      </>
    ),
    therapist: (
      <p>
        Nas ações dos seus pacientes, agora podem aparecer <strong>fotos</strong> do que eles fizeram. Toque numa foto
        para vê-la maior.
      </p>
    ),
    link: { to: '/acao', label: 'Ver minhas ações' },
  },
  // Cópias de segurança e aviso de privacidade versão 7 (DEC-078).
  '2026-10-copias-seguranca': {
    title: 'Novidade: cópias de segurança',
    icon: '🔒',
    date: '2026-10-31',
    patient: (
      <>
        <p>
          Agora o Faísca faz uma <strong>cópia de segurança</strong> por dia, criptografada, para os seus registros não se
          perderem se acontecer um problema grave.
        </p>
        <p>
          Se você excluir a conta, ela some do app na hora, e as cópias expiram em até 5 semanas. O aviso de privacidade
          foi atualizado e pede o seu aceite de novo.
        </p>
      </>
    ),
    therapist: (
      <>
        <p>
          Agora o Faísca faz uma <strong>cópia de segurança</strong> por dia, criptografada, para os registros não se
          perderem se acontecer um problema grave.
        </p>
        <p>O aviso de privacidade foi atualizado e pede o seu aceite de novo.</p>
      </>
    ),
    link: { to: '/privacidade', label: 'Ler o aviso de privacidade' },
  },
  // Mural de avisos da terapeuta (DEC-080).
  '2026-10-mural': {
    title: 'Novidade: mural de avisos',
    icon: '📌',
    date: '2026-10-31',
    patient: (
      <p>
        Agora quem acompanha você pode deixar <strong>avisos</strong> no Faísca, como férias ou mudança de horário. Eles
        aparecem em Meus registros. Só você sabe quais já leu.
      </p>
    ),
    therapist: (
      <p>
        Agora você pode escrever <strong>avisos</strong> para todos os seus pacientes de uma vez, no Mural, em Meus
        pacientes. Eles não veem uns aos outros, e você não vê quem leu.
      </p>
    ),
  },
  // "Sobre mim" (DEC-082): só para pacientes.
  '2026-11-sobre-mim': {
    title: 'Novidade: o “Sobre mim”',
    icon: '💬',
    date: '2026-11-04',
    patient: (
      <p>
        Agora você pode contar um pouco sobre você, o que gostaria de trabalhar na terapia e hábitos que quer deixar.
        É opcional, e a sua psicóloga lê o que você escrever.
      </p>
    ),
    link: { to: '/conta#sobre-mim', label: 'Abrir o Sobre mim' },
  },
  // Lembretes de manhã e de noite (DEC-089, DEC-090): só para pacientes.
  '2026-11-lembretes': {
    title: 'Novidade: lembretes de manhã e de noite',
    icon: '🔔',
    date: '2026-11-07',
    patient: (
      <>
        <p>
          Agora você pode ligar <strong>lembretes</strong> para quando houver atividades ou ações planejadas para o dia,
          por e-mail ou como notificação no aparelho.
        </p>
        <p>
          O texto nunca mostra o que você escreveu, respeita o seu horário de silêncio e pode ser pausado quando você
          quiser.
        </p>
      </>
    ),
    link: { to: '/conta/notificacoes#lembretes', label: 'Configurar lembretes' },
  },
  // Meus Planos (DEC-095): para paciente e terapeuta.
  '2026-11-meus-planos': {
    title: 'Novidade: Meus Planos',
    icon: '🧭',
    date: '2026-11-12',
    patient: (
      <p>
        Combinou um plano de ação com sua psicóloga? Agora dá para criar o plano com as perguntas de vocês e registrar
        cada vez que a situação acontecer. Sua psicóloga acompanha os registros.
      </p>
    ),
    therapist: (
      <p>
        Agora os seus pacientes podem criar <strong>planos de ação</strong> com as perguntas que vocês combinarem e
        registrar cada vez que a situação acontecer. Você lê os registros em Meus Planos, na página de cada paciente,
        e eles entram no “Para ler”.
      </p>
    ),
    link: { to: '/planos', label: 'Abrir o Meus Planos' },
  },
  // Fotos nas atividades (DEC-104): para paciente e terapeuta.
  '2026-11-fotos-atividades': {
    title: 'Novidade: fotos nas atividades',
    icon: '📷',
    date: '2026-11-15',
    patient: (
      <>
        <p>
          Agora você pode <strong>adicionar até 10 fotos</strong> às suas atividades, como lembrança do que fez. É
          opcional.
        </p>
        {/* Sem o prazo: ele fica no cartão, que respeita o "sem pressão de tempo" (revisor-telas). */}
        <p>Elas aparecem só para quem você liberar em Conta.</p>
      </>
    ),
    therapist: <p>Quando o paciente liberar, você vê as fotos das atividades dele, só para leitura.</p>,
  },
};

// A novidade está ativa e tem texto para algum perfil da pessoa?
export function isFor(text: AnnouncementText, profiles: Profiles, professionalKind?: ProfessionalKind): boolean {
  if (text.enabled === false) return false;
  const isPsychologist = profiles.therapist && professionalKind === 'PSICOLOGIA';
  return Boolean(
    (profiles.patient && text.patient) ||
      (profiles.therapist && text.therapist) ||
      (isPsychologist && text.psychologist),
  );
}

// As novidades da pessoa, da mais nova para a mais antiga. No mesmo dia, a que entrou depois na
// lista vem primeiro.
export function announcementsFor(
  profiles: Profiles,
  professionalKind?: ProfessionalKind,
): [string, AnnouncementText][] {
  return Object.entries(ANNOUNCEMENT_TEXTS)
    .filter(([, text]) => isFor(text, profiles, professionalKind))
    .reverse()
    .sort(([, a], [, b]) => b.date.localeCompare(a.date));
}
