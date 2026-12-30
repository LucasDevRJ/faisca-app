import { hasPracticeNotes, type PracticeAccount } from './practice-invitation.js';

// Aviso próprio do Consultório, separado do aviso geral do Faísca (DEC-170).
// - 2026-12.21: entram os registros de sessão (DEC-193), a senha para abri-los (DEC-196), o PDF e a leitura de
//   quem perdeu o acesso (DEC-201). Só para quem tem essa área aberta.
export const PRACTICE_PRIVACY_VERSIONS = ['2026-12.7', '2026-12.8', '2026-12.11', '2026-12.12', '2026-12.21'] as const;

type NoticeVersion = (typeof PRACTICE_PRIVACY_VERSIONS)[number];
// Só estas trazem as seções dos registros de sessão. Uma versão nova com elas entra nas duas listas.
export const NOTES_VERSIONS: readonly NoticeVersion[] = ['2026-12.21'];

type NoticeSection = { heading: string; text: string };
type PracticePrivacyNotice = {
  version: NoticeVersion;
  title: string;
  sections: NoticeSection[];
};

const title = 'Privacidade no Consultório';

const useSections: NoticeSection[] = [
  {
    heading: 'O que fica na ficha',
    text: 'Você pode guardar o nome ou apelido, um contato opcional e uma observação administrativa curta das pessoas que atende, inclusive de quem não tem conta no Faísca. Ao associar um vínculo existente, o Faísca guarda a referência ao vínculo. O cadastro da ficha não envia e-mail nem convite. O Faísca também registra na sua conta a versão deste aviso e a data do aceite.',
  },
  {
    heading: 'Agenda e convites de consulta',
    text: 'A agenda do Consultório guarda os horários associados às suas fichas. Se houver vínculo ativo, o paciente recebe no Faísca um convite com o horário e o nome da profissional. Você vê a resposta de aceitar ou recusar. O paciente inclui o horário na agenda pessoal ao aceitar. Quando o vínculo termina, convites pendentes deixam de ficar disponíveis e a pessoa mantém as consultas que já aceitou.',
  },
  {
    heading: 'Valores e pagamentos',
    text: 'Você pode guardar o valor padrão da sessão em cada ficha. Cada consulta que já aconteceu e não foi desmarcada aparece no financeiro como a receber. Você pode registrar que ela foi paga, com valor, data e forma de pagamento, ou que fica sem cobrança. Esses dados não aparecem para o paciente. A planilha do financeiro é montada no seu aparelho, sem cópia no Faísca, e você decide onde guardá-la.',
  },
];

const notesSections: NoticeSection[] = [
  {
    heading: 'Registros de sessão',
    text: 'Em cada ficha, você pode escrever registros de sessão: demanda e objetivos, evolução, encerramento e registro reservado. Eles não aparecem para o paciente, e nenhuma IA os lê. O texto fica criptografado no banco, com uma chave guardada fora dele. O Faísca mantém essa chave para mostrar o texto a você. Por isso, a criptografia protege se uma cópia do banco vazar sozinha, mas não impede tecnicamente o acesso de quem opera o serviço. Só o texto é criptografado. O tipo, a data, a ficha, a consulta ligada, o tamanho do texto e as datas de correção ou anulação ficam sem criptografia.',
  },
  {
    heading: 'Senha para abrir os registros',
    text: 'Os registros de sessão só abrem depois que você digita de novo a senha da conta, em cada aparelho. Eles fecham sozinhos depois de 30 minutos sem uso ou 12 horas depois da senha, e você pode trancá-los quando quiser. Para isso, o Faísca guarda um cookie no aparelho e anota, na sua conta, quando cada aparelho abriu os registros e quando os usou pela última vez. Cerca de um dia depois que os registros fecham, esses horários são apagados.',
  },
  {
    heading: 'Correção e guarda dos registros',
    text: 'Um rascunho pode ser editado ou apagado. Depois de finalizado, o registro não muda: a correção cria uma versão nova e mantém a anterior, e um registro anulado continua no histórico. O Faísca não apaga registros por conta própria. Cabe a você guardá-los pelo prazo que a sua profissão exige e entregar cópia a quem tem direito.',
  },
  {
    heading: 'PDF dos registros',
    text: 'Você pode baixar os registros de uma ficha em PDF, completos ou na cópia para o paciente. O Faísca pede a senha de novo, não guarda o arquivo e avisa você por e-mail, até 5 vezes em 24 horas, sem o nome do paciente. Depois de baixado, o arquivo fica sob a sua responsabilidade.',
  },
  {
    heading: 'Se a área fechar para a sua conta',
    text: 'Você continua podendo ler e baixar os registros de sessão que escreveu, com a mesma senha e a verificação em duas etapas. Só não dá para escrever nem mudar registros. Se o convite para o Consultório terminar, as fichas, a agenda e o financeiro também fecham.',
  },
];

