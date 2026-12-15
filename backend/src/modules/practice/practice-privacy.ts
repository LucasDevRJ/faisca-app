// Aviso próprio do Consultório, separado do aviso geral do Faísca (DEC-170).
export const PRACTICE_PRIVACY_VERSIONS = ['2026-12.7', '2026-12.8', '2026-12.11', '2026-12.12'] as const;

export const practicePrivacyNotice = {
  version: PRACTICE_PRIVACY_VERSIONS.at(-1)!,
  title: 'Privacidade no Consultório',
  sections: [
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
    {
      heading: 'Responsabilidades pelo uso dos dados',
      text: 'Você atua como controladora dos dados de seus pacientes no Consultório. Cabe a você definir a finalidade e a base legal do uso, informar as pessoas que atende e responder aos pedidos delas sobre esses dados. O Faísca atua como operador desses dados, ao armazená-los e processá-los segundo suas instruções.',
    },
    {
      heading: 'Quem pode acessar',
      text: 'Só você pode abrir e alterar o conteúdo do seu Consultório pelo aplicativo. Para ler o que uma pessoa registrou na própria conta, é preciso ter vínculo ativo, acesso à área liberado por ela e os aceites aplicáveis. Se o vínculo terminar, você perde acesso aos registros da conta dela e mantém o que cadastrou no seu Consultório.',
    },
    {
      heading: 'Arquivamento e exclusão da conta',
      text: 'Arquivar retira a ficha da lista de pacientes ativos e mantém os dados armazenados. Excluir sua conta remove do banco ativo as fichas e o que está ligado a elas, como a agenda e os pagamentos. O aviso geral do Faísca explica a retenção das cópias de segurança.',
    },
  ],
};
