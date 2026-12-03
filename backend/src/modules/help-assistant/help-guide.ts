// Seleção do guia público. Ao mudar Como funciona, revisar este conteúdo e a versão.
export const HELP_GUIDE_VERSION = '2026-12-03.3';
export const HELP_GUIDE = [
  { id: 'o-que-e', title: 'O que é o Faísca?', text: 'O Faísca é um aplicativo para registrar o que acontece entre consultas e organizar os assuntos que você quer levar à sessão. Você escolhe o que compartilhar com cada profissional vinculada.' },
  { id: 'entre-consultas', title: 'Como o Faísca me ajuda na terapia?', text: 'O Faísca ajuda a lembrar o que aconteceu e a escolher assuntos para a sessão. Por exemplo, anote um pensamento no dia em que ele surgiu. Depois, toque em “Quero conversar na próxima sessão” para marcar o registro. Sua psicóloga vê a prioridade em “Para ler” se o vínculo estiver ativo, Pensamentos estiver compartilhado com ela e os aceites estiverem em dia.' },
  { id: 'funcionalidades', title: 'O que posso fazer no app?', text: 'Para registrar, use Atividades, Pensamentos, Tensão, Ação, Tarefas, Sono e humor ou Meus Planos. Para organizar o que quer conversar na consulta, veja a agenda, busque e ligue registros ou monte a pauta da próxima sessão. Profissionais vinculadas podem acompanhar as áreas compartilhadas. As duas pessoas também podem trocar mensagens com vínculo ativo e os aceites em dia.' },
  { id: 'conta', title: 'Criar sua conta', text: 'Para começar, escolha o perfil de paciente, profissional ou ambos e confirme seu e-mail. Depois de entrar, você pode ajustar Personalização, Acessibilidade e Notificações em Conta.' },
  { id: 'vinculo', title: 'Vínculo e privacidade', text: 'Abra Conta e procure Quem me acompanha. Escolha o que cada profissional pode ver e salve as permissões. O acesso continua enquanto o vínculo estiver ativo e os aceites correspondentes estiverem em dia. Você pode desfazer o vínculo por ali e ter uma psicóloga e uma psiquiatra vinculadas.' },
  { id: 'atividades', title: 'Atividades', text: 'Você pode registrar algo que planejou ou uma atividade que já fez. Anote a vontade antes e, ao contar como foi, indique o prazer e a realização. Depois de finalizar, a atividade fica guardada com o conteúdo original. Se quiser anexar fotos, confira o prazo no cartão. Se uma atividade tiver algo importante, toque em Destacar para a profissional no cartão: ela passa a aparecer na lista do que a profissional tem para ler.' },
  { id: 'pensamentos', title: 'Pensamentos', text: 'Comece pela situação e pelo pensamento que apareceu. Você pode registrar o quanto acreditou nele, as emoções, o comportamento e a consequência. Também dá para escrever uma explicação alternativa e reavaliar as emoções. Se o pensamento voltar, toque em Tive esse pensamento de novo para ligar a repetição ao registro anterior. Na dúvida sobre o exercício, converse com sua profissional.' },
  {
    id: 'exemplo-pensamento',
    title: 'Exemplo fictício de Pensamento preenchido',
    text: [
      'Exemplo fictício de Pensamento preenchido',
      'Dia da situação — 01/12/2026.',
      'Situação — Mandei uma sugestão no grupo do trabalho e ninguém respondeu naquele dia.',
      'Pensamento automático — “Minha ideia deve ter sido ruim.”',
      'O quanto acredito nesse pensamento — 7 de 10.',
      'Emoções — Outra (Insegurança), 7 de 10.',
      'Comportamento — Parei de participar da conversa.',
      'Consequência — Fiquei pensando na mensagem durante a tarde.',
      'Explicação alternativa — “Talvez as pessoas ainda não tenham tido tempo de ler. Posso retomar o assunto amanhã.”',
      'Como me sinto agora — Insegurança, 4 de 10.',
    ].join('\n\n'),
  },
  { id: 'tensao', title: 'Tensão', text: 'Na aba Tensão, você pode anotar como foi o episódio, a intensidade e o que aconteceu. Sua profissional vê essa área quando você libera o acesso. Se tiver dúvida sobre o exercício, converse com ela.' },
  { id: 'acao', title: 'Ação', text: 'Na aba Ação, você pode planejar algo de Prazer, Conexão ou Realização. Depois, toque em “Conta como foi?” para avaliar. Se não aconteceu, escolha “Não deu desta vez”. Com Linguagem direta, os botões aparecem como “Avaliar ação” e “Não realizada”. Você pode corrigir a avaliação no mesmo dia.' },
  { id: 'agenda', title: 'Consultas e ciclo', text: 'Na agenda, você encontra as datas e os horários das consultas. O ciclo muda no horário marcado para a sessão, então o dia da consulta pode aparecer nos dois ciclos. Enquanto estiver sem consulta marcada, você pode acompanhar os registros por semana.' },
  { id: 'pauta-da-sessao', title: 'Pauta da próxima sessão', text: 'Nos cartões que têm a opção, toque em Quero conversar na próxima sessão. Você pode marcar vários registros e retirar marcas da pauta atual pelo mesmo botão. A pauta fica em Meus registros. A psicóloga vê as prioridades no topo de Para ler para as áreas liberadas, com vínculo ativo e os aceites em dia. Marcar como lido mantém o registro na pauta até o ciclo virar, quando ela vai para o histórico.' },
  { id: 'planos', title: 'Meus Planos', text: 'Em Meus Planos, você pode criar perguntas e respondê-las quando uma situação acontecer. Sua psicóloga também pode criar um plano se vocês tiverem vínculo ativo, você liberar a área e os dois aceitarem o aviso correspondente. Você gerencia os planos que ficam na sua conta.' },
  { id: 'tarefas', title: 'Tarefas', text: 'Use Tarefas para anotar o que ficou combinado na consulta e escrever sua resposta. Sua profissional pode acompanhar o que você compartilhar. Se quiser editar a resposta, confira o prazo mostrado na tela.' },
  { id: 'buscar-registros', title: 'Buscar e filtrar registros', text: 'Abra Buscar nos registros. Você pode combinar texto, tipo, período, emoção e intensidade mínima. Se deixar todos os tipos desmarcados, a busca considera os tipos disponíveis.' },
  { id: 'ligar-registros', title: 'Ligar registros', text: 'Se você é paciente, abra o registro e procure Registros relacionados. Toque em Ligar a outro registro e escolha qual você quer ligar. Para abrir o registro ligado, toque no link. Se mudar de ideia, é só tocar em Desligar. A profissional pode abrir o registro ligado se tiver acesso às duas áreas.' },
  { id: 'mensagens', title: 'Mensagens privadas', text: 'Abra Mensagens para conversar por texto com sua profissional enquanto o vínculo estiver ativo e vocês tiverem aceitado o aviso da área. Combine com ela os horários de contato. Em uma urgência, procure atendimento de urgência.' },
  { id: 'comunidade', title: 'Comunidade', text: 'Se quiser participar e tiver 18 anos ou mais, escolha um apelido ou pseudônimo ao pedir para entrar na comunidade da sua psicóloga. Depois da aprovação, você pode ler postagens anteriores. Postagens e comentários passam por revisão humana. Você pode sair e pedir para voltar.' },
  { id: 'instalar', title: 'Instalar no celular', text: 'Dá para instalar o Faísca pelo navegador. No iPhone, abra o app no Safari, toque em Compartilhar e depois em Adicionar à Tela de Início. No iPhone, você precisa dessa instalação para receber notificações push. Para consultar os registros, tenha uma conexão com a internet.' },
  { id: 'seguranca', title: 'Segurança e privacidade', text: 'Em Conta, você pode gerenciar a senha e a verificação em duas etapas. Para sair de todos os aparelhos ou excluir a conta, confirme sua senha. A exclusão apaga os dados no aplicativo. O aviso de privacidade explica como funcionam as cópias de segurança e quem trata seus dados.' },
  { id: 'perguntas', title: 'Perguntas frequentes', text: 'Esqueci minha senha fica na tela Entrar e envia instruções por e-mail. Para dúvidas sobre a conta, contate suporte@minhafaisca.com.br. Para orientação clínica, converse com sua profissional.' },
] as const;