const accessSections: NoticeSection[] = [
  {
    heading: 'Responsabilidades pelo uso dos dados',
    text: 'Você atua como controladora dos dados de seus pacientes no Consultório. Cabe a você definir a finalidade e a base legal do uso, informar as pessoas que atende e responder aos pedidos delas sobre esses dados. O Faísca atua como operador desses dados, ao armazená-los e processá-los segundo suas instruções.',
  },
  {
    heading: 'Quem pode acessar',
    text: 'Só você pode abrir e alterar o conteúdo do seu Consultório pelo aplicativo. Para ler o que uma pessoa registrou na própria conta, é preciso ter vínculo ativo, acesso à área liberado por ela e os aceites aplicáveis. Se o vínculo terminar, você perde acesso aos registros da conta dela e mantém o que cadastrou no seu Consultório.',
  },
];

export const practicePrivacyNotice: PracticePrivacyNotice = {
  version: '2026-12.12',
  title,
  sections: [
    ...useSections,
    ...accessSections,
    {
      heading: 'Arquivamento e exclusão da conta',
      text: 'Arquivar retira a ficha da lista de pacientes ativos e mantém os dados armazenados. Excluir sua conta remove do banco ativo as fichas e o que está ligado a elas, como a agenda e os pagamentos. O aviso geral do Faísca explica a retenção das cópias de segurança.',
    },
  ],
};

export const practiceNotesPrivacyNotice: PracticePrivacyNotice = {
  version: '2026-12.21',
  title,
  sections: [
    ...useSections,
    ...notesSections,
    ...accessSections,
    {
      heading: 'Arquivamento e exclusão da conta',
      text: 'Arquivar retira a ficha da lista de pacientes ativos e mantém os dados armazenados. Excluir sua conta remove do banco ativo as fichas e o que está ligado a elas, como a agenda, os pagamentos e os registros de sessão. Antes de excluir, guarde uma cópia do que você precisa manter. O aviso geral do Faísca explica a retenção das cópias de segurança.',
    },
  ],
};

// O aviso mostra só o que a conta pode usar: sem a área aberta, continua a versão anterior.
export function practiceNoticeFor(account: PracticeAccount): PracticePrivacyNotice {
  return hasPracticeNotes(account) ? practiceNotesPrivacyNotice : practicePrivacyNotice;
}

// Aceites que valem para um aviso: o da versão dele e os das posteriores que dizem o mesmo e mais. Quem
// aceitou o aviso dos registros e perdeu a área não precisa voltar a aceitar o anterior.
export function versionsCovering(notice: PracticePrivacyNotice): string[] {
  const versions = notice === practiceNotesPrivacyNotice ? NOTES_VERSIONS : PRACTICE_PRIVACY_VERSIONS;
  const current = versions.indexOf(notice.version);
  // Fora da lista, um aceite antigo valeria para o texto novo.
  if (current === -1) throw new Error(`Falta a versão ${notice.version} na lista de versões do aviso do Consultório`);
  return versions.slice(current);
}
