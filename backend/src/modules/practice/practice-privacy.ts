// Aviso próprio do Consultório, separado do aviso geral do Faísca (DEC-168).
export const PRACTICE_PRIVACY_VERSIONS = ['2026-12.7'] as const;

export const practicePrivacyNotice = {
  version: PRACTICE_PRIVACY_VERSIONS.at(-1)!,
  title: 'Privacidade no Consultório',
  sections: [
    {
      heading: 'O que você poderá guardar',
      text: 'O Consultório foi pensado para você guardar fichas, agendamentos, anotações e informações de pagamento das pessoas que atende, inclusive de quem não tem conta no Faísca. Nesta etapa, o Faísca registra na sua conta a versão deste aviso que você aceitou e a data do aceite.',
    },
    {
      heading: 'Responsabilidades pelo uso dos dados',
      text: 'Você atua como controladora dos dados de seus pacientes no Consultório. Cabe a você definir a finalidade e a base legal do uso, informar as pessoas que atende e responder aos pedidos delas sobre esses dados. O Faísca atua como operador desses dados, ao armazená-los e processá-los segundo suas instruções.',
    },
    {
      heading: 'Quem pode acessar',
      text: 'Só você pode abrir e alterar o conteúdo do seu Consultório pelo aplicativo. Para ler o que uma pessoa registrou na própria conta, é preciso ter vínculo ativo, acesso à área liberado por ela e os aceites aplicáveis. Se o vínculo terminar, você perde acesso aos registros da conta dela e mantém o que cadastrou no seu Consultório.',
    },
  ],
};