// Frases fixas da Faísquinha em volta dos trechos (DEC-150): tom acolhedor e breve, sem
// texto livre do modelo. Mudou aqui, mude também os testes e a SPEC "Ajuda com IA".
export const HELP_ANSWER_INTRO = 'Achei isto no guia:';
export const HELP_NO_SOURCE = {
  'sem-guia': 'Hmm, essa eu não encontrei no guia. Se for sobre o app, a equipe responde em suporte@minhafaisca.com.br. Se for sobre o tratamento, vale conversar com a sua profissional.',
  clinico: 'Isso é para conversar com a sua profissional, que conhece o seu caso. Aqui eu ajudo com o uso do app.',
  'fora-do-app': 'Essa eu não sei responder: eu ajudo só com o uso do Faísca. Se tiver uma dúvida sobre o app, pode me contar.',
  // Conversa com a própria Faísquinha (DEC-151): diz que é IA, para ninguém achar que é uma pessoa.
  saudacao: 'Oi! Eu sou a Faísquinha, a assistente de IA do Faísca. Posso explicar o que é o app, para que serve e o que dá para fazer nele. Também tiro dúvidas de uso com base no guia. O que você quer saber?',
  agradecimento: 'Que bom que ajudou! Se aparecer outra dúvida sobre o app, é só perguntar.',
} as const;

// A conferência do guia deve acompanhar mudanças na página pública.
export const HELP_PAGE_FINGERPRINT = '8c8fac1ba1e5de2c0ae1271ed614a5db713027a03fe9f7f6a5ebdefbab1c2dab';
