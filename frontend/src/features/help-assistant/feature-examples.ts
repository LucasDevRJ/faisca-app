// Dados públicos. O teste da Faísquinha confere a igualdade das duas cópias usadas nos deploys.
export const FEATURE_EXAMPLES = [
  {
    id: "exemplo-uso-editar-registro", title: "Editar um registro", group: "Registros no dia a dia",
    aliases: "corrigir, editar, excluir, prazo",
    fields: [
      ["Situação","Você percebeu um erro num episódio de tensão que registrou hoje."],
      ["Como usar","Abra o episódio em Tensão e use Editar enquanto o prazo estiver aberto."],
      ["O que aparece","A versão corrigida aparece no cartão. Atividades finalizadas e registros com prazo encerrado seguem as regras da área."],
    ],
  },
  {
    id: "exemplo-uso-pensamento-repetido", title: "Registrar um pensamento repetido", group: "Registros no dia a dia",
    aliases: "tive esse pensamento de novo, RPD repetição",
    fields: [
      ["Situação","Um pensamento já anotado voltou em outra situação."],
      ["Como usar","Abra o pensamento anterior e toque em Tive esse pensamento de novo. Preencha a situação atual."],
      ["O que aparece","O Faísca mostra a ligação de repetição nos dois registros."],
    ],
  },
  {
    id: "exemplo-uso-explicacao-alternativa", title: "Acrescentar uma explicação alternativa", group: "Registros no dia a dia",
    aliases: "RPD, alternativa depois, reavaliar emoções",
    fields: [
      ["Situação","Você quer guardar outra forma de olhar para uma situação que já registrou."],
      ["Como usar","No dia do registro, abra o pensamento e toque em Editar. Depois desse dia, use Adicionar explicação alternativa se o pensamento ainda estiver sem alternativa e dentro do prazo mostrado. Se quiser, anote como se sente agora."],
      ["O que aparece","O cartão mostra a alternativa e, quando informadas, as intensidades antes e depois."],
    ],
  },
  {
    id: "exemplo-uso-ligar-registros", title: "Ligar e abrir registros relacionados", group: "Registros no dia a dia",
    aliases: "ligações, desligar registro, navegar para registro, link interno",
    fields: [
      ["Situação","Uma caminhada e um Pensamento fazem parte da mesma história."],
      ["Como usar","No cartão da Atividade, use Ligar a outro registro, escolha o Pensamento e confirme. Toque no item ligado para abri-lo."],
      ["O que aparece","A ligação aparece nos dois registros. Você pode desligá-los pelo cartão. A profissional precisa de acesso às duas áreas."],
    ],
  },
  {
    id: "exemplo-uso-buscar-registros", title: "Buscar e filtrar registros", group: "Registros no dia a dia",
    aliases: "filtros, emoção, intensidade, pesquisa",
    fields: [
      ["Situação","Você quer encontrar o pensamento fictício sobre o trabalho."],
      ["Como usar","Abra Buscar nos registros, marque Pensamentos e escolha o período. Experimente trabalho como termo e Insegurança na emoção, se foi assim que ela foi registrada."],
      ["O que aparece","Os resultados que atenderem aos filtros podem ser abertos no registro original."],
    ],
  },
  {
    id: "exemplo-uso-pauta", title: "Montar a pauta da próxima sessão", group: "Registros no dia a dia",
    aliases: "prioridade, ler primeiro, quero conversar, histórico",
    fields: [
      ["Situação","Você quer conversar sobre uma Atividade na próxima sessão."],
      ["Como usar","No cartão com a opção, toque em Quero conversar na próxima sessão."],
      ["O que aparece","A psicóloga vê a prioridade no topo de Para ler, conforme vínculo, áreas compartilhadas e aceites. Ao virar o ciclo, a pauta fica no histórico."],
    ],
  },
  {
    id: "exemplo-uso-destacar-atividade", title: "Destacar uma atividade para leitura", group: "Registros no dia a dia",
    aliases: "destaque, destacar de novo, chamar atenção",
    fields: [
      ["Situação","Uma Atividade tem um comentário que você gostaria que a profissional lesse."],
      ["Como usar","Se ela tem acesso a Atividades, toque em Destacar para a profissional no cartão."],
      ["O que aparece","A atividade entra em Para ler. Você pode tirar o destaque ou pedir nova leitura quando essa opção estiver disponível."],
    ],
  },
  {
    id: "exemplo-uso-fotos", title: "Anexar fotos a um registro", group: "Registros no dia a dia",
    aliases: "foto de atividade, foto na ação, galeria, remoção",
    fields: [
      ["Situação","Você quer guardar uma foto fictícia do parque onde caminhou."],
      ["Como usar","No cartão de Atividades ou Ação, use Adicionar fotos quando o controle estiver disponível. Confira o prazo e as permissões da área."],
      ["O que aparece","A foto aparece no próprio cartão. A visualização profissional depende da liberação de fotos e dos aceites."],
    ],
  },
  {
    id: "exemplo-uso-midia", title: "Anexar vídeo ou GIF", group: "Registros no dia a dia",
    aliases: "vídeo, gif, áudio, arquivo, upload",
    fields: [
      ["Situação","Você tem um vídeo curto de uma caminhada."],
      ["Como usar","Se o botão de vídeo estiver disponível, escolha um MP4 ou MOV. A opção de GIF é de Atividades. Para vídeo, decida se quer manter o áudio quando essa opção aparecer."],
      ["O que aparece","O cartão mostra o anexo depois do processamento. Os prazos e as permissões dependem da área."],
    ],
  },
  {
    id: "exemplo-uso-editar-acao", title: "Corrigir uma Ação avaliada", group: "Registros no dia a dia",
    aliases: "corrigir ação, conta como foi, nota trocada",
    fields: [
      ["Situação","Hoje você avaliou uma Ação e percebeu que trocou as notas."],
      ["Como usar","Use Corrigir ação no cartão enquanto a correção estiver disponível."],
      ["O que aparece","As notas corrigidas aparecem no cartão. O prazo usa o dia original da avaliação."],
    ],
  },
  {
    id: "exemplo-uso-administrar-plano", title: "Gerenciar um plano e seus registros", group: "Registros no dia a dia",
    aliases: "editar, encerrar, reabrir, apagar plano, perguntas novas",
    fields: [
      ["Situação","As perguntas do seu plano já não combinam com o que você quer observar."],
      ["Como usar","Em Meus Planos, edite as perguntas para os próximos registros. Se quiser fazer uma pausa, encerre o plano e reabra depois."],
      ["O que aparece","As respostas anteriores mantêm as perguntas originais. A exclusão do plano é para planos sem registros."],
    ],
  },
  {
    id: "exemplo-uso-acompanhar-tarefas", title: "Consultar o andamento de uma tarefa", group: "Registros no dia a dia",
    aliases: "responder, status de tarefa, tarefa combinada",
    fields: [
      ["Situação","Você combinou anotar uma situação até a próxima consulta."],
      ["Como usar","Em Tarefas, crie a atividade combinada e abra o cartão para registrar como foi."],
      ["O que aparece","A resposta fica junto da tarefa. A profissional pode ler se a área estiver liberada e os aceites estiverem em dia."],
    ],
  },
  {
    id: "exemplo-uso-graficos", title: "Ler gráficos dos registros", group: "Registros no dia a dia",
    aliases: "gráfico, evolução, notas, atividade, sono, tensão",
    fields: [
      ["Situação","Você quer conferir em quais dias avaliou a vontade antes e o prazer depois."],
      ["Como usar","Abra a área correspondente e selecione a semana ou ciclo para consultar o gráfico."],
      ["O que aparece","As notas aparecem no período selecionado. Quando houver tabela, ela oferece os mesmos valores em texto."],
    ],
  },
  {
    id: "exemplo-uso-ajuda", title: "Abrir a Faísquinha e conferir uma fonte", group: "Registros no dia a dia",
    aliases: "chat, ajuda com IA, guia, limpar conversa, consentimento",
    fields: [
      ["Situação","Você quer ver como fica um Pensamento preenchido."],
      ["Como usar","Abra Ajuda com IA, escreva a pergunta e toque em Autorizar e enviar. Abra o link da fonte na resposta."],
      ["O que aparece","O guia mostra o exemplo fictício. Você pode limpar a conversa no painel."],
    ],
  },
  {
    id: "exemplo-uso-opcoes-medicamentos", title: "Ativar as opções de registro de remédio", group: "Registros no dia a dia",
    aliases: "registrar se tomei, remédio do dia, anotar meus remédios",
    fields: [
      ["Situação","Você quer registrar se tomou como combinado e guardar suas anotações sobre o que sente."],
      ["Como usar","Em Conta, abra Sono e humor. Para a resposta do dia, ative Registrar se tomei o remédio. Para as anotações com histórico, ative Anotar meus remédios e o que sinto."],
      ["O que aparece","A primeira opção acrescenta uma pergunta no registro diário. A segunda abre Meus remédios e O que tenho sentido na aba Sono e humor."],
    ],
  },
  {
    id: "exemplo-uso-historico-medicamentos", title: "Anotar uma mudança e acompanhar o que sente", group: "Registros no dia a dia",
    aliases: "mudança de dose, histórico de remédios, como está agora, já passou",
    fields: [
      ["Situação","Você combinou uma mudança com a profissional e quer levá-la anotada à próxima consulta."],
      ["Como usar","Na aba Sono e humor, abra Meus remédios e registre a mudança conforme o que foi combinado. Em O que tenho sentido, use Como está agora para registrar uma intensidade do dia."],
      ["O que aparece","As datas aparecem nas respectivas linhas do tempo. A informação registra o que aconteceu para você conversar na consulta."],
    ],
  },
  {
    id: "exemplo-uso-sobre-mim-editar", title: "Editar Sobre mim", group: "Registros no dia a dia",
    aliases: "conta, objetivos, hábitos, sobre mim",
    fields: [
      ["Situação","Você quer deixar anotado um assunto para conversar na terapia."],
      ["Como usar","Em Conta, escreva em O que eu gostaria de trabalhar dentro de Sobre mim e salve."],
      ["O que aparece","A seção mostra o novo texto. A profissional pode ler quando a área estiver liberada e os aceites estiverem em dia."],
    ],
  },
  {
    id: "exemplo-uso-ciclo", title: "Alternar entre ciclo e semana", group: "Consultas e trabalho profissional",
    aliases: "ciclo da consulta, períodos, horário da consulta, semana",
    fields: [
      ["Situação","Sua sessão acontece na quarta-feira às 14h."],
      ["Como usar","Em Meus registros, escolha Ciclo para acompanhar o período entre sessões ou Semana para ver a semana civil. Use as setas para mudar de período."],
      ["O que aparece","O ciclo vira às 14h da sessão agendada. A semana segue outro recorte."],
    ],
  },
  {
    id: "exemplo-uso-remarcar-consulta", title: "Desmarcar, remarcar ou adicionar consulta", group: "Consultas e trabalho profissional",
    aliases: "agenda, consulta avulsa, desmarcação, remarcação",
    fields: [
      ["Situação","Você combinou trocar o horário de uma sessão futura."],
      ["Como usar","Em Consultas, encontre a sessão e use Remarcar. Para uma sessão extra, adicione uma consulta avulsa. Em Desmarcar e Remarcar, informe o motivo."],
      ["O que aparece","A agenda passa a mostrar a mudança, e o histórico conserva o estado da sessão."],
    ],
  },
  {
    id: "exemplo-uso-pausar-agenda", title: "Pausar ou retomar a agenda", group: "Consultas e trabalho profissional",
    aliases: "pausa, encerrar terapia, retomada",
    fields: [
      ["Situação","Você vai viajar e combinou um intervalo nas consultas."],
      ["Como usar","Em Consultas, escolha Pausar e indique quando começa. Se já souber, informe a data de volta. Para voltar antes do previsto, use Retomar agora."],
      ["O que aparece","Durante a pausa não entram sessões recorrentes. Você continua usando os registros."],
    ],
  },
  {
    id: "exemplo-uso-calendario", title: "Levar consultas ao calendário do aparelho", group: "Consultas e trabalho profissional",
    aliases: "calendário, arquivo ICS, baixar agenda, exportar",
    fields: [
      ["Situação","Você quer ver as consultas no calendário do celular."],
      ["Como usar","Em Consultas, toque em Adicionar à agenda do celular e importe o arquivo no calendário do aparelho."],
      ["O que aparece","O calendário recebe eventos com o nome Consulta."],
    ],
  },
  {
    id: "exemplo-uso-vincular", title: "Criar um vínculo com uma profissional", group: "Consultas e trabalho profissional",
    aliases: "código de vínculo, convite e-mail, psiquiatra, psicóloga",
    fields: [
      ["Situação","Você quer convidar sua profissional para acompanhar o Faísca."],
      ["Como usar","Em Conta, gere um código ou envie o convite por e-mail. A profissional usa o código em Meus pacientes ou abre o convite recebido."],
      ["O que aparece","Com o vínculo ativo, você escolhe quais áreas compartilhar."],
    ],
  },
  {
    id: "exemplo-uso-permissoes", title: "Liberar, retirar acesso ou desfazer vínculo", group: "Consultas e trabalho profissional",
    aliases: "quem me acompanha, compartilhamento, aceites, revogar",
    fields: [
      ["Situação","Você quer liberar Pensamentos e manter as outras áreas reservadas."],
      ["Como usar","Em Conta, abra Quem me acompanha. No cartão da profissional, marque Pensamentos e salve. Use a mesma seção para retirar a permissão ou desfazer o vínculo."],
      ["O que aparece","A profissional só lê o que estiver liberado e com os aceites aplicáveis em dia."],
    ],
  },
  {
    id: "exemplo-uso-para-ler", title: "Organizar a fila Para ler", group: "Consultas e trabalho profissional",
    aliases: "lido, atualizado, leitura, marcar como lido",
    fields: [
      ["Situação","A psicóloga quer ler o que foi acrescentado desde a última vez."],
      ["Como usar","Em Meus pacientes, abra a página do paciente e a lista Para ler. Abra um registro e use Marcar como lido."],
      ["O que aparece","A marca pertence à profissional. Se um registro mudar, ele pode voltar para a fila."],
    ],
  },
  {
    id: "exemplo-uso-recibos", title: "Combinar a exibição das marcas de leitura", group: "Consultas e trabalho profissional",
    aliases: "mostrar lido ao paciente, pedido, recibo de leitura",
    fields: [
      ["Situação","O paciente quer ver a data em que a profissional marcou um registro como lido."],
      ["Como usar","O paciente faz o pedido no vínculo. A profissional decide se ativa a exibição para essa pessoa."],
      ["O que aparece","Com a opção ativada, o paciente pode ver a data da marca de leitura dos registros."],
    ],
  },
  {
    id: "exemplo-uso-resumo-periodo", title: "Consultar o resumo do período", group: "Consultas e trabalho profissional",
    aliases: "comparar períodos, resumo em números, psiquiatra",
    fields: [
      ["Situação","A psiquiatra quer conferir quantos dias têm registro no período."],
      ["Como usar","Abra a página do paciente e confira o cartão de resumo no período selecionado."],
      ["O que aparece","O cartão mostra números das áreas compartilhadas e compara com o período anterior de duração equivalente."],
    ],
  },
  {
    id: "exemplo-uso-buscar-profissional", title: "Buscar nos registros de um paciente", group: "Consultas e trabalho profissional",
    aliases: "busca profissional, busca da psicóloga, filtros na página do paciente",
    fields: [
      ["Situação","A profissional quer encontrar uma Atividade de um período anterior."],
      ["Como usar","Em Meus pacientes, abra a página da pessoa vinculada e use Buscar nos registros. Escolha Atividades, um período e um termo."],
      ["O que aparece","A busca profissional só encontra registros de áreas liberadas e com os aceites aplicáveis em dia."],
    ],
  },
  {
    id: "exemplo-uso-psicologa-cria-plano", title: "Criar um plano pela conta da psicóloga", group: "Consultas e trabalho profissional",
    aliases: "plano para paciente, profissional, criar plano",
    fields: [
      ["Situação","A psicóloga e o paciente combinaram duas perguntas para observar uma situação."],
      ["Como usar","Com vínculo ativo, Meus Planos liberado e aceites em dia, a psicóloga abre Meus Planos na página do paciente e cria o plano."],
      ["O que aparece","O plano fica na conta do paciente. Ele pode registrar as respostas e administrar o plano."],
    ],
  },
  {
    id: "exemplo-uso-mural-profissional", title: "Publicar um aviso para pacientes vinculados", group: "Consultas e trabalho profissional",
    aliases: "mural, aviso da profissional, aviso de recesso",
    fields: [
      ["Situação","A psicóloga quer avisar sobre o recesso."],
      ["Como usar","No perfil profissional, abra Mural e publique um aviso breve com as datas."],
      ["O que aparece","As pessoas vinculadas veem o aviso. Ele é de mão única."],
    ],
  },
  {
    id: "exemplo-uso-troca-agenda", title: "Mudar horário ou frequência das próximas consultas", group: "Consultas e trabalho profissional",
    aliases: "consultas, frequência, agenda, mudar dia",
    fields: [
      ["Situação","Vocês passaram de consultas semanais para quinzenais."],
      ["Como usar","Em Consultas, abra as opções da agenda recorrente. Indique quando a nova agenda começa, o horário e A cada duas semanas."],
      ["O que aparece","As novas sessões seguem a frequência escolhida. As sessões anteriores continuam no histórico."],
    ],
  },
  {
    id: "exemplo-uso-ler-avisos", title: "Ler os avisos da profissional", group: "Mensagens e comunidade",
    aliases: "avisos de pacientes, ler mural, comunicado da psicóloga",
    fields: [
      ["Situação","A psicóloga publicou as datas em que estará de recesso."],
      ["Como usar","No perfil de paciente, abra Meus registros. Quando o cartão de avisos aparecer, toque em Ver avisos."],
      ["O que aparece","O aviso fica disponível para leitura. Para tratar de um assunto particular, confira a conversa com sua profissional em Mensagens."],
    ],
  },
  {
    id: "exemplo-uso-mensagens", title: "Enviar uma mensagem privada", group: "Mensagens e comunidade",
    aliases: "mensagem de texto, responder, assunto, chat com profissional",
    fields: [
      ["Situação","O paciente quer confirmar o horário da próxima consulta."],
      ["Como usar","Abra Mensagens e o vínculo ativo, escolha o assunto e escreva uma mensagem. Se responder a uma mensagem, a resposta segue o assunto dela."],
      ["O que aparece","Só as duas pessoas do vínculo veem a conversa, com os aceites da área em dia."],
    ],
  },
  {
    id: "exemplo-uso-mensagem-registro", title: "Enviar uma mensagem sobre um registro", group: "Mensagens e comunidade",
    aliases: "apontar registro, link para profissional, assunto sobre um registro",
    fields: [
      ["Situação","O paciente quer mencionar um Pensamento em uma mensagem à psicóloga."],
      ["Como usar","Se a profissional permitir receber referências e Pensamentos estiver compartilhado, escolha Sobre um registro em Mensagens e selecione o Pensamento."],
      ["O que aparece","A referência aparece para a profissional enquanto ela tiver acesso à área e os aceites estiverem em dia."],
    ],
  },
  {
    id: "exemplo-uso-abrir-comunidade", title: "Criar uma comunidade de apoio", group: "Mensagens e comunidade",
    aliases: "comunidade da psicóloga, criar, comunidade de pacientes",
    fields: [
      ["Situação","A psicóloga quer oferecer um espaço opcional para pacientes vinculados."],
      ["Como usar","Com o perfil de psicóloga, abra a área de Comunidade e siga os passos para criar a sua."],
      ["O que aparece","Quem tem vínculo ativo e cumpre os requisitos pode pedir para participar."],
    ],
  },
  {
    id: "exemplo-uso-convitar-comunidade", title: "Convidar para a comunidade de apoio", group: "Mensagens e comunidade",
    aliases: "convite para comunidade, aceitar convite, psicóloga, membro",
    fields: [
      ["Situação","Uma pessoa adulta com vínculo ativo quer participar e a psicóloga prefere convidá-la."],
      ["Como usar","Na gestão da comunidade, a psicóloga convida a pessoa vinculada. A pessoa abre o convite, escolhe um nome de exibição, confirma ter 18 anos ou mais, aceita as regras e toca em Aceitar e entrar."],
      ["O que aparece","Ao aceitar o convite, a participação fica ativa. Já um pedido de entrada precisa de aprovação."],
    ],
  },
  {
    id: "exemplo-uso-participar-comunidade", title: "Entrar, sair e voltar à comunidade", group: "Mensagens e comunidade",
    aliases: "apelido, pseudônimo, boas-vindas, histórico de postagens",
    fields: [
      ["Situação","Uma pessoa adulta quer participar usando um pseudônimo."],
      ["Como usar","Peça para entrar, escolha o nome de exibição e selecione se quer uma mensagem de boas-vindas, quando oferecida."],
      ["O que aparece","Depois da aprovação, a pessoa pode ver publicações anteriores. Se sair, pode voltar a solicitar a entrada."],
    ],
  },
  {
    id: "exemplo-uso-publicar-comunidade", title: "Publicar, comentar ou denunciar na comunidade", group: "Mensagens e comunidade",
    aliases: "feed, moderação, reportagem, regras, postagem",
    fields: [
      ["Situação","Uma pessoa quer publicar uma recomendação de leitura ou relatar uma publicação inadequada."],
      ["Como usar","Confira as opções de publicação da comunidade. Ao escrever um post ou comentário, aguarde a revisão. Use a opção de denunciar quando necessário."],
      ["O que aparece","Postagens e comentários aparecem para os membros depois de aprovados. A denúncia segue para a revisão correspondente."],
    ],
  },
  {
    id: "exemplo-uso-moderar-comunidade", title: "Revisar conteúdo da comunidade", group: "Mensagens e comunidade",
    aliases: "aprovar, recusar, moderador, moderação humana",
    fields: [
      ["Situação","Há uma publicação de paciente aguardando revisão."],
      ["Como usar","O conteúdo vai para revisão da equipe por padrão. A psicóloga responsável pode ativar Ativar revisão por mim com a verificação em duas etapas ligada."],
      ["O que aparece","A publicação aprovada aparece no feed. A psicóloga revisa apenas o conteúdo permitido de pacientes da própria comunidade. A equipe revisa as publicações da psicóloga."],
    ],
  },
  {
    id: "exemplo-uso-ler-mural-equipe", title: "Ler os avisos da equipe do Faísca", group: "Mensagens e comunidade",
    aliases: "mural da equipe, avisos para profissionais, avisos da plataforma, já vi",
    fields: [
      ["Situação","A equipe do Faísca publicou uma orientação sobre uma atualização para profissionais."],
      ["Como usar","No perfil profissional, abra Meus pacientes. Se o cartão Avisos da equipe do Faísca estiver visível, toque em Ver avisos da equipe."],
      ["O que aparece","Ao abrir a lista, os novos avisos passam a constar como vistos para a sua conta. Eles são avisos de mão única da equipe."],
    ],
  },
  {
    id: "exemplo-uso-publicar-mural-equipe", title: "Publicar no mural da equipe do Faísca", group: "Mensagens e comunidade",
    aliases: "mural da equipe, suporte autorizado, publicar aviso para profissionais",
    fields: [
      ["Situação","Uma pessoa da equipe autorizada quer anunciar um horário de manutenção."],
      ["Como usar","Em Conta, com a autorização da equipe e a verificação em duas etapas ativa, toque em Abrir mural da equipe. Abra Novo aviso, escreva a mensagem e use Publicar aviso."],
      ["O que aparece","O aviso fica disponível para leitura pelas profissionais no cartão Avisos da equipe do Faísca."],
    ],
  },
  {
    id: "exemplo-uso-contato-equipe", title: "Usar Fale com a equipe", group: "Mensagens e comunidade",
    aliases: "contato, suporte, sugestão de profissional, formulário",
    fields: [
      ["Situação","Uma profissional quer sugerir uma correção no texto de ajuda."],
      ["Como usar","Em Conta, abra Fale com a equipe. Indique o tipo de contato e descreva a sugestão, usando um exemplo fictício."],
      ["O que aparece","O pedido vai para a equipe do Faísca."],
    ],
  },
  {
    id: "exemplo-uso-gerenciar-conteudo-comunidade", title: "Editar ou apagar uma publicação própria", group: "Mensagens e comunidade",
    aliases: "editar post, apagar postagem, comentário, moderação",
    fields: [
      ["Situação","Você percebeu um erro em um comentário que escreveu."],
      ["Como usar","Na comunidade, abra Seu conteúdo e escolha Editar no comentário. Use Apagar meu conteúdo se decidiu retirá-lo."],
      ["O que aparece","O trecho editado volta à revisão. Ao apagar, a indicação genérica pode permanecer para preservar as respostas."],
    ],
  },
  {
    id: "exemplo-uso-encerrar-mensagens", title: "Entender o acesso às mensagens quando o vínculo termina", group: "Mensagens e comunidade",
    aliases: "deixar de conversar, fim do vínculo, conversa, mensagens privadas",
    fields: [
      ["Situação","Você deixou de compartilhar seus registros ou terminou o acompanhamento."],
      ["Como usar","Para continuar conversando sem compartilhar uma área, ajuste só a permissão dessa área em Conta. Para encerrar o vínculo, use Desfazer o vínculo."],
      ["O que aparece","Mensagens têm acesso próprio. Terminar o vínculo bloqueia o acesso das duas pessoas à conversa."],
    ],
  },
  {
    id: "exemplo-uso-cadastro", title: "Criar e confirmar uma conta", group: "Conta, preferências e acesso",
    aliases: "cadastro, entrar, login, confirmação de e-mail, senha",
    fields: [
      ["Situação","Uma pessoa quer começar pelo perfil de paciente."],
      ["Como usar","Em Criar conta, informe os dados da conta, escolha o perfil e leia o aviso de privacidade. Abra o link recebido, informe a senha escolhida nesse cadastro e toque em Confirmar e-mail."],
      ["O que aparece","Depois da confirmação, a pessoa pode entrar no perfil escolhido."],
    ],
  },
  {
    id: "exemplo-uso-perfis", title: "Alternar entre paciente e profissional", group: "Conta, preferências e acesso",
    aliases: "dois perfis, meus registros, meus pacientes",
    fields: [
      ["Situação","Uma psicóloga também usa o Faísca para fazer registros próprios."],
      ["Como usar","Ative o segundo perfil em Conta, se necessário, e use a opção para alternar entre Meus registros e Meus pacientes."],
      ["O que aparece","Meus registros abre os dados da própria conta. Meus pacientes abre os vínculos profissionais."],
    ],
  },
  {
    id: "exemplo-uso-perfil", title: "Ajustar nome, foto ou conselho profissional", group: "Conta, preferências e acesso",
    aliases: "perfil, avatar, nome, conselho, CRP, CRM",
    fields: [
      ["Situação","Uma profissional quer trocar sua foto e informar o número do conselho."],
      ["Como usar","Em Conta, abra Seu perfil e ajuste os campos disponíveis para o perfil. Salve as alterações."],
      ["O que aparece","O perfil atualizado aparece onde essas informações são compartilhadas no Faísca."],
    ],
  },
  {
    id: "exemplo-uso-personalizacao", title: "Escolher tema, paleta e cor de destaque", group: "Conta, preferências e acesso",
    aliases: "claro, escuro, automático, paleta, cor, sálvia",
    fields: [
      ["Situação","Você quer usar o tema escuro com a paleta Oceano."],
      ["Como usar","Use o seletor de tema e, em Conta → Personalização, teste a paleta ou a cor de destaque. Salve quando gostar."],
      ["O que aparece","As cores mudam na prévia e a opção salva passa a ser usada."],
    ],
  },
  {
    id: "exemplo-uso-atalhos", title: "Fixar atalhos no início", group: "Conta, preferências e acesso",
    aliases: "meus atalhos, acessos rápidos, personalizar início",
    fields: [
      ["Situação","Você abre Pensamentos e Buscar nos registros com frequência."],
      ["Como usar","Em Conta → Personalização → Personalizar início, fixe até três atalhos."],
      ["O que aparece","Os atalhos escolhidos aparecem em Meus registros neste navegador."],
    ],
  },
  {
    id: "exemplo-uso-cartoes", title: "Reordenar os cartões de início", group: "Conta, preferências e acesso",
    aliases: "personalizar cartões, esconder, gráfico recolhido",
    fields: [
      ["Situação","Você prefere ver Sono e humor de hoje antes do cartão Consultas."],
      ["Como usar","Em Conta → Personalização, abra Cartões do início e mude a ordem ou a visibilidade dos cartões."],
      ["O que aparece","Meus registros usa a configuração salva neste navegador."],
    ],
  },
  {
    id: "exemplo-uso-acessibilidade", title: "Ajustar a apresentação e os formulários", group: "Conta, preferências e acesso",
    aliases: "leitura confortável, linguagem direta, uma coisa por vez, sem pressão, movimento",
    fields: [
      ["Situação","Você prefere preencher Pensamentos em passos curtos."],
      ["Como usar","Em Conta → Acessibilidade, ative Uma coisa por vez. Experimente também Leitura confortável, Linguagem direta, Sem pressão de tempo ou os níveis de Animações."],
      ["O que aparece","Os formulários e a interface usam suas preferências de acessibilidade."],
    ],
  },
  {
    id: "exemplo-uso-som", title: "Configurar som e vibração ao salvar", group: "Conta, preferências e acesso",
    aliases: "sons, vibração, volume, gota",
    fields: [
      ["Situação","Você quer ouvir um retorno discreto ao concluir uma Atividade."],
      ["Como usar","Em Conta → Acessibilidade → Sons e vibração, escolha um som, ajuste o volume e ouça a prévia antes de ativar."],
      ["O que aparece","O retorno usa a configuração do aparelho nos momentos de confirmação em que está disponível."],
    ],
  },
  {
    id: "exemplo-uso-lembretes", title: "Configurar ou pausar lembretes", group: "Conta, preferências e acesso",
    aliases: "lembrete de consulta, pendência, horário de silêncio, push",
    fields: [
      ["Situação","Você quer receber lembretes, mas ter um intervalo sem notificações à noite."],
      ["Como usar","Em Conta → Notificações, escolha o canal dos lembretes e ajuste o horário de silêncio. Se precisar, pause até uma data."],
      ["O que aparece","Os lembretes seguem essas preferências. A pausa termina na data escolhida."],
    ],
  },
  {
    id: "exemplo-uso-avisos-notificacoes", title: "Ajustar avisos de mensagens e novidades", group: "Conta, preferências e acesso",
    aliases: "notificação, e-mail de novidade, aviso de mensagem, silenciar",
    fields: [
      ["Situação","Você quer receber avisos de mensagens no aparelho e desligar os e-mails de novidades."],
      ["Como usar","Em Conta → Notificações, abra cada preferência e salve os canais desejados."],
      ["O que aparece","Mensagens e novidades têm controles próprios. A conversa continua acessível em Mensagens."],
    ],
  },
  {
    id: "exemplo-uso-novidades", title: "Revisitar uma novidade do aplicativo", group: "Conta, preferências e acesso",
    aliases: "o que há de novo, card de novidade, atualização",
    fields: [
      ["Situação","Você fechou o cartão que apresentava um recurso e quer consultá-lo."],
      ["Como usar","Em Conta, procure Novidades do Faísca e escolha Ver o que há de novo. Encontre o anúncio pelo assunto."],
      ["O que aparece","O histórico mostra as novidades disponíveis para seu perfil."],
    ],
  },
  {
    id: "exemplo-uso-senha", title: "Trocar ou recuperar a senha", group: "Conta, preferências e acesso",
    aliases: "esqueci minha senha, redefinir, senha nova",
    fields: [
      ["Situação","Você esqueceu sua senha e precisa voltar ao Faísca."],
      ["Como usar","Na tela Entrar, use Esqueci minha senha e siga o link recebido. Se estiver com a sessão aberta e souber a senha atual, use Conta para trocar."],
      ["O que aparece","Depois de confirmar uma senha nova, ela passa a ser usada no próximo acesso."],
    ],
  },
  {
    id: "exemplo-uso-duas-etapas", title: "Ativar verificação em duas etapas", group: "Conta, preferências e acesso",
    aliases: "2FA, autenticador, códigos de recuperação, segurança",
    fields: [
      ["Situação","Você quer pedir um código adicional ao entrar."],
      ["Como usar","Em Conta → Segurança, abra a verificação em duas etapas, escolha um método e confirme conforme as instruções. Guarde os códigos de recuperação."],
      ["O que aparece","Nos próximos acessos, a tela pede senha e depois a verificação."],
    ],
  },
  {
    id: "exemplo-uso-sessoes", title: "Sair de todos os aparelhos", group: "Conta, preferências e acesso",
    aliases: "fechar sessões, dispositivos, aviso de login, logout",
    fields: [
      ["Situação","Você deixou sua conta aberta em outro aparelho."],
      ["Como usar","Em Conta, escolha Sair de todos os aparelhos e confirme com a senha. Em Segurança, você também pode conferir a preferência de aviso de login."],
      ["O que aparece","Todas as sessões dessa conta são encerradas, inclusive a atual."],
    ],
  },
  {
    id: "exemplo-uso-privacidade", title: "Ler o aviso e gerenciar aceites", group: "Conta, preferências e acesso",
    aliases: "privacidade, dados, aceite novo, área bloqueada",
    fields: [
      ["Situação","Ao abrir uma área, aparece um aviso de privacidade atualizado."],
      ["Como usar","Leia a versão apresentada e confira o que ela cobre antes de aceitar. Em Conta, as permissões de compartilhamento continuam por área e vínculo."],
      ["O que aparece","Os aceites exigidos liberam o uso da área conforme o seu perfil."],
    ],
  },
  {
    id: "exemplo-uso-excluir-conta", title: "Excluir a própria conta", group: "Conta, preferências e acesso",
    aliases: "apagar conta, exclusão, senha, dados",
    fields: [
      ["Situação","Uma pessoa decidiu deixar de usar o Faísca e apagar a conta."],
      ["Como usar","Em Conta, localize Excluir conta, leia o que será removido e confirme apenas se decidiu continuar."],
      ["O que aparece","A conta e o acesso pelo app são encerrados. Os detalhes sobre cópias estão no aviso de privacidade."],
    ],
  },
  {
    id: "exemplo-uso-baixar-dados", title: "Baixar meus dados", group: "Conta, preferências e acesso",
    aliases: "cópia, exportar, ZIP, JSON, HTML offline, portabilidade, baixar registros",
    fields: [
      ["Situação","Você quer guardar uma cópia pessoal de tudo o que registrou ao longo do uso do Faísca."],
      ["Como usar","Em Conta, abra Baixar meus dados, confirme sua senha e a verificação em duas etapas se estiver ligada. Escolha baixar o ZIP completo ou por partes."],
      ["O que aparece","Um arquivo ZIP com dados em JSON, uma página HTML de leitura sem internet e os anexos disponíveis. Guarde-o em um lugar privado."],
    ],
  },
  {
    id: "exemplo-uso-compartilhar-faisca", title: "Convidar alguém a conhecer o Faísca", group: "Conta, preferências e acesso",
    aliases: "compartilhar aplicativo, convite, whatsapp, copiar convite",
    fields: [
      ["Situação","Você quer mandar o link do app a uma pessoa amiga."],
      ["Como usar","Em Conta, use Compartilhar o Faísca. Escolha o aplicativo no menu do aparelho ou copie o convite."],
      ["O que aparece","A mensagem descreve a plataforma e inclui o link público, sem dados da sua conta."],
    ],
  },
  {
    id: "exemplo-uso-instalar", title: "Instalar o Faísca na tela inicial", group: "Conta, preferências e acesso",
    aliases: "PWA, instalar, iPhone, Android, adicionar à tela",
    fields: [
      ["Situação","Você quer abrir o Faísca pelo ícone na tela inicial."],
      ["Como usar","No iPhone, abra no Safari e use Compartilhar → Adicionar à Tela de Início. No Android, procure Instalar no menu do navegador."],
      ["O que aparece","O ícone passa a abrir o Faísca no aparelho."],
    ],
  },
  {
    id: "exemplo-uso-ditado", title: "Ditar um texto pelo teclado", group: "Conta, preferências e acesso",
    aliases: "voz, ditar, microfone, gboard, teclado Samsung",
    fields: [
      ["Situação","Você prefere falar uma frase para preencher o campo Situação."],
      ["Como usar","Abra o teclado no campo, use o microfone do teclado do aparelho e revise o texto inserido antes de salvar."],
      ["O que aparece","O campo recebe o texto transcrito. Você pode corrigi-lo como qualquer outro texto."],
    ],
  },
] as const;
