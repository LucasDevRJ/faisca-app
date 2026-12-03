// Dados públicos. O teste da Faísquinha confere a igualdade das duas cópias usadas nos deploys.
export const RECORD_EXAMPLES = [
  {
    id: "exemplo-pensamento", title: "Exemplo fictício de Pensamento preenchido", group: "Rotina e bem-estar",
    aliases: "pensamento, pensamento automático, RPD preenchido",
    fields: [
      ["Dia da situação","01/12/2026."],
      ["Situação","Mandei uma sugestão no grupo do trabalho e ninguém respondeu naquele dia."],
      ["Pensamento automático","“Minha ideia deve ter sido ruim.”"],
      ["O quanto acredito nesse pensamento","7 de 10."],
      ["Emoções","Outra (Insegurança), 7 de 10."],
      ["Comportamento","Parei de participar da conversa."],
      ["Consequência","Fiquei pensando na mensagem durante a tarde."],
      ["Explicação alternativa","“Talvez as pessoas ainda não tenham tido tempo de ler. Posso retomar o assunto amanhã.”"],
      ["Como me sinto agora","Insegurança, 4 de 10."],
    ],
  },
  {
    id: "exemplo-atividade", title: "Atividade avaliada", group: "Rotina e bem-estar",
    aliases: "atividade feita, registro de atividade",
    fields: [
      ["Dia","01/12/2026"],
      ["Atividade","Caminhada no parque"],
      ["Vontade antes","4 de 10"],
      ["Prazer","7 de 10"],
      ["Realização","6 de 10"],
      ["Comentário","Caminhei por quinze minutos depois do trabalho."],
    ],
  },
  {
    id: "exemplo-atividade-planejada", title: "Atividade planejada", group: "Rotina e bem-estar",
    aliases: "planejar atividade, atividade pendente",
    fields: [
      ["Dia","A próxima quarta-feira, se estiver no período disponível."],
      ["Atividade","Organizar a mesa por dez minutos."],
      ["Estado","Planejada. A vontade antes ainda está em branco."],
    ],
  },
  {
    id: "exemplo-atividade-pendente", title: "Atividade com vontade registrada", group: "Rotina e bem-estar",
    aliases: "vou fazer, atividade pendente, vontade antes",
    fields: [
      ["Dia","Uma quarta-feira no período disponível."],
      ["Atividade","Organizar a mesa por dez minutos."],
      ["Opção","Vou fazer, e já sei a vontade."],
      ["Vontade antes","4 de 10."],
    ],
  },
  {
    id: "exemplo-atividade-nao-aconteceu", title: "Atividade que não aconteceu", group: "Rotina e bem-estar",
    aliases: "atividade não realizada",
    fields: [
      ["Dia","01/12/2026"],
      ["Atividade","Ir à biblioteca."],
      ["Estado","Não aconteceu."],
      ["Comentário","O ônibus atrasou e a biblioteca já estava fechada."],
    ],
  },
  {
    id: "exemplo-tensao", title: "Episódio de tensão", group: "Rotina e bem-estar",
    aliases: "episódio, tensão, vontade de vocalizar",
    fields: [
      ["Dia e hora","01/12/2026, às 14h."],
      ["Situação","Havia muito barulho enquanto eu esperava na fila."],
      ["Tensão","6 de 10."],
      ["Vontade de vocalizar","3 de 10."],
      ["O que fiz","Esperei do lado de fora por alguns minutos e voltei."],
      ["O que aconteceu depois","Quando voltei, a fila já estava menor."],
    ],
  },
  {
    id: "exemplo-acao", title: "Ação avaliada", group: "Rotina e bem-estar",
    aliases: "conta como foi, ação, ação feita",
    fields: [
      ["Dia","01/12/2026"],
      ["Ação","Ligar para uma pessoa amiga."],
      ["Tipo","Conexão."],
      ["Esperava","5 de 10."],
      ["Prazer","7 de 10."],
      ["Realização","6 de 10."],
      ["Observação","Conversamos por dez minutos no fim do dia."],
    ],
  },
  {
    id: "exemplo-acao-planejada", title: "Ação planejada", group: "Rotina e bem-estar",
    aliases: "vou fazer, planejar ação",
    fields: [
      ["Dia","Amanhã."],
      ["Ação","Ler dez páginas."],
      ["Tipo","Prazer."],
      ["Esperava","6 de 10."],
    ],
  },
  {
    id: "exemplo-acao-nao-realizada", title: "Ação não realizada", group: "Rotina e bem-estar",
    aliases: "não deu desta vez",
    fields: [
      ["Dia","01/12/2026."],
      ["Ação planejada","Ler dez páginas."],
      ["Tipo","Prazer."],
      ["Esperava","6 de 10."],
      ["Desfecho","No dia, marquei Não deu desta vez e anotei que cheguei em casa tarde."],
    ],
  },
  {
    id: "exemplo-consulta", title: "Agenda de consultas", group: "Consultas e acompanhamento",
    aliases: "agendar consulta, consulta recorrente, agenda",
    fields: [
      ["Primeira consulta","02/12/2026 (quarta-feira)."],
      ["Hora","14h."],
      ["Frequência","A cada duas semanas."],
      ["O que aparece","A agenda prevê a próxima consulta para uma quarta-feira duas semanas depois, no mesmo horário."],
    ],
  },
  {
    id: "exemplo-plano", title: "Plano de ação", group: "Consultas e acompanhamento",
    aliases: "meus planos, novo plano, perguntas do plano",
    fields: [
      ["Nome","Quando eu adiar uma tarefa simples."],
      ["Perguntas","O que aconteceu antes? O que eu fiz? Como ficou depois?"],
    ],
  },
  {
    id: "exemplo-registro-plano", title: "Registro de um plano", group: "Consultas e acompanhamento",
    aliases: "registrar no plano, resposta de plano",
    fields: [
      ["Plano","Quando eu adiar uma tarefa simples."],
      ["Dia e hora","01/12/2026, às 18h."],
      ["O que aconteceu antes?","Deixei a louça na pia e comecei a ver vídeos."],
      ["O que eu fiz?","Lavei os copos e guardei os pratos."],
      ["Como ficou depois?","Ainda tinha coisa para lavar, mas a pia ficou mais livre."],
    ],
  },
  {
    id: "exemplo-tarefa", title: "Tarefa respondida", group: "Consultas e acompanhamento",
    aliases: "tarefa da consulta, registrar resposta",
    fields: [
      ["Tarefa","Anotar uma situação em que consegui fazer uma pausa."],
      ["Combinado","Anotar o que aconteceu e o que fiz."],
      ["Como você quer responder?","Responder."],
      ["Resposta","Antes de responder a um e-mail, fiz uma pausa para beber água. Voltei à mensagem cinco minutos depois."],
    ],
  },
  {
    id: "exemplo-sobre-mim", title: "Sobre mim preenchido", group: "Consultas e acompanhamento",
    aliases: "perfil, sobre mim, o que gostaria de trabalhar, ajuda",
    fields: [
      ["Sobre mim","Gosto de caminhar no fim da tarde e tenho uma rotina de trabalho variável."],
      ["O que eu gostaria de trabalhar","Quero conversar sobre a dificuldade de fazer pausas durante o dia."],
      ["Hábitos que quero deixar (ou já deixei)","Quero deixar de adiar as pausas para depois de terminar tudo."],
    ],
  },
  {
    id: "exemplo-sono-humor", title: "Sono e humor", group: "Sono e remédios",
    aliases: "horas de sono, dia, nota do humor",
    fields: [
      ["Dia em que acordei","01/12/2026"],
      ["Deitei","23h30."],
      ["Acordei","7h."],
      ["Horas calculadas","7h30."],
      ["Sono","6 de 10."],
      ["Humor","7 de 10."],
      ["Uma frase para o dia","Manhã tranquila, tarde corrida."],
    ],
  },
  {
    id: "exemplo-remedio-dia", title: "Remédio do dia", group: "Sono e remédios",
    aliases: "tomei, esqueci algum, adesão",
    fields: [
      ["Dia","01/12/2026"],
      ["Tomou o remédio como combinado?","Esqueci algum."],
      ["O que fica registrado","A resposta daquele dia. Nome, dose e horário têm campos próprios em Meus remédios."],
    ],
  },
  {
    id: "exemplo-meus-remedios", title: "Anotação de remédio", group: "Sono e remédios",
    aliases: "começou, mudança, dose, parou",
    fields: [
      ["Nome","Remédio fictício A."],
      ["Dose","Conforme a orientação já combinada."],
      ["Horário","Ao acordar."],
      ["Início","01/11/2026."],
      ["Mudança de exemplo","Em 15/11/2026, no histórico, marquei Mudou a dose para anotar uma mudança combinada na consulta."],
      ["Dose nova","Dose B (valor fictício)."],
    ],
  },
  {
    id: "exemplo-o-que-sinto", title: "Anotação do que tenho sentido", group: "Sono e remédios",
    aliases: "sintoma, intensidade, como está agora, já passou",
    fields: [
      ["O que senti","Boca seca."],
      ["Desde quando","29/11/2026."],
      ["Intensidade inicial","4 de 10."],
      ["Como está agora","Em 01/12/2026, anotei 2 de 10."],
      ["Observação","Anotei quando aconteceu para poder comentar na consulta."],
    ],
  },
] as const;
