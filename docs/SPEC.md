# Faísca — Especificação

PWA para o Registro de Ativação (ativação comportamental da TCC).
Cadastro aberto, para vários pacientes e profissionais (psicólogas e psiquiatras).

## Contas e perfis
- **Baixar meus dados (DEC-202, #88):** em Conta, ambos os perfis podem solicitar uma cópia de todo
  o período dos dados próprios, ou baixar por partes (conta, registros, arquivos e comunicação).
  A API usa exclusivamente a identidade da sessão; exige confirmação da senha e do código de
  verificação em duas etapas quando ligado, com os mesmos limites das ações sensíveis. A autorização
  de download é de uso único, vinculada à sessão, válida por cinco minutos, em cookie httpOnly.
  O ZIP contém HTML de leitura offline com a identidade do Faísca, JSON versionado e manifesto de
  anexos, além dos arquivos processados disponíveis. Inclui conteúdos próprios, aceites, preferências,
  registros, relacionamentos, publicações próprias e conversas ainda acessíveis; os dados do
  Consultório sobre terceiros e as credenciais de segurança ficam fora. A leitura de conversas e
  resultados compartilhados respeita as permissões atuais. Arquivo em processamento ou com falha
  aparece no manifesto com seu estado. A exportação é gerada em fluxo, sem persistir uma cópia no
  servidor, sem cache ou envio a terceiros, e sem marcar registros como lidos. Se falhar a leitura de
  um arquivo disponível, o download é interrompido; o texto tem limite de tamanho e pode ser baixado
  por partes. Depois de baixado, o arquivo fica sob controle da pessoa.
  As preferências guardadas apenas no aparelho não fazem parte do conteúdo armazenado no servidor.
  Ao acrescentar uma categoria de dados próprios ou de anexos (por exemplo, documentos #84), atualizar
  a seleção explícita da cópia, o manifesto e os testes de cobertura e autorização.
- Cadastro com **nome, e-mail e senha**; o e-mail precisa ser confirmado antes do primeiro uso.
  Para confirmar, a página do link pede a senha escolhida no cadastro. Se houver mais de um cadastro
  com o mesmo e-mail ainda não confirmado, cada link só confirma com a senha do próprio cadastro e
  aplica os dados dele (nome, senha e perfis); os outros links deixam de valer (DEC-072).
- O cadastro exige concordar com o **aviso de privacidade** (caixa de marcar, não marcada por padrão).
- No cadastro, a pessoa escolhe como vai usar o Faísca (um ou os dois perfis):
  - **Paciente**: registra atividades, consultas e lembretes; vincula e revoga suas profissionais.
  - **Terapeuta** (psicóloga ou psiquiatra): apenas leitura do que os pacientes com vínculo ativo
    liberaram para ela (DEC-097).
- O perfil não escolhido pode ser ativado depois, na tela Conta.
- Quem tem os dois perfis alterna entre "Meus registros" e "Meus pacientes".
  Quem tem um perfil só nunca vê telas do outro.
- Cadastro aberto, com rate limit no cadastro, no login e na recuperação de senha.
- Alertas de segurança (DEC-141): muitos logins errados, 403 de uma mesma conta, 429 ou erros 500
  em 10 minutos geram um e-mail neutro (só o tipo e o número) para quem cuida do Faísca.
- As telas de entrar e de cadastro têm "Por que Faísca?", fechado por padrão, que explica o nome
  pela ativação comportamental (o mesmo texto do `docs/BRIEFING-IA.md`).
- Recuperação de senha por e-mail.
- **Sair** (DEC-198): cobre a tela na hora com "Saindo…", apaga os registros da memória e só mostra a tela
  de entrar quando a sessão terminou mesmo. Sem conseguir, mostra "Ainda não deu para sair", diz que a
  conta continua aberta neste aparelho e oferece **Tentar de novo** e **Voltar para a conta**, que desiste
  da saída. O app tenta de novo sozinho quando a conexão volta, a cada 30 segundos na tela e, se foi
  fechado, na próxima vez que abrir com internet. Quando a saída termina depois, a tela de entrar avisa
  "Pronto, você saiu da conta neste aparelho.". Para isso, o aparelho guarda só a marca de que há uma
  saída por terminar, sem dizer de qual conta.
- **Sair de todos os aparelhos**, em Conta: confirmado com a senha, encerra todas as sessões da
  própria conta, inclusive a do aparelho em uso (DEC-085). Os outros aparelhos percebem na
  próxima ida à API, ao voltar para o app ou ao trocar de tela, e levam para entrar com o aviso
  "Sua sessão terminou" (DEC-088).
- **Trocar senha**, em Conta: pede a senha atual e a nova; os outros aparelhos saem da conta, este
  continua, e chega um e-mail neutro, sem link, avisando da troca (DEC-085).
- **Aviso de login novo:** a cada login com a senha certa, um e-mail neutro e sem link com a data, a
  hora e o navegador e o sistema ("Chrome no Android"), e um push nos aparelhos onde a pessoa ligou
  as notificações. Não avisa o primeiro login de todos; no máximo 5 e-mails de aviso por dia, e o
  push sai sempre. Ligado por padrão, com opção de desligar em Conta → Segurança; desligar manda
  um e-mail avisando (DEC-091).
- **Senha errada com a conta aberta** (DEC-209): as ações que pedem a senha de novo somam os erros seguidos de
  cada aparelho. São elas: excluir a conta, sair de todos os aparelhos, trocar a senha, mexer na verificação em
  duas etapas, baixar os próprios dados e, no Consultório, abrir os registros de sessão e baixar o PDF deles.
  No 10º erro, aquele aparelho espera 15 minutos. No 20º, só volta a aceitar a senha depois de sair da conta e
  entrar de novo (429 `PASSWORD_LOCKED`). Nos dois, os registros de sessão abertos ali fecham, e a pessoa recebe
  um e-mail neutro e sem link, com o horário e o aparelho. Os outros aparelhos com notificação recebem um push
  que abre **Segurança**, em Conta. São no máximo 5 desses e-mails por conta em 24 horas, e não dá para
  desligá-los. A senha certa ou 30 dias sem erro novo zeram a contagem; sair da conta, não. A conta continua
  aberta, e os outros aparelhos não mudam.
- **Verificação em duas etapas** (opcional, em Conta → Segurança; DEC-092): código por e-mail e/ou
  app autenticador, com 10 códigos de recuperação de uso único. Ligar pede a senha e um código, e
  os outros aparelhos saem da conta. No login, depois da senha, a tela pede o código (com "Usar
  outro jeito"), e só então a sessão abre. "Esqueci minha senha" não desliga a verificação.
  Configuração guiada em Conta e contato do suporte em "Não consigo entrar" (DEC-093).
  Desligar pede a senha e um código. Quem perdeu tudo fala com o responsável (DEPLOY).
- **Perfil básico** (paciente e terapeuta, tudo opcional; DEC-061): **nome completo**, além do
  "Como podemos te chamar?", e **foto**. A foto é guardada reduzida (256×256) e sem os metadados
  da câmera, como a localização. A terapeuta vê a foto dos pacientes com vínculo ativo; o paciente
  vê a da terapeuta vinculada. Dá para trocar ou remover a foto a qualquer momento, e ela sai com a
  conta. O celular entra com as notificações (#82), confirmado por código.
- **Paleta de cores** (DEC-063, DEC-068): Sálvia (padrão), Lavanda, Oceano, Areia ou Alto contraste, salva na
  conta e combinada com o tema claro, escuro ou automático. Escolhida em **Conta → Personalização**:
  ao tocar numa paleta, as cores mudam na hora, como prévia, e só ficam ao salvar.
- **Preferências da conta** (DEC-133): Conta oferece links para **Personalização**
  (`/conta/personalizacao`), **Acessibilidade** (`/conta/acessibilidade`) e **Notificações**
  (`/conta/notificacoes`). Cada página oferece um caminho de volta para Conta. Notificações reúne
  as novidades por e-mail, o acesso aos avisos de mensagens e os lembretes de quem usa o perfil de
  paciente. Os links antigos de lembretes e novidades por e-mail continuam levando à seção certa.
- **Foto de perfil** (DEC-069): em Seu perfil, escolhida e recortada num círculo antes de enviar; sem
  foto, um círculo com as iniciais. Aparece no cartão do vínculo (a da terapeuta, para o paciente) e na
  lista e na página do paciente (para a terapeuta).
- **"Sobre mim"** (DEC-081), só para o paciente, em Conta: três campos opcionais de texto livre, até
  2000 caracteres cada: "Sobre mim", "O que eu gostaria de trabalhar" (com sugestões de tocar, que
  inserem texto editável) e "Hábitos que quero deixar (ou já deixei)". Salvar tudo vazio apaga. A
  terapeuta com vínculo ativo só lê, num cartão na página do paciente, e ele entra no "Para ler"
  quando muda. Pede o aceite da versão do aviso que o cita.
- **Ajustes de acessibilidade** (DEC-076, DEC-087): abertos a todos (paciente e terapeuta), desligados por
  padrão e salvos na conta, em **Conta → Acessibilidade**: **Linguagem direta** (textos literais, sem
  expressões figuradas), **Uma coisa por vez** (formulários de Pensamentos, Tensão e Ação divididos em
  passos curtos, com validação por passo), **Leitura confortável** (fonte maior e mais espaço entre
  linhas, letras e palavras, com prévia na hora), **Sem pressão de tempo** (esconde contagens
  regressivas, distâncias em dias para consultas e prazos de alternativa e fotos) e **Animações**, em
  três níveis (DEC-146): **Calmas** (o padrão: movimentos curtos e discretos), **Vivas** (mais
  presentes: cartões entrando em cascata, notas e gráficos que se enchem e se desenham, cartões de
  carregamento que respiram, a faísca do estado vazio que sobe e assenta, reação ao toque) e **Desligadas** (o antigo **Menos movimento**: desliga animações e transições, inclusive nos
  gráficos), com prévia na hora. "Vivas" e "Desligadas" nunca ficam ligadas juntas.

## Atividades
### Estados
| Estado | Campos exigidos | Pode editar/excluir? |
|---|---|---|
| PLANEJADA | nome, data | sim |
| PENDENTE | + vontade antes (0–10) | sim |
| CONCLUIDA | + prazer (0–10), realização (0–10), observação opcional | **não** |
| NAO_REALIZADA | observação opcional | **não** |

### Transições
- PLANEJADA → PENDENTE → CONCLUIDA
- PLANEJADA ou PENDENTE → NAO_REALIZADA
- Uma atividade pode ser criada já como PLANEJADA, PENDENTE ou CONCLUIDA (registro retroativo, sem limite de dias).
- CONCLUIDA e NAO_REALIZADA são finais: qualquer edição ou exclusão retorna **409**.

### Regras
- Pode haver várias atividades no mesmo dia.
- `activityDate` (dia da atividade) é separado de `createdAt` (quando foi registrada); a terapeuta vê os dois.
- Notas de 0 a 10 são inteiras.
- CONCLUIDA e NAO_REALIZADA só com data até hoje; PLANEJADA e PENDENTE aceitam qualquer data.
- Nome da atividade com 1 a 100 caracteres; observação com até 5000 (DEC-067).
- No mesmo dia, as atividades aparecem na ordem em que foram registradas.
- Até **5000 atividades por conta**, com trava da conta ao conferir o teto, e limite de **30 escritas por minuto** nas rotas da área (DEC-123).

### Destacar para a profissional (DEC-147, #196)
- O paciente escolhe quais atividades quer destacar para as profissionais: **"Destacar para a
  profissional"** no cartão, em qualquer estado (planejada, pendente, concluída ou não realizada), e
  desfaz quando quiser. Para ela, a etiqueta **"Destacada pelo paciente"**. As outras atividades
  continuam visíveis na aba Atividades, como sempre; o destaque só põe esta também no "Para ler".
- O pedido fica **fora da atividade** (tabela própria): pedir numa concluída ou não realizada não muda
  o registro final, nem o `updatedAt` dele (regra 2).
- Vale para **todas as profissionais com Atividades liberadas** no vínculo (DEC-097). Quem não tem a
  área não vê o pedido nem a atividade.
- A atividade pedida entra no **"Para ler"** e no número de não lidos, com o "Lido" de sempre. Sem
  pedido, a atividade não entra no "Para ler" e a profissional não consegue marcá-la (403).
- **Pedir de novo** depois que ela leu renova a data do pedido e traz a atividade de volta ao "Para
  ler" (como **atualizado**). Desfazer tira a atividade do "Para ler" e do contador.
- Sem e-mail nem push do pedido: aparece só no app, até a #82/#32.
- **Na tela:** o botão aparece no cartão só se alguma profissional vê as Atividades; destacada, o
  cartão mostra a etiqueta **"Destacada"** e o **"Tirar destaque"**, e o aviso para leitor de tela
  ("Destacada. Ela vai ver esta atividade em Para ler."). Com o "Lido para o paciente" ligado e a
  leitura dela, aparecem a data e **"Destacar de novo"**. Para a profissional, a etiqueta
  **"{Nome} destacou para você"**, com o primeiro nome (sem "pelo" ou "pela"), o "Lido" de sempre, o
  selo **"Destacada de novo depois que você leu"**, o número na aba Atividades, "N atividades
  destacadas" no cartão do topo e o "Marcar todos" das destacadas. Novidade só para o paciente
  (`2026-11-destacar-atividade`).

### Galeria de imagens e GIFs (DEC-103, DEC-203, #197, #331, #569)
- Até **10 imagens e GIFs juntos** por atividade, todos opcionais, com o mesmo tratamento das fotos da Ação: sem os
  metadados da câmera (como a localização), a grande cabendo em 2560 px e uma miniatura quadrada.
- **Quando:** com a atividade aberta (planejada ou pendente), a qualquer hora; na **concluída**, até a
  **próxima consulta** depois da conclusão (sem consulta marcada, sem prazo), como na Ação. A
  **não realizada** não recebe fotos, mas as que já tinha saem a qualquer hora. Pôr ou tirar foto não muda nenhum campo da atividade:
  a concluída continua imutável (409 ao editar ou excluir).
- O teto de **300 fotos e anexos por conta** soma as fotos da Ação, as mídias das atividades e os anexos
  de Pensamentos e Tensão (DEC-074, DEC-203).
- A profissional vê as fotos só com **Atividades** e **fotos das atividades** liberadas e com o aceite
  da versão do aviso que as cita; o paciente também precisa desse aceite para usá-las.
- No cartão, seleção de vários arquivos de uma vez, enviados individualmente, miniaturas ampliáveis
  e remoção com confirmação por anexo. Legenda e aviso de conteúdo sensível com motivo são opcionais.
  Sem o novo aceite, a exibição e os controles legados de fotos e vídeos continuam disponíveis.
  As permissões de fotos e GIFs continuam separadas. A profissional só lê os anexos liberados.

### Vídeo e GIF (DEC-143, DEC-203, #331)
- Um vídeo opcional por atividade, separado da galeria. Aceita MP4, MOV ou GIF de até 60 segundos e 100 MB (GIFs na galeria). O vídeo
  mantém o áudio por padrão e permite desligá-lo. O GIF vira um MP4 sem som, com reprodução
  manual. A versão final deixa de incluir metadados do arquivo de origem.
- O envio e a remoção seguem as regras das fotos da atividade. A não realizada permite remover o
  anexo já salvo. O anexo fica em armazenamento privado e tem fila, cópia e remoção em comum com
  os vídeos da Ação.
- Para a profissional, a reprodução e a consulta de status exigem vínculo ativo, **Atividades** e
  **Vídeos e GIFs das atividades** liberados e aceite a partir de `2026-11.15` nas duas contas.

## Consultas
A terapia costuma ser semanal ou quinzenal: o paciente monta uma **agenda** que se repete, e as
sessões são calculadas a partir dela (DEC-045). Só o paciente mexe na agenda; a terapeuta lê.
- **Agendar**: data da primeira sessão, **hora (obrigatória)** e frequência, **semanal** ou
  **quinzenal**. O dia da semana sai da data; as sessões se repetem sem data de fim.
- A primeira agenda pode começar no passado, para as sessões que já aconteceram entrarem no
  histórico. **Mudar** dia, hora ou frequência começa uma agenda nova a partir de hoje ou depois; a
  anterior termina na véspera, e as sessões dela até ali continuam como estão. Mudar no mesmo dia
  em que a agenda foi criada é uma **correção**: a agenda do dia sai inteira, sem deixar sessões. Uma
  consulta antiga, sem hora, que cai num dia da agenda nova é absorvida por ela.
- **Desmarcar** uma sessão, com **motivo obrigatório** (até 500 caracteres): ela continua na lista,
  marcada como desmarcada. Vale também para uma sessão que já passou (registrar a falta).
- **Remarcar** uma sessão que ainda não começou para outro dia e hora que ainda não chegaram, com
  **motivo obrigatório**. Dá para **desfazer** a desmarcação ou a remarcação.
- **Pausar**: a partir de hoje ou de uma data futura, com **data de volta opcional**. Sem sessões
  durante a pausa; com data de volta, a agenda volta sozinha, e "Retomar agora" encerra a pausa a
  qualquer momento. Uma pausa por vez. Os registros continuam liberados na pausa.
- **Encerrar a terapia**: as sessões que ainda não começaram somem, inclusive as avulsas; o
  histórico fica. Dá para agendar de novo depois.
- **Consulta avulsa**: uma sessão extra, com dia e hora. As consultas de antes da agenda ficam como
  avulsas, sem hora.
- **Um horário por dia**: uma avulsa, uma remarcação ou uma agenda nova não pode cair num dia que já
  tem sessão agendada (uma desmarcada libera o dia).
- **Última consulta** = a sessão agendada mais recente que já começou (dia e hora); **próxima** = a
  primeira que ainda não começou. Desmarcadas não contam. Uma consulta sem hora conta o dia todo.
- O paciente pode baixar um arquivo de agenda (`.ics`) com as sessões dos próximos 12 meses, com o
  texto neutro "Consulta", para importar no calendário do celular.

## Ciclo da consulta
O período que cada sessão olha: o que a pessoa viveu desde a sessão anterior (DEC-049).
- O ciclo vai do **dia da sessão anterior ao dia da próxima sessão, os dois inclusive**. O dia de
  cada sessão, portanto, aparece nos dois ciclos que se encontram nela. As sessões costumam distar
  7 ou 14 dias; por causa do dia compartilhado, esses ciclos mostram 8 ou 15 datas, respectivamente.
- Sessão **desmarcada** não fecha ciclo: o período se junta ao da sessão seguinte. Sessão
  **remarcada** fecha no dia novo. Consulta **avulsa** também fecha um ciclo.
- A **primeira sessão** (sem anterior) olha os 7 dias que terminam nela (14 na quinzenal).
- **Teto de 42 dias** (depois de uma pausa longa, por exemplo): ficam os dias mais recentes, com aviso.
- No dia da consulta, o **ciclo atual vira 2 horas depois do horário marcado**, no relógio de São
  Paulo (DEC-182). Antes e durante a sessão, o ciclo em destaque continua sendo o que termina na
  consulta de hoje; 2 horas depois do horário marcado, começa o ciclo seguinte, no mesmo dia (com
  atalho **Ver ciclo dessa consulta** no cabeçalho para voltar ao ciclo encerrado). Se a folga de 2
  horas passar da meia-noite, ou se a sessão não tiver horário, o ciclo só vira à meia-noite do dia
  seguinte. Sem próxima sessão, o ciclo fica **aberto** a partir do dia da última sessão até hoje.
  Sem nenhuma sessão, não há ciclo, e as telas usam a semana.
- Na URL, `?ciclo=AAAA-MM-DD` com a data de uma sessão escolhe o ciclo que **termina** nela; as setas
  usam o dia seguinte para abrir o ciclo seguinte. Isso deixa possível navegar entre os dois ciclos
  que compartilham o dia da consulta.

### PDF do ciclo da consulta (DEC-199, #223)

- Em **Meus registros**, o paciente toca em **Gerar PDF do ciclo**. A psicóloga tem o mesmo botão na
  visão do paciente, com vínculo ativo e agenda compartilhada. A psiquiatra usa sua visão por meses.
- O servidor oferece as áreas textuais disponíveis e seus aceites; a pessoa escolhe quais entram.
  O período é sempre o ciclo atual calculado na API, até a consulta ou até hoje no ciclo em aberto.
  Se não há ciclo, seleção ou registros nas áreas escolhidas, o app orienta. O limite de 42 dias
  continua valendo.
- O documento A4 inclui dados completos dos registros, organizados por data e tipo, primeiro nome,
  período e horário de geração no fuso de São Paulo. Atividades, Pensamentos, Tensão, Ação, Meus
  Planos, Tarefas, Sono e humor, Remédio do dia, Sobre mim e Remédios e o que sinto seguem as datas
  próprias dos registros. Tarefas incluem criação ou resposta do período, Sobre mim a atualização,
  e o histórico de remédios e sintomas somente os acontecimentos datados dentro do ciclo. As ligações
  aparecem por referência entre os itens incluídos no PDF. Anexos e links externos ficam no app.
- `GET /records/cycle-report` e `GET /records/cycle-report/pdf` usam a sessão do paciente; no
  contexto da psicóloga, os mesmos sufixos sob `/therapist/patients/:patientId` exigem vínculo ativo,
  agenda liberada e permissões/aceites das áreas de cada registro. A revisão do ciclo e das áreas é
  validada na geração e antes da entrega, junto da sessão e do vínculo. Nenhuma rota grava registros.
- O PDF é entregue sob demanda, sem cache e sem persistência no servidor. Cópias baixadas ou
  impressas ficam fora do controle do Faísca; o aviso também aparece no compartilhamento da conta.
  Um limite de tamanho e páginas recusa documentos excessivos, sem omitir registros de forma
  silenciosa. O relatório é distinto da cópia dos dados da conta (#88).

## Registro de Pensamentos (RPD)
Registro da TCC, independente das atividades. O paciente alterna entre as abas **Atividades** e
**Pensamentos**, e o formulário fica numa página própria.
- Campos, **todos obrigatórios**, menos o link de vídeo externo, a explicação alternativa e o "como me sinto agora":
  - **dia da situação** (sem horário, até hoje), separado de quando foi registrado;
  - **situação**, **pensamento automático**, **comportamento** e **consequência**: texto de 1 a 5000 caracteres (DEC-053);
  - **link** (opcional, DEC-176 e DEC-180): vídeo de Instagram Reels/publicações, TikTok, YouTube ou Vimeo, ou **link de qualquer site** `https` (notícia, post, música, podcast…). Até 500 caracteres após normalização: força `https`, sem usuário, senha, porta, fragmento ou parâmetros de rastreio (`utm_*`, `fbclid`, `gclid`, `si`…); recusa IP, `localhost`, rede local e domínios reservados; sem requisição HTTP pelo servidor. Com o link, a pessoa pode escolher o **tipo** (Vídeo, Notícia, Post, Música, Podcast ou Outro), opcional; tipo sem link é **400**, e apagar o link apaga o tipo. Na API o campo continua `externalVideoUrl`, com o tipo em `externalLinkKind`. Exibido logo abaixo da **Situação**. Vídeo de plataforma conhecida: sem reprodução automática nem carregamento antes do toque em **Carregar vídeo externo**, com **Abrir na plataforma** sempre disponível. Link de outro site: cartão com o tipo (ou "Link") e o domínio inteiro, sem prévia, imagem ou ícone do site; o botão **Abrir em <domínio>** pede confirmação ("Abrir fora do Faísca?") e abre em outra aba sem enviar de onde veio, também na visão da profissional. No formulário, o campo se chama **Link do que aconteceu (opcional)**, e o tipo aparece em botões depois de um link reconhecido. No PWA instalado, o destino `/compartilhar` (Web Share Target) pré-preenche o link de qualquer app. **Aviso de conteúdo sensível** (DEC-181), opcional e ligado pela pessoa: com o link, ela pode marcar o aviso e escrever um **motivo** opcional de até 100 caracteres; na API, `externalLinkSensitive` e `externalLinkSensitiveReason`. Aviso sem link ou motivo sem aviso é **400**; apagar o link apaga os dois, e desligar o aviso apaga o motivo. No formulário, a caixa **Pôr aviso de conteúdo sensível** aparece depois de um link reconhecido, e o motivo tem sugestões em botões (Violência, Morte ou luto, Autolesão, Comida e corpo, Cena forte) que só preenchem o campo. Com o aviso, o cartão mostra o motivo e o tipo no lugar do link, com **Ver mesmo assim** e, depois, **Ocultar de novo**; a revelação vale só para aquela visita, não é gravada nem avisada, também na visão da profissional. Segue as mesmas permissões de compartilhamento da área e a regra de imutabilidade após o dia do registro (**409**). **Até 3 links por registro** (DEC-185), cada um com tipo e aviso próprios: na API, `externalLinks` é a lista na ordem da tela, com `url`, `kind`, `sensitive` e `sensitiveReason`. Na edição, a lista substitui a guardada, e `[]` apaga todos. Link repetido no mesmo registro, mesmo com rastreio diferente, é **400** ("Esse link já está no registro."). Os campos de um link só (`externalVideoUrl` e companhia) continuam aceitos e devolvidos para o app ainda não atualizado. Na resposta, eles trazem o primeiro link; na edição, mudam só o primeiro e mantêm os outros. Mandar a lista e esses campos juntos é **400**. No formulário, **+ Adicionar outro link** aparece quando todos os links já foram reconhecidos e some no terceiro. Com mais de um, cada bloco ganha número ("Link 1 (opcional)"), **↑ Subir**, **↓ Descer** e **Remover este link**, no lugar do "Limpar"; o leitor de tela ouve o que mudou ("O link 3 agora é o link 2."). O cartão mostra um resumo ("3 links · 1 com aviso") e um bloco por link, na ordem da pessoa, e cada aviso esconde só o seu. Repetir um registro não copia os links.
  - **o quanto acredito nesse pensamento**: inteiro de 0 a 10;
  - **emoções**: uma ou mais, cada uma com **intensidade** inteira de 0 a 10, sem repetir.
    Lista: tristeza, ansiedade, medo, raiva, culpa, vergonha, frustração, solidão, alegria, alívio e
    **outra** (com o nome escrito pelo paciente, de 1 a 50 caracteres).
  - **explicação alternativa** (opcional): outro jeito de olhar a situação, texto de 1 a 5000
    caracteres (DEC-054);
  - **como me sinto agora** (opcional, só com a explicação alternativa): nova intensidade de 0 a 10
    para **todas** as emoções do registro de uma vez.
- Editar e excluir só até o fim do dia em que o registro foi feito; depois, **409**.
- **Exceção da explicação alternativa:** depois do dia do registro, se ainda estiver vazia, ela
  pode ser adicionada **uma única vez** (com o "como me sinto agora", opcional), **até a hora
  marcada da próxima consulta** depois do registro. Consulta às 10:00 de 17/10: dá até 09:59 de
  17/10. O prazo é o da consulta marcada quando o registro foi feito: antecipar a consulta encurta
  o prazo, mas desmarcar, apagar ou remarcar para depois não o estende. Sem consulta agendada, não
  dá para adicionar depois. Depois de adicionada, fica fixa, como o resto do registro (**409**). A data em
  que ela entrou fica guardada e aparece para a terapeuta.
- Pode haver vários registros no mesmo dia, na ordem em que foram feitos.
- Até **5000 registros de pensamento por conta**, com trava da conta ao conferir o teto, e limite de **30 escritas por minuto** (DEC-123).
- Termos clínicos suaves: "Registro de Pensamentos (RPD)", "pensamento automático".
- Usar o RPD exige ter aceitado uma versão do aviso de privacidade que o cite (veja "Privacidade").

## Episódios de tensão
Registro de episódios de tensão, independente das atividades e do RPD. O paciente ganha a aba
**Tensão**, ao lado de **Atividades** e **Pensamentos**, e o formulário fica numa página própria.
- Campos, **todos obrigatórios, menos a hora e o link de vídeo externo**:
  - **dia** do episódio (até hoje), separado de quando foi registrado;
  - **hora** (opcional, no relógio de São Paulo): a pessoa pode não lembrar. Se o dia for hoje, a
    hora não pode ser depois de agora;
  - **situação** (o que estava acontecendo), **o que fez** e **o que aconteceu depois**: texto de 1 a
    5000 caracteres (DEC-053);
  - **link** (opcional, DEC-176 e DEC-180), até 3 por registro (DEC-185), com o **tipo** e o **aviso de conteúdo sensível** (DEC-181) opcionais: mesmas regras de validação, privacidade, carregamento sob demanda, abertura externa, Web Share Target, compartilhamento da área e imutabilidade (**409**) descritas em **Pensamentos**.
  - **tensão**: inteiro de 0 a 10 ("nenhuma" a "muito forte");
  - **vontade de vocalizar**: inteiro de 0 a 10 ("nenhuma" a "muito forte"). Cobre o tique vocal ou
    de ansiedade, a forma de expressar a ansiedade: falando, gritando ou se movimentando.
- Editar e excluir só até o fim do dia em que o registro foi feito; depois, **409**.
- Pode haver vários episódios no mesmo dia: pela hora e, no fim, os sem hora, na ordem em que foram
  registrados.
- Até **5000 episódios de tensão por conta**, com trava da conta ao conferir o teto, e limite de **30 escritas por minuto** (DEC-123).
- A tela mostra, por semana, só os dias com episódio e, no fim, um **gráfico** da tensão e da vontade
  de vocalizar ao longo da semana, com os dias de consulta marcados.
- Usar os episódios exige ter aceitado uma versão do aviso de privacidade que os cite.

## Imagens e GIFs de Pensamentos e Tensão (#513, #569, DEC-192, DEC-197, DEC-203)

- Até 10 anexos opcionais por registro, independentes dos links: JPEG, PNG, WebP ou GIF, até 20 MB por arquivo,
  com legenda opcional de até 120 caracteres. O GIF tem até 60 segundos, sem som.
- Seleção múltipla no formulário junto da situação; ao salvar, primeiro cria ou atualiza o registro,
  depois envia os arquivos um por vez. Se um anexo falhar, conserva o registro e os anexos recebidos
  e permite nova tentativa no cartão enquanto estiver no prazo.
  Não copia anexos ao repetir um registro.
- A imagem é regravada em WebP sem metadados e com até 2560 px; o GIF ganha primeira imagem
  estática e MP4 privado, convertido pela fila existente. Por padrão, a imagem (ou a primeira imagem
  estática do GIF) aparece diretamente no cartão (`loading="lazy"`); a reprodução do GIF continua
  manual (botão **Abrir reprodutor do GIF**) e imagem estática com movimentos desligados.
- **Aviso de conteúdo sensível** (DEC-197, mesmo desenho da DEC-181): individual, opcional e desligado por
  padrão. Ao anexar, a pessoa pode marcar **Pôr aviso de conteúdo sensível** e informar um **motivo**
  opcional de até 100 caracteres (com as mesmas sugestões tocáveis dos links). Com o aviso ligado,
  a imagem/GIF e a legenda ficam escondidos (sem carregar `/image` nem `/play`) atrás do cartão de
  aviso com o motivo, o tipo (**Imagem** ou **GIF**) e o botão **Ver mesmo assim** (e **Ocultar de
  novo** depois); a revelação vale só para aquela visita, não é gravada nem avisada, também na visão
  da profissional. Motivo sem aviso ou acima de 100 caracteres retorna **400**.
- Inclusão e remoção apenas pelo dono no dia da criação (São Paulo), rechecado na transação.
  Uma reserva de GIF que falhou pode ser descartada mesmo depois do prazo. Limite compartilhado de
  300 fotos e anexos por conta. Até dez GIFs do mesmo registro podem aguardar na fila; um vídeo
  ou um lote de outro registro em andamento impede uma nova reserva de GIF.
- A profissional só lê com vínculo ativo, área base e caixa específica liberadas e ambos os
  aceites válidos. Anexos inacessíveis não aparecem nos resultados, contagens ou respostas da IA.
  As permissões novas começam desligadas. A API usa rotas próprias de status, imagem e reprodução
  sem cache; o registro clínico e suas marcas de leitura não são alterados pelo anexo independente.
- Apagar o registro ou a conta remove a imagem e a legenda e deixa a fila responsável pela
  exclusão dos arquivos do armazenamento privado.

## Ligações entre registros e repetições (DEC-111, DEC-187, DEC-195; #207, #166 e #222)
- **Registros relacionados no formulário (DEC-195):** durante a criação ou edição permitida de um
  registro ligável, o paciente pode usar um único bloco opcional **Registros relacionados** no
  formulário (usando o seletor existente) para escolher outros registros próprios relacionados.
  Adições e remoções no bloco só são aplicadas quando o paciente salva o registro (via
  `/record-links`), preservando o descarte limpo ao cancelar e mantendo as caixas de texto como
  `<textarea>` nativas sem repetir botões por campo. Menções no texto já gravadas anteriormente
  (DEC-187) continuam sendo exibidas na leitura, respeitando as mesmas permissões e aceites.
- **Menções no texto (DEC-187, mantidas na leitura):** referências já gravadas na posição do texto
  continuam aparecendo na visualização com tipo, data e prévia do título do destino, levando ao
  registro original. Desligar a ligação ou apagar o destino retira suas menções. A profissional só
  recebe menções das ligações que pode ler pelas permissões e aceites das duas áreas. As demais
  desaparecem sem rótulo ou marcador. As menções não são processadas por IA.
- O paciente pode ligar dois registros próprios de qualquer área: Atividades, Pensamentos, Tensão,
  Ação, Meus Planos (plano ou registro), Tarefas, Sono e humor ou Remédio do dia. Agenda, perfil,
  fotos e textos do mural não são registros ligáveis. A ligação não pede justificativa.
- A ligação é bidirecional e pode ser removida pelo paciente; não altera nenhum dos registros.
  Identificadores de registros de pacientes diferentes nunca podem ser ligados.
- A psicóloga só lê uma ligação quando o vínculo está ativo, as duas áreas estão compartilhadas e
  paciente e psicóloga aceitaram as versões de privacidade que cobrem as duas áreas. Se uma ponta
  estiver oculta, a ligação inteira não aparece. Profissionais não criam, editam nem removem ligações.
- “Tive esse pensamento de novo” cria um novo RPD com a data de hoje, situação em branco e cópia do
  pensamento automático, crença, emoções, comportamento e consequência. A explicação alternativa
  anterior aparece apenas como lembrete. “Isso aconteceu de novo” cria novo episódio de tensão com a
  situação anterior preenchida. Nenhum registro anterior é alterado.
- Repetições de RPD e Tensão pertencem à mesma família e usam a mesma estrutura de ligações. A
  evolução mostra crença e intensidades das emoções no RPD e intensidade da tensão em cada episódio.
  A nova ocorrência continua aparecendo como não lida para a profissional. Ao apagar a raiz, a
  ocorrência sobrevivente mais antiga vira a nova raiz; apagar uma filha remove só sua ligação.
- O seletor (DEC-126, DEC-208) mostra **1 ciclo da consulta por vez**, ou **1 semana** sem agenda,
  começando no ciclo do registro aberto, com setas para o anterior ou seguinte (até o ciclo de
  hoje) e "Ir para uma data". Os registros aparecem em cartões com tipo, data (DD/MM/AAAA) e até 2
  linhas do texto; os já ligados ficam de fora. Para evitar listas longas na tela, o seletor exibe
  inicialmente **5 registros** e expande de 10 em 10 com o botão **Ver mais** (o limite volta para
  5 ao trocar filtro, ciclo, data ou busca). Filtros por tipo e busca no texto, que usa a busca da
  #152 nos últimos 12 meses (termo enviado no corpo, fora dos logs), mostram o título e o trecho de
  um campo e realçam a palavra encontrada (#305), também começando com 5 resultados e **Ver mais**.
  Em cada cartão do seletor, o botão **Ler completo** / **Ocultar detalhes** (DEC-210) expande os
  campos preenchidos do registro no próprio cartão — sem marcar o rádio nem sair da tela — usando
  o conteúdo já carregado na busca por texto ou buscando sob demanda em `GET /record-links/preview`
  (somente registros da própria conta com aceite da área). A prévia é local e determinística, sem
  serviço de IA. Na ligação com uma Atividade, o campo
  opcional “Quer anotar algo?” também aparece quando preenchido, no cartão da Atividade ligada. No
  cartão da própria Atividade, a anotação dela não se repete em cada ligação. Cada registro ligado é
  um cartão com o tipo numa etiqueta com ícone (uma cor só, a do tema), a data curta, até 2 linhas
  do título, as notas em etiquetas e o "Desligar" no canto. Um contador acompanha o título da seção
  ("Registros relacionados · 3"). O título do registro ligado é um link interno que abre a área e o
  período correspondentes e leva ao próprio registro. Na visão da profissional, essa navegação
  mantém as abas e períodos sujeitos às permissões e áreas já compartilhadas. Ligações funcionam com
  registros finais. Apagar qualquer registro também apaga suas ligações.

## Cor de destaque (DEC-132)
- Em **Conta → Personalização → Cor de destaque**, a pessoa pode experimentar e salvar uma cor para botões e links
  ou restaurar a cor da paleta. A escolha é local ao navegador e separada por conta. A paleta
  Alto contraste continua usando suas próprias cores.

## Meus atalhos (DEC-130)
- Em **Conta → Personalização → Personalizar início**, o paciente pode fixar até três atalhos em **Meus registros**
  e voltar ao padrão sem atalhos. A escolha fica neste navegador, separada por conta.

## Cartões do início (DEC-131)
- Em **Conta → Personalização → Cartões do início**, o paciente pode mostrar, esconder e ordenar Avisos, Consultas
  e Sono e humor de hoje em **Meus registros**. Pode começar com o gráfico de atividades recolhido
  e restaurar a organização padrão. A escolha fica no navegador, separada por conta.

## Frases de acolhimento (DEC-167)
- O paciente vê em **Meus registros**, no cartão **Para hoje**, uma frase de acolhimento por dia: a mesma o dia todo e
  diferente da do dia anterior, de uma lista fixa de 30 frases aprovadas (sem IA, sem autor famoso). A escolha usa só a
  data, nunca humor nem registros.
- **Profissional (DEC-171):** o mesmo cartão **Para hoje** aparece em **Meus pacientes**, com as 30 frases e mais 10
  do grupo "cuidar de quem cuida" (`f31`–`f40`), que não citam pacientes nem casos e só aparecem para ela. A escolha
  usa só a data, nunca pacientes nem registros. Ela também tem o interruptor e **Minhas frases** em Conta ›
  Personalização, mas não a frase ao salvar.
- Ao concluir uma atividade ou avaliar uma Ação, junto do ✓ (DEC-135), aparece uma frase curta, sorteada entre as
  frases de acolhimento, gentileza e esperança. Nada de "parabéns", pontos ou contador.
- Com **Linguagem direta** (DEC-076), só aparecem as frases sem figura de linguagem.
- "Não mostrar frases", no próprio cartão, e **Conta → Personalização → Frases de acolhimento** desligam as duas. A
  escolha fica neste navegador, separada por conta, e começa ligada.
- **Gaveta de frases (DEC-168):** no cartão "Para hoje", **Guardar frase** guarda a frase na conta (tocar de novo
  tira). As guardadas ficam em **Conta › Personalização › Minhas frases**, da mais recente à mais antiga, com
  "Tirar da gaveta". Só a própria pessoa vê; sem contador. A API guarda só o código da frase
  (`GET`/`PUT`/`DELETE /phrases/favorites`). Desde a DEC-171, vale para qualquer perfil: cada conta tem
  uma gaveta só, a da própria conta, e ninguém lê a gaveta de outra pessoa.

## Ação
Ações que a pessoa escolhe fazer no ciclo, de três tipos, independentes das atividades (DEC-051).
- **Tipo** (obrigatório, um só): **Prazer** (algo que se gosta de fazer), **Conexão** (aproximar-se
  de alguém) ou **Realização** (algo que dá sensação de propósito ou de dever cumprido).
- **Planejar**: dia, nome (1 a 100 caracteres), tipo e **expectativa antes** (0 a 10, o quanto
  espera gostar). O dia vai de hoje até 7 dias à frente.
- **Contar como foi** (a partir do dia da ação): **prazer depois** e **realização depois** (0 a 10)
  e uma observação opcional (até 5000, DEC-067). A ação vira **avaliada**.
- **Não deu desta vez** (a partir do dia da ação): a ação fica registrada como **não realizada**,
  com observação opcional. Nem sempre dá para fazer tudo, e ver os ciclos com mais e com menos
  ações faz parte do acompanhamento.
- Dá para registrar algo **já feito**, já avaliado, com o dia nos últimos 7 dias.
- Uma ação planejada com o dia já passado continua pendente, sem prazo para contar como foi.
- **Avaliada:** a pessoa pode corrigir os campos e as notas até o fim do dia em que contou como foi,
  no fuso de São Paulo (DEC-129). A correção atualiza o registro sem alterar a avaliação original
  como referência de prazo. Após a meia-noite, corrigir retorna **409**.
- Excluir uma ação avaliada ou mudar uma ação não realizada retorna **409**. A planejada pode ser
  editada (mudar o dia segue a janela de planejar) e excluída.
- Até **5000 ações por conta**, com trava da conta ao conferir o teto, e limite de **30 escritas por minuto** (DEC-123).
- A meta é **uma de cada tipo por ciclo da consulta** (duas de cada no ciclo de 14 dias ou mais),
  mostrada de forma neutra, sem placar.
- Usar a Ação exige ter aceitado uma versão do aviso de privacidade que a cite.
- **Fotos** (DEC-064): na ação avaliada, até 10 fotos opcionais, que aparecem para a psicóloga.
  Cada conta guarda até 300 fotos e anexos no total, somando Ação, Atividades, Pensamentos e Tensão (DEC-074, DEC-203).
  Dá para adicionar e remover até a hora da próxima consulta depois da avaliação (sem consulta
  marcada, sem prazo). As fotos pedem o aceite da versão do aviso que as cita. No cartão, as fotos
  aparecem como miniaturas e abrem maiores ao tocar, com anterior e próxima (DEC-065); a terapeuta
  só vê.
- **Vídeo curto na Ação (#143, DEC-140):** um vídeo opcional por ação avaliada, em MP4 ou MOV, de
  até 60 segundos e 100 MB. O envio e a remoção seguem o prazo das fotos. A opção de manter o áudio
  começa ligada. A conversão produz MP4 sem metadados de origem e sem faixa de áudio quando a pessoa
  desliga a opção. O paciente libera **Vídeos da Ação** por profissional, além da área **Ação**.
  A reprodução passa pela API, que verifica o vínculo, as áreas e os aceites das duas contas.
- A aba **Ação** fica ao lado de Atividades, Pensamentos e Tensão (no celular, as quatro em grade
  2×2), com a explicação dos três tipos, a meta do ciclo, os dias com ação, o cartão com a
  expectativa ao lado do resultado ("Esperava 3 · Prazer 7 · Realização 6") e um gráfico de
  expectativa × prazer × realização. O formulário fica numa página própria, com um exemplo de cada
  tipo, e dá para repetir uma ação do ciclo passado. A terapeuta vê a aba **Ação**, só leitura.

## Meus Planos (DEC-094, #179)
Planos de ação combinados com a psicóloga: "Quando surgir vontade de ___, registrar: …", com
perguntas que mudam de plano para plano, respondidas **toda vez** que a situação acontece.
O paciente pode criar e administrar seus planos. A **psicóloga** também pode criar um plano para o
paciente quando o vínculo está ativo, o paciente liberou Meus Planos para ela e ambos aceitaram a
versão do aviso que cita a área. O plano pertence ao paciente: só ele pode editar, encerrar, reabrir,
apagar ou criar registros. A psiquiatra continua com acesso de leitura (DEC-102).
- **Plano:** nome de 1 a 120 caracteres (o gatilho) e de 1 a 10 perguntas, de 1 a 200 caracteres
  cada. O app oferece um modelo com 6 perguntas (antes, sentimento, o que procurava, o que imaginou
  que receberia, o que fez, como se sentiu depois). Até 30 planos por conta.
- O paciente muda o nome e as perguntas quando quiser, **encerra** (sai da lista principal e não
  recebe registro novo) e **reabre**. Apagar só um plano **sem registros**; com registros, **409**,
  e o caminho é encerrar.
- **Registro:** dia (até hoje) e hora opcional do momento, separados de quando foi registrado, e uma
  resposta por pergunta, até 5000 caracteres cada; as respostas são opcionais, mas pelo menos uma
  tem texto. O registro guarda **uma cópia das perguntas** como estavam: mudar o plano depois não
  muda o sentido de um registro antigo.
- Editar e excluir o registro só no dia em que foi feito; depois, **409**, como na Tensão.
- Até **5000 registros em planos por conta** (somando todos os planos), com trava da conta ao conferir o teto, e limite de **30 escritas por minuto** (DEC-123).
- Na terapeuta: os planos (ativos e encerrados) e os registros, só leitura, exceto criar plano para
  a psicóloga nas condições acima. Nem a psicóloga nem a psiquiatra alteram planos existentes ou
  criam registros. Os **registros** entram no "Para ler" e têm o "Lido" (DEC-057); o plano em si, não.
- Nome, perguntas e respostas nunca aparecem em notificação nem em log.
- Usar o Meus Planos exige ter aceitado uma versão do aviso de privacidade que o cite (2026-11.2).
- **Telas (DEC-095, DEC-102):** no paciente, a aba **Meus Planos** só aparece quando existe algum
  plano; sem plano, um link discreto "Criar um plano" abaixo das abas. Na página da terapeuta, a aba
  também aparece enquanto falta o aceite para ela aceitar, e para a psicóloga com Meus Planos
  liberado, mesmo sem planos, para poder criar o primeiro. A psiquiatra continua vendo a aba só quando
  existe plano. No celular, a grade das abas usa 3 colunas. O modelo das 6 perguntas entra
  por um botão, e não já preenchido.
- **Planos criados no período** (pedido da psicóloga, #508): na aba Meus Planos da profissional, a
  escolha **Criados neste ciclo | Todos os planos** ("nesta semana" sem agenda, "neste período" na
  visão por meses). O padrão continua sendo todos os planos. "Criados neste ciclo" mostra só os planos
  com data de criação dentro do período escolhido, no fuso de São Paulo, criados pela psicóloga ou
  pelo paciente (o app não guarda quem criou), e os registros deles no período, como antes. A escolha
  fica na URL (`?planos=periodo`) e vale ao trocar de ciclo. Sem plano criado no período, um aviso
  neutro e o botão "Ver todos os planos". Só tela: usa a mesma rota de leitura dos planos.

## Tarefas (DEC-106, #150)
**Paciente cria e responde; a profissional vinculada só lê quando a área estiver liberada e aceita.**
- Tarefa única combinada na consulta, separada dos planos que têm registros recorrentes.
- Só o paciente cria: descrição obrigatória (1–5000 caracteres), título opcional (1–120) e
  "Combinada com" opcional, escolhida dentre os vínculos ativos. Essa escolha não libera a área.
- Até 500 tarefas por conta, com trava da conta ao conferir o teto. Antes de responder, pode editar
  ou apagar. Depois de responder, a descrição fica preservada e a tarefa não pode ser apagada (409).
- Uma resposta: texto livre (1–10000 caracteres), "Não consegui fazer" ou "Não faz sentido para mim
  agora". Nas duas últimas opções, comentário opcional (até 10000). Todas são respostas válidas.
- O prazo de edição é a primeira consulta posterior à **primeira resposta**, segundo a agenda do
  paciente. A resposta pode ser iniciada mesmo depois de uma consulta. Sem consulta marcada,
  continua editável. Ao aparecer consulta, o prazo é congelado; antecipar encurta, apagar ou
  desmarcar não reabre um prazo congelado. Sem horário, a consulta fecha a edição no início do dia,
  como na explicação alternativa (DEC-054). Exatamente no prazo, a resposta fica final (409).
- Aba **Tarefas** sempre disponível ao paciente. As abas usam grade de três colunas no celular; o Meus Planos continua condicional. A Comunidade de apoio (DEC-113) também aparece como recurso opcional.
- As tarefas são listadas de qualquer data, mais novas primeiro; na profissional, essa lista não depende do período selecionado para as outras áreas.
- A profissional só lê com vínculo ativo, área **TASKS** liberada pelo paciente e aceite do aviso
  que cobre Tarefas. A área nova começa fechada, inclusive nos vínculos existentes. Nada muda na
  regra de escrita da profissional. "Combinada com" é omitido na visão profissional; o prazo da
  resposta também é omitido quando a agenda não está compartilhada.
- Só tarefas respondidas entram no **Para ler** (tipo TASK, coluna taskId em ReadMark). Alterar a
  resposta depois da leitura volta a contar como atualizado. A leitura pela profissional nunca
  congela prazo nem grava no registro do paciente.
- Rotas do paciente: GET/POST `/tasks`, PATCH/DELETE `/tasks/:id`, PUT `/tasks/:id/response`.
  Profissional: GET `/therapist/patients/:patientId/tasks` na cadeia existente de autorização.
- Aviso **2026-11.6** com área `tasks`, texto e aceite para paciente e profissional.
  Não bloqueia áreas cujo aviso já foi aceito. Textos e status de resposta fora dos logs; sem
  notificação nesta entrega. Fotos e ligação a outras áreas continuam na #151.

## Sono, humor e remédio (DEC-107, #188 e #171)
- Um registro por dia, todo opcional: a hora em que deitou e a hora em que acordou (as horas de sono
  são calculadas), a nota do sono e a do humor (0 a 10), uma palavra ou frase para o dia (até 120
  caracteres) e, para quem liga a
  opção em Conta, "Tomou o remédio como combinado?" (Sim, Esqueci algum ou Hoje não). A noite pertence
  ao dia em que a pessoa acordou.
- O paciente registra e edita os últimos 7 dias. Sem cobrança, sem sequência e sem lembrete diário.
- O "tomou como combinado?" não guarda nome nem dose; os remédios ficam na seção abaixo (DEC-114).
- Duas áreas no vínculo, "Sono e humor" e "Remédio", fechadas para todas as profissionais até o
  paciente liberar. A profissional só lê, sem "Lido". As duas entram no resumo do período, sem a
  palavra do dia.
- **Telas (DEC-108):** o cartão "Sono e humor de hoje" em Meus registros; a aba "Sono e humor", com o
  gráfico das horas de sono e do humor e os dias; a caixa "Registrar se tomei o remédio" em Conta
  (desligar só esconde a pergunta). Na profissional, a aba "Sono e humor" e os blocos no resumo.

## Remédios e o que sinto (DEC-114, #171)
- Anotações do paciente, todas opcionais, em texto livre e sem catálogo, para quem liga "Anotar meus
  remédios e o que sinto" em Conta (desligado por padrão; desligar só esconde).
- **Meus remédios:** nome (até 60), dose e horário (até 40 cada) e a data de início. A dose muda por
  uma **mudança com data**: começou, mudou a dose (com a dose nova) ou parou, com nota de até 200. A
  linha do tempo precisa fazer sentido: começa com "começou", a dose muda e o remédio para só enquanto
  está em uso, e só volta a começar depois de parar. Nome e horário mudam direto.
- **O que tenho sentido:** o que é (até 80), desde quando, a intensidade de 0 a 10 (opcional), a
  ligação opcional a um remédio ("começou depois de algum remédio ou mudança?"), observação de até 500
  e "já passou", com data. **"Como está agora"** anota a intensidade num dia, uma por dia, entre o
  começo e o fim do sintoma.
- **"No começo" ou "com o uso contínuo"** é calculado na leitura: os dias entre a última mudança do
  remédio ligado e o começo do sintoma ("5 dias depois de mudar a dose"), sem corte clínico.
- Nada no futuro e nada antes de 1950. Tetos: 50 remédios, 100 mudanças por remédio, 300 sintomas e
  400 dias de "como está" por sintoma. O paciente edita e apaga tudo; apagar um remédio mantém os
  sintomas, sem a ligação.
- Nas listas e janelas de remédios e do que sente, as datas aparecem com o ano (DD/MM/AAAA), porque
  o histórico atravessa anos; o gráfico do sono e humor, que mostra uma semana, segue com dd/mm.
- O Faísca não avalia se é efeito do remédio, não sugere dose, troca, interação nem parada e não
  avisa a profissional. Push e e-mail nunca falam de remédio nem de sintoma.
- **Caixa própria no vínculo**, "Remédios e o que sinto" (`MEDICATIONS`), fechada para todas as
  profissionais, inclusive nos vínculos que já existiam; a caixa "Remédio" continua só com a adesão. A
  profissional (psiquiatra ou psicóloga) só lê, em `GET /therapist/patients/:patientId/medications`.
- **Resumo do período:** remédios em uso no fim do período, as mudanças com data e tipo, sintomas novos
  e os que passaram e a maior intensidade, sem o nome do remédio nem o texto do sintoma.
- Aviso **2026-11.9** (versão 16) com a área `medications`, atual desde as telas (DEC-115).
- Rotas do paciente: GET `/medications`, PUT `/medications/settings`, POST `/medications`,
  PATCH/DELETE `/medications/:id`, POST `/medications/:id/changes`, PATCH/DELETE
  `/medications/:id/changes/:changeId`, POST `/symptoms`, PATCH/DELETE `/symptoms/:id` e PUT/DELETE
  `/symptoms/:id/checks/:date`.
- **Telas (DEC-115):** na aba Sono e humor, "Meus remédios" e "O que tenho sentido", para quem liga a
  opção em Conta; as mudanças do período viram linhas no gráfico; "Anotar o que estou sentindo" no
  cartão de hoje. Na profissional, a aba Sono e humor aparece com qualquer uma das três caixas, com a
  seção "Remédios e o que sente" só para leitura e o bloco no Resumo do período.
- **Para depois:** sintomas novos e mudanças no "Para ler" da profissional, depois da paginação do
  "Para ler" (#216).

## Resumo do período (DEC-100, #172)
- Números do período aberto na tela, para o paciente ("Meu resumo") e para a profissional, comparados
  com o **período anterior do mesmo tamanho**: dias com registro, atividades, pensamentos (as emoções mais
  presentes, a crença e o efeito da explicação alternativa), tensão, Ação e Meus Planos.
- Só números calculados na hora, sem interpretação, sem texto do paciente e sem guardar nada novo.
- Cada área só aparece com acesso: na profissional, liberada pelo paciente e com o aceite dela; no
  paciente, com o aceite dele. Uma área fechada não entra nem na contagem de dias. Período de até 92 dias.
- **Telas (DEC-101):** na profissional, o cartão "Resumo do período" fica no topo da página do paciente,
  acima das abas, e segue o período da tela; os registros detalhados continuam embaixo. No paciente, "Meu
  resumo" fica em Meus registros, fechado por padrão. Cada bloco tem "Ver registros", que abre a área.

## Síntese do período com IA (DEC-152, #384)
- **O que é:** um texto de apoio para a **psicóloga** preparar a consulta, escrito por IA a partir dos
  registros do paciente.
  - Ele descreve o que aparece e levanta **hipóteses marcadas como hipóteses**, em seis seções: o que
    mais aparece, o que mudou, o que parece ajudar, hipóteses para avaliar, perguntas para a sessão e o
    que não dá para concluir.
  - Nunca traz diagnóstico, rótulo clínico, tratamento, medicação nem avaliação de crise.
- **Quem vê:** só a psicóloga do vínculo, na Fase 1. A psiquiatra e o paciente ficam para a Fase 2 (#108).
- **Quando é gerada:**
  - Um job do servidor roda a partir das 3h (horário de São Paulo) e cobre as **8 semanas até a
    véspera** do dia em que roda.
  - Gera na véspera de cada consulta da agenda do paciente, só se a agenda estiver liberada para a
    psicóloga. Sem a agenda liberada ou sem consulta futura, gera toda segunda.
  - Uma síntese por vínculo e período: rodar de novo no mesmo dia não duplica. No máximo uma síntese
    nova a cada 6 dias por vínculo.
  - Se o provedor falha, a síntese fica como "falhou", e há **uma única** nova tentativa no dia
    seguinte, no mesmo período.
  - A psicóloga não pede "gerar agora".
- **Condições**, conferidas ao gerar e a cada leitura:
  - vínculo ativo com psicóloga;
  - o **consentimento do paciente** naquele vínculo;
  - o aceite da área "Síntese com IA" do aviso pelas duas pessoas (2026-12.1, 12.5 ou 12.6, conforme
    a base dos vídeos, DEC-158).
- **O que entra:**
  - os registros das áreas liberadas no vínculo e cobertas pelo aceite das duas: pensamentos, tensão,
    Ação, atividades, Meus Planos, Tarefas e sono e humor;
  - ficam de fora os remédios (inclusive o remédio do dia), o "Sobre mim", a agenda, as fotos e os vídeos.
- **Base mínima para gerar:**
  - registros que cubram pelo menos 4 semanas, com registros em pelo menos 3 delas;
  - 20 registros de pelo menos 2 áreas.
  - Abaixo disso, fica "base insuficiente" sem chamar a IA.
- **Mínimos de cada afirmação**, conferidos pelas datas e áreas das fontes citadas:

  | Tipo de afirmação | Mínimo |
  |---|---|
  | Tema | 3 registros de 2 semanas |
  | Tendência | 6 registros da mesma área em 3 semanas |
  | Explicação alternativa | 3 pensamentos com a intensidade antes e depois |
  | Relação entre áreas | 14 dias com as duas |
  | Hipótese | 3 registros, um deles já citado num fato aprovado |
  | Pergunta | 1 registro |

  Os números ficam em `ai-synthesis.config.ts`.
- **Envio ao provedor:** a API da OpenAI, com projeto, chave e modelo próprios, armazenamento de
  respostas desligado e saída em JSON de formato fixo.
  - Cada registro vai com um código curto (r1, r2…), a área, a posição no período (dia, semana e dia da
    semana) e os campos.
  - Nunca vão nome, e-mail, identificadores nem datas do calendário.
  - As fontes da resposta só podem ser os códigos enviados.
  - Cada texto vai cortado em 800 caracteres, e o envio tem no máximo 400 registros e 150 mil
    caracteres; acima disso, saem os mais antigos, e a base conta só os enviados.
- **Conferência no servidor** (`ai-synthesis.validate.ts`): o item é reprovado e sai inteiro quando
  - o tipo não cabe na seção;
  - o texto está vazio ou longo demais;
  - o texto tem algarismo de qualquer sistema, caractere invisível ou letra de outro alfabeto;
  - o texto tem um termo da lista de rótulos diagnósticos, tratamento e crise, ou fala de morte,
    suicídio ou autolesão;
  - cita um código inexistente ou fica abaixo do mínimo.
  - No máximo 5 itens por seção. Sem nenhum item além de "o que não dá para concluir", a síntese fica
    como base insuficiente.
- **Crise:**
  - Registros que falam de autolesão, suicídio ou morte entram numa lista à parte.
  - Essa lista junta o que a IA aponta e o que o servidor acha por palavras.
  - A tela mostra só uma frase fixa e neutra com os links e o aviso fixo de que a síntese não
    identifica crise.
  - Sem alerta, e-mail ou push.
- **Guardado** (tabela `AiSynthesis`):
  - período, estado, base, números (os do Resumo do período, sem os remédios), conteúdo conferido,
    modelo, versão das instruções e tokens;
  - ficam as **4 mais recentes** por vínculo.
  - Revogar o consentimento, tirar uma área que entra na síntese, desfazer o vínculo ou excluir a conta
    apaga as sínteses do vínculo na hora.
  - Se isso acontecer durante a geração, nada é gravado: antes de gravar, o servidor trava o vínculo e
    confere tudo de novo.
- **Rotas:**
  - paciente: `PUT /link/:linkId/ai-synthesis` com `{ consent, patientVisible? }`, só no próprio vínculo
    (de outra pessoa ou desfeito, 404). Ligar exige a funcionalidade no ar, psicóloga e o aceite da área
    (2026-12.1, 12.5 ou 12.6, DEC-158); desligar vale sempre, zera `patientVisible` e apaga as sínteses.
    `GET /link` traz `aiSynthesis: 'ON' | 'OFF'` e `aiSynthesisPatientVisible: boolean` nos vínculos com
    psicóloga, só com a funcionalidade ligada.
  - paciente (leitura curta, Fase 2 da #108, DEC-169): `GET /ai-synthesis` (sempre pelo usuário da
    sessão). Com a funcionalidade ligada, aceite da área e vínculo ativo com psicóloga em que
    `aiSynthesisConsentAt` e `aiSynthesisPatientVisible` estão ligados, devolve apenas sínteses `PRONTA`
    filtradas no servidor para `MAIS_APARECE`, `MUDOU` e `AJUDA` (sem `HIPOTESES`, `PERGUNTAS`,
    `NAO_DA_PARA_CONCLUIR`, `sensitive` nem `metrics`), removendo itens de registros apagados e omitindo
    sínteses sem achados nessas 3 seções. Sem esses requisitos, devolve lista vazia.
  - psicóloga: `GET /therapist/patients/:patientId/ai-synthesis`, no prefixo só de leitura. Traz as
    sínteses que não estão gerando, da mais recente para a mais antiga, e esconde a que usou uma área
    que não está mais liberada. Também tira o item que cita um registro que o paciente apagou, a
    marca de registro delicado dele e o dia dele na série de Sono e humor dos números; os itens sem
    fonte ficam, e a síntese que fica sem nenhum achado aparece como base insuficiente. As médias e
    contagens dos números e a síntese de um registro editado não mudam. Sem a funcionalidade, sem
    consentimento, com a psiquiatra ou sem o aceite do paciente, o 403 de sempre; sem o aceite dela,
    `PRIVACY_CONSENT_REQUIRED`.
  - lista de pacientes da psicóloga (`GET /links/patients`, DEC-157): com a funcionalidade ligada,
    cada vínculo com psicóloga traz `aiSynthesis: 'ON' | 'OFF'`. `ON` só com o consentimento do
    paciente e o aceite da área pelas duas pessoas, as mesmas condições da leitura: a tela só
    pede a síntese com `ON`. Com a psiquiatra ou com a funcionalidade desligada, o campo não vem.
- **Ligar e desligar:**
  - começa desligada (`AI_SYNTHESIS_ENABLED`);
  - o job só roda com a retenção confirmada, a chave e o modelo;
  - o teto mensal de chamadas (`AI_SYNTHESIS_MONTHLY_LIMIT`) é reservado no banco antes de cada chamada.
- **Logs:** só identificadores internos, estado, contagens, tokens e tempo, nunca o texto (regra 7).
- **Telas** (DEC-158), só com `VITE_AI_SYNTHESIS_ENABLED` no app:
  - **paciente, em Conta:** no cartão de cada psicóloga, "Síntese com IA (opcional)", com o que é, o
    link para a seção `#sintese-ia` da Privacidade e a caixa "Permitir a síntese com IA para <nome>".
    Sem o aceite do aviso com a síntese, o botão "Ler e aceitar" abre o aceite numa janela; o mesmo
    acontece se a API responder `PRIVACY_CONSENT_REQUIRED`. Ligada: "Desligar apaga na hora as
    sínteses que <nome> recebeu". Não aparece para a psiquiatra nem quando a API não manda o campo;
  - **psicóloga, na página do paciente:** o cartão "Síntese do período" (marca "IA") fica entre o
    "Para ler" e o Resumo do período, só com `aiSynthesis: 'ON'` na lista de pacientes (DEC-157). No
    celular começa fechado e no computador, aberto. Mostra o período e "gerada em", um seletor com as
    até 4 sínteses guardadas, a base (registros, semanas e áreas), o aviso fixo ("Gerada por IA a
    partir dos registros liberados. Não substitui a sua avaliação e não identifica situações de
    crise."), as seis seções sempre na mesma ordem (vazia: "Ainda há poucos registros para dizer algo
    sobre isso.") e, se houver, a frase fixa dos registros delicados com os links;
  - **texto da IA** sempre como texto simples: nada vira link, negrito ou lista. Os únicos links são
    as fontes ("Pensamento · 05/11"), que abrem a aba e a semana do registro;
  - **estados:** sem síntese ainda, "A primeira síntese aparece depois da madrugada de segunda-feira,
    se houver consulta marcada."; base insuficiente e falha com texto próprio; 403 esconde o cartão
    sem erro (o paciente desligou depois de a lista carregar);
  - os números do período (os do Resumo) não aparecem no cartão: o Resumo do período, logo abaixo,
    já os mostra.
  - **Divulgação:** a Privacidade, a página Como funciona (vínculo e profissionais, âncora `#sintese-ia`),
    a Novidade `2026-12-sintese-ia` (só para psicólogas, público `PSICOLOGA`) e a seção `sintese-ia`
    do guia da Faísquinha só ficam ativas com as flags ligadas (DEC-158, DEC-166). Com as flags
    desligadas, nada aparece para quem usa.

## Tela de registros: ciclo ou semana (paciente e terapeuta)
- A tela abre no **ciclo da consulta** atual, com o título "Consulta de dd/mm", o período, quantos
  dias faltam para a consulta e um resumo neutro (dias, atividades feitas, pensamentos e episódios
  registrados). Sem nenhuma sessão na agenda, abre na semana (DEC-050).
- Dá para alternar entre **Ciclo** e **Semana** e navegar entre ciclos ou semanas; o período fica na
  URL e vale para todas as abas.
- A semana vai de segunda a domingo.
- Mostra a lista de atividades e um gráfico comparando vontade × prazer × realização.
- As notas usam uma única cor que varia de intensidade (sem vermelho/verde).
- Ao voltar a uma semana ou ciclo de 1 ano atrás ou mais, uma linha neutra embaixo do título diz
  "há 1 ano" ou "há N anos" (DEC-120). Só orientação: nada antigo é trazido de volta sozinho.

## Buscar nos registros (DEC-112, #152)
- Paciente busca nos próprios registros; a terapeuta só pesquisa os registros de um paciente com
  vínculo ativo e nas áreas liberadas pelo paciente, com os aceites de privacidade válidos para
  ambas as contas. A busca nunca marca o registro como lido.
- Tipos atuais: Atividades, Pensamentos, Tensão, Ação, Sobre mim, registros do Meus Planos, Tarefas,
  Sono e humor e Remédio do dia. Cada área respeita suas caixas de compartilhamento e aceites; uma
  busca conjunta não pode revelar resultado de uma área fechada.
- O termo é obrigatório (até 120 caracteres) e vai no corpo de `POST`, nunca na URL. A busca não é
  gravada em banco, `localStorage`, `sessionStorage` nem no histórico da URL; o app não mantém
  buscas recentes. A API carrega apenas os campos necessários, procura em memória e não faz busca
  textual no SQL, mantendo compatibilidade com futura criptografia dos registros.
- Sem período informado, busca os últimos 90 dias. É possível escolher um intervalo de até 367 dias
  e filtrar por tipo, emoção e intensidade mínima (quando o registro tem esse campo). Resultados são
  paginados, 20 por página (máximo 50), do mais novo ao mais antigo. Cada resultado mostra o tipo,
  a data, o título do registro (no Pensamento, o pensamento automático; na Tensão, a situação) e um
  trecho de **um campo só**, com o nome do campo ("Resposta: …"), sem repetir o título e com os
  valores fixos em texto ("Não consegui fazer"), nunca o código interno (#305). O realce cobre a
  palavra inteira, no título ou no trecho; quando a palavra só aparece no título, não há trecho. O
  trecho corta só entre palavras. A interface permite expandir o registro completo no contexto da
  busca. O link "Ir ao registro original" abre a área e o registro correspondente, respeitando as
  permissões da conta que realizou a busca.
  Quando os resultados são de mais de um ano, um título com o ano separa cada grupo (DEC-120).
- A comparação ignora caixa e acentos. Também aproxima flexões comuns de gênero terminadas em “a”
  ou “o” (por exemplo, “ansiosa” encontra “ansioso”), sem IA nem envio a serviço externo.
- A terapeuta pode filtrar os registros para ler. Esse filtro cobre apenas registros que entram no
  Para ler e que ainda não foram lidos ou foram atualizados depois da leitura; tarefas só entram
  nessa lista depois de respondidas. Atividades e dados diários não têm marca de leitura.
- A busca da terapeuta usa um `POST` estritamente de leitura para manter o termo fora da URL. Ele
  passa pela cadeia de sessão, perfil e vínculo ativo e só devolve registros filtrados pelas áreas
  e aceites; nenhuma outra escrita de terapeuta é permitida.

## Visão da terapeuta
- Lista de pacientes com vínculo ativo. Os dados do paciente (nome etc.) vêm da conta dele, nada é digitado pela terapeuta.
- Por paciente, **só as áreas que ele liberou para ela** (DEC-097, DEC-099); sem nenhuma, a página
  explica que ele ainda não liberou nada:
  - linha do tempo com notas e observações;
  - abas **Atividades | Pensamentos | Tensão | Ação | Meus Planos | Tarefas | Sono e humor**, só as
    liberadas, com um número discreto do **total de registros feitos no período selecionado** (ciclo,
    semana ou meses) quando maior que zero (DEC-184); o total geral de registros **"para ler"** (de
    qualquer data) continua no cartão **Para ler** acima das abas;
  - **Pensamentos**: o Registro de Pensamentos, só leitura, com todos os campos e as duas datas;
  - **Consultas**: a agenda, só leitura, com as sessões desmarcadas e remarcadas e os motivos, e a
    pausa; na lista de pacientes, um selo quando a agenda está em pausa ou foi encerrada;
  - **Tensão**: os Episódios de tensão, só leitura, com todos os campos, as duas datas e um gráfico
    da tensão e da vontade de vocalizar no período, com os dias de consulta marcados;
  - gráficos;
- **Prioridades para a próxima sessão** (#218, DEC-153): o paciente pode marcar e desmarcar vários
  registros próprios com **Quero conversar na próxima sessão**. A psicóloga encontra a pauta no topo
  de **Para ler**, em ordem cronológica dos registros. Marcar como lido conserva o registro na pauta
  até a virada do ciclo (2 horas depois do início da sessão, DEC-182). Na virada do ciclo, a pauta anterior fica acessível no histórico e o paciente
  pode marcar o mesmo registro para a sessão seguinte. Sem consulta, a pauta segue aberta. Cancelar
  ou remarcar uma consulta afeta o ciclo conforme a agenda (DEC-109, DEC-182).
  A pauta contempla Pensamentos, Tensão, Ação, Sobre mim, registros de plano, tarefas respondidas e
  Atividades. A marca é separada do conteúdo e do estado de leitura, e desaparece com o registro.
  A psicóloga só recebe registros de áreas compartilhadas, com vínculo ativo e os aceites aplicáveis.
  Mesmo no histórico, a data da sessão depende da permissão de agenda. O paciente pode consultar a
  própria pauta e seu histórico. Não há IA nem notificações.
- **Período**: a psicóloga abre no **ciclo da consulta** (seção "Ciclo da consulta"), o mesmo que o paciente vê, em todas as abas; dá para alternar para a semana e navegar entre ciclos ou semanas. O ciclo substitui o antigo destaque e o filtro "desde a última consulta" (DEC-050). Sem a agenda liberada, a semana. A **psiquiatra** vê por **meses** (1, 2 ou 3 até hoje, começando em 3), com setas para voltar no tempo (DEC-099).
- **Lido** (DEC-057): a terapeuta marca cada Pensamento, Episódio de tensão, Ação, o "Sobre mim" (DEC-081), registro do Meus Planos (DEC-094), resposta de Tarefa (DEC-106) ou atividade que o paciente pediu para ler (DEC-147) como **lido**
  (e desfaz), ou **todos da lista aberta** de uma vez. Em **Para ler**, a opção **Selecionar registros**
  permite confirmar apenas os itens escolhidos, inclusive prioridades atuais pendentes (DEC-183).
  A seleção continua ao carregar mais, perde itens que deixam de estar disponíveis e é limpa ao sair
  da visão ou trocar de paciente. Nunca marca sozinho ao abrir. Um registro
  que muda depois de lido (edição no dia, explicação alternativa adicionada, ação avaliada, resposta de tarefa editada) volta
  a contar, como **atualizado**. A visão **Para ler** junta as áreas liberadas fora do ciclo, do mais
  antigo ao mais novo, paginada na API em blocos de **50 registros por vez** com cursor (`nextCursor`),
  mantendo os contadores (`counts`) sempre com o total geral de cada área (DEC-123), e com o botão
  **"Carregar mais"** na tela quando houver página seguinte (DEC-139). Quando há **2 ou mais tipos**
  pendentes, a tela mostra um **filtro único por tipo** (`Todos` ou um tipo em `?tipo=...`, filtrado
  também na API via `?type=...`, DEC-186): a pauta segue sempre visível no topo, o botão em lote
  marca apenas os itens carregados do tipo filtrado, trocar o filtro limpa a seleção ativa no modo
  **Selecionar registros**, e zerar o tipo filtrado volta automaticamente para `Todos`. A lista de pacientes mostra quantos faltam ler de cada um, com quem tem
  algo para ler no topo, e o total de todos ("12 registros para ler, de 2 pacientes"). As marcas são da
  terapeuta: o paciente não as vê, salvo o "Lido para o paciente" abaixo, e uma terapeuta nova começa
  sem nenhuma. Nas telas, o texto fala em **"para ler"** (DEC-058).
- **Lido para o paciente** (DEC-117, #130): opcional e **dos dois lados**, por vínculo (psicóloga e
  psiquiatra separadas). O paciente pede, em Conta, para ver quando cada profissional lê os registros
  dele; ela recebe o pedido no app e escolhe **ativar** ou **"Agora não"**. Só com os dois ligados o
  paciente vê a data em que ela leu cada registro, e só:
  - das marcas em dia (LIDO): registro mudado depois da leitura não mostra nada até ela ler de novo;
  - nas atividades, só enquanto o pedido para ler existe, e um pedido novo esconde a leitura antiga
    (DEC-147);
  - das áreas que ele libera hoje para ela e que o aceite dela cobre;
  - com o tipo da profissional, nunca "não lido" nem contagem do que falta.
  O paciente nunca vê a recusa: "Agora não" continua "Pedido enviado" para ele. Qualquer um desliga
  quando quiser; desligar do lado do paciente zera os dois lados, e um pedido novo volta a esperar a
  resposta dela. Desmarcar como lido também tira a data da tela do paciente. As duas contas precisam
  do aceite do aviso que cita o recurso (`2026-11.10`). Sem notificação do pedido por e-mail ou push
  por ora (#82, #32). Telas (DEC-118): a caixa "Quero ver quando [nome] ler os meus registros" no
  cartão de cada profissional em Conta; "Lido pela sua psicóloga em 12/11" no fim do cartão do registro;
  o pedido em "Meus pacientes" e na página do paciente, com "Ativar para [nome]" e "Agora não".
- O perfil de terapeuta não recebe notificações.

## Vínculo paciente ↔ terapeuta
Um paciente tem no máximo **uma profissional ativa de cada tipo**: uma psicóloga e uma psiquiatra
(DEC-097); uma profissional pode ter N pacientes. Todo perfil de terapeuta tem um **tipo**
(psicologia ou psiquiatria), escolhido no cadastro ou ao aceitar o convite (nas telas, a escolha é obrigatória e nada vem marcado,
DEC-099; a API, sem o campo, usa psicóloga),
e pode informar o número do conselho (CRP ou CRM), só para mostrar. O tipo só muda sem vínculo ativo.
Ninguém se vincula a si mesmo. Existem duas formas de criar o vínculo:

### 1. Convite por e-mail (iniciado pelo paciente)
- O paciente informa o e-mail da terapeuta e o sistema envia um link.
- O link não expira, vale uma única vez e pode ser cancelado enquanto estiver pendente.
- Ao abrir o link:
  - quem não tem conta faz o cadastro com o perfil de terapeuta já marcado;
  - quem já tem conta faz login e ativa o perfil de terapeuta, se ainda não tiver.
- O vínculo é criado na hora, sem digitar código.

### 2. Código de vínculo (terapeuta digita)
- O paciente gera um código de 8 caracteres (ex.: `K7M4-P9QX`), sem letras ou números ambíguos.
- O código:
  - vale **24 horas** e uma única vez;
  - é invalidado quando o paciente gera um novo.
- A terapeuta digita o código em um campo da área "Meus pacientes" e o vínculo é criado.
- Limite de tentativas: 5 erros em 15 minutos bloqueiam temporariamente a terapeuta.

### O que cada profissional vê (DEC-097)
- Cada vínculo tem as **áreas liberadas** pelo paciente: Atividades, fotos das atividades (DEC-103),
  Pensamentos, Tensão, Ação, fotos da Ação, "Sobre mim", agenda (com os motivos) e Meus Planos. Os
  vínculos que já existiam começam sem as fotos das atividades.
- **Vínculo novo começa sem área nenhuma**: o paciente escolhe o que cada uma vê. Os vínculos que já
  existiam antes da DEC-097 ficaram com todas as áreas.
- Mudar vale na hora. Área não liberada some para aquela profissional: as rotas respondem 403, e o
  "Para ler" e o número de não lidos não a contam. O resumo do paciente (nome, e-mail, foto) aparece
  sempre; a última e a próxima consulta, só com a agenda liberada.
- Cada profissional tem as próprias marcas de leitura e o próprio mural; o paciente vê os avisos das
  duas.

### Regras comuns
- Com uma psicóloga e uma psiquiatra vinculadas, ou com um convite pendente, o paciente não gera
  outro convite nem outro código. Com só uma delas, dá para chamar a outra.
- Desfazer é por vínculo: desfazer um não mexe no outro.
- Na tela (DEC-098): em Conta, "Quem me acompanha", com um cartão por profissional, as caixas de
  "O que [nome] pode ver" (as fotos da Ação só com a Ação marcada, e as das atividades só com
  Atividades marcada, DEC-104) e "Marcar tudo".
- Na profissional (DEC-099): a profissão vem do cadastro ou do convite e fica em Conta, com o
  conselho; a página do paciente mostra só as abas liberadas; a psiquiatra vê por meses (1, 2 ou 3).
- Quando um vínculo é criado, o paciente é avisado no app e por e-mail e vê o **nome e o e-mail** de quem se vinculou.
- O paciente revoga a qualquer momento e o acesso cai na hora. O registro do vínculo é mantido (`revokedAt`).
  Os registros do paciente não são apagados: continuam na conta dele. Num vínculo novo, a terapeuta volta
  a ver tudo, inclusive o que foi registrado sem vínculo. A confirmação de desfazer conta isso.

## Mural de avisos (DEC-079)
- A terapeuta escreve **avisos** para todos os pacientes com vínculo ativo de uma vez (férias,
  feriado, horários). É de **mão única**: os pacientes não comentam, não se veem entre si e não
  sabem quem mais recebe.
- Só texto, de 1 a 2000 caracteres, sem fotos. A terapeuta cria, edita e apaga os próprios avisos,
  com um limite de publicações por hora.
- O paciente vê **todos** os avisos de cada profissional com vínculo ativo, inclusive os de antes do
  vínculo, do mais novo para o mais antigo. O selo **"Novo"** fica até ele abrir; esse "já vi" é só
  dele. Um aviso editado não volta a ser novo. Ao desfazer o vínculo, deixa de ver na hora.
- A terapeuta **não vê quem leu**.
- **Telas** (DEC-080): a terapeuta escreve, edita e apaga em **Mural** (`/mural`), com atalho em Meus
  pacientes. O paciente vê o aviso mais recente num cartão em Meus registros, que só aparece
  quando há aviso, e todos em **Avisos** (`/avisos`). O selo "Novo" continua durante a visita e
  some na próxima.
- Sem notificação por enquanto: o push e o e-mail de lembrete (#32) ainda não existem. Quando
  entrarem, o aviso novo gera um texto neutro ("Você tem um aviso novo no Faísca"), com
  liga/desliga.
- **Fale com a equipe** (DEC-142, #332): em **Conta**, quem tem o perfil de profissional encontra a
  seção **Fale com a equipe**, que abre uma janela para enviar sugestões, relatar problemas, tirar
  dúvidas ou revisar textos do app (10 a 2000 caracteres, até 5 envios por hora por conta). O topo
  da janela traz o aviso fixo *"Não escreva nomes nem dados dos seus pacientes. Para falar de um
  registro, descreva a tela, sem o conteúdo."* e informa o e-mail da conta onde a resposta chegará.
  A mensagem vai por e-mail pelo Resend para `SUPPORT_EMAIL` (`suporte@minhafaisca.com.br`), com
  `replyTo` da profissional, e não fica guardada no banco nem nos logs.
- **Mural da equipe** (DEC-155, #183/#400): avisos de mão única publicados pela equipe autorizada
  (e-mail em `TEAM_SUPPORT_EMAILS` com 2FA ativo) para todas as profissionais (psicólogas e
  psiquiatras), de 1 a 2000 caracteres, com limite de 10 publicações por hora por conta. A equipe
  acessa o mural por **Conta → Área da equipe** (`/equipe/avisos`), publica, edita e apaga avisos em
  `/team/notices`, nunca vê quem leu e não ganha acesso a registros clínicos. Cada profissional vê
  um cartão discreto no topo de **Meus pacientes** (quando há algum aviso publicado) com o selo
  "Novo" até abrir `/avisos-equipe`, onde lê os comunicados e marca o próprio "já vi" em
  `/therapist/team-notices`; o selo continua durante aquela visita e some na próxima, e editar um
  aviso não o faz voltar a ser "Novo". Sem nova versão do aviso de privacidade.
- **Conversa com a equipe** (DEC-156, #183/#410): conversa privada dentro do app entre cada
  profissional (psicóloga ou psiquiatra) e a equipe autorizada (`TEAM_SUPPORT_EMAILS` + 2FA ativo).
  Exige aceite do aviso de privacidade `2026-12.2` (área `teamSupport`, bloqueando apenas essa
  conversa). Em **Conta → Fale com a equipe**, a profissional abre `/conversa-equipe` (mantendo
  `suporte@minhafaisca.com.br` como alternativa no texto), com aviso fixo para não escrever nomes
  nem dados de pacientes, escolha/troca de assunto (`SUGESTAO`, `PROBLEMA`, `DUVIDA`,
  `REVISAO_TEXTOS`), histórico paginado, cópia em `.txt` e exclusão em cascata com confirmação;
  quando há resposta não lida da equipe, um cartão discreto aparece em **Meus pacientes**. A equipe
  acessa por **Conta → Área da equipe** (`/equipe/conversas`) e responde em `/team/conversations`
  sem acesso a registros clínicos. Cada lado tem o próprio "visto" (sem recibo de leitura exposto)
  e os avisos por e-mail e push são 100% neutros (Regra 3).

## Comunidade de apoio (DEC-113)
- Uma psicóloga pode criar uma comunidade opcional. Só pacientes adultos com vínculo ativo de psicologia podem pedir entrada; a psicóloga aprova ou recusa. A pessoa confirma ter 18 anos ou mais e aceita as regras. A data de nascimento não é coletada.
- Cada pessoa escolhe um apelido de até 40 caracteres. O nome e o e-mail da conta não aparecem para outros pacientes. A pessoa pode escolher se uma mensagem neutra com o apelido será mostrada no feed quando entrar.
- Membros ativos veem o histórico completo de publicações e comentários aprovados, inclusive conteúdos anteriores à entrada. Ao sair, deixam de ver e participar, mas podem pedir entrada novamente; ao voltar, veem o histórico. O fim do vínculo suspende o acesso imediatamente. Nenhum conteúdo comunitário dá acesso a registros clínicos. A lista ainda não tem paginação.
- Publicações e comentários ficam pendentes até revisão humana. A pessoa autora pode editar (o conteúdo volta à fila) e apagar seus próprios itens; o texto apagado vira uma indicação genérica para preservar respostas. Membros podem denunciar conteúdo. A pessoa autora recebe em privado o motivo de uma rejeição/ocultação.
- O feed autenticado informa `isOwn` em publicações e comentários (DEC-159). O valor é verdadeiro só para conteúdo publicado da própria conta, a partir da sessão. Itens apagados mantêm a indicação genérica e o feed não inclui identificadores adicionais de autoria.
- A API da Comunidade aceita `avatarKey` opcional no ingresso (DEC-161). Para alterar a própria escolha, `PUT /community/avatar` e `PUT /therapist/community/avatar` exigem o código do catálogo ou `null` para voltar ao padrão. O paciente precisa de participação e vínculo ativos para alterar depois da entrada. A psicóloga só altera a própria figura na comunidade que administra. As rotas exigem o aceite de Comunidade. O feed devolve apenas o código do catálogo junto a conteúdo publicado de pessoa com participação e vínculo ativos ou da psicóloga responsável; conteúdo apagado e ausência de escolha recebem `null`. As rotas de estado devolvem a escolha da própria pessoa. O código é específico da comunidade e a foto da conta fica no perfil.
- O selo **Você** identifica publicações e comentários próprios no feed do paciente e da psicóloga. Em **Seu conteúdo**, o comentário mostra um link com trecho curto da publicação se ela estiver publicada e visível no feed da sessão. Nos demais casos, aparece **Publicação indisponível.** (DEC-159)
- **Escolher figura** abre o seletor no pedido de entrada. **Alterar figura** abre o mesmo seletor para o paciente que já participa e para a psicóloga responsável. Há 12 figuras e seis cores, com prévia e opção de voltar ao padrão. A figura é decorativa e aparece junto do apelido nas publicações e comentários aprovados (DEC-161).
- A psicóloga responsável vê e publica conteúdo na comunidade, gerencia convites e pedidos e não ganha acesso aos registros do paciente. Ela pode, se quiser, ativar a revisão das publicações e comentários escritos por pacientes da própria comunidade. A opção começa desligada, exige verificação em duas etapas e pode ser desligada a qualquer momento. Ela não revisa o próprio conteúdo: denúncias e conteúdos escritos por ela continuam na fila da plataforma. A plataforma permanece como retaguarda e revisa quando a opção está desligada ou o 2FA da psicóloga não está ativo.
- Antes do pedido de entrada, a pessoa vê quem revisará o conteúdo e aceita essa regra. Mudanças de revisor são registradas no feed para membros ativos; se o 2FA mudar, a troca efetiva também é avisada quando um membro abrir a comunidade. A escolha não amplia o acesso da psicóloga aos registros clínicos. (DEC-122)
- Em **Conta**, **Revisão da comunidade** abre a fila da plataforma. A sessão devolve `isCommunityModerator` apenas como indicador da própria conta, calculado com o e-mail em `COMMUNITY_MODERATOR_EMAILS` e a verificação em duas etapas ativa. As rotas de moderação conferem a mesma regra a cada requisição e exigem o aceite de Comunidade.
- A exclusão da conta do paciente apaga seu conteúdo comunitário. A exclusão da conta da psicóloga apaga a comunidade, as participações, publicações, comentários, denúncias e eventos em cascata.
- Novas entradas voluntárias podem gerar um evento neutro no feed. Não há push nem e-mail nesta versão.

## Autorização (regra inviolável)
- No papel de terapeuta (psicóloga ou psiquiatra): somente requisições GET, apenas de pacientes com
  vínculo ativo e só das áreas que o paciente liberou para ela (DEC-097).
  As exceções não alteram registros clínicos: os dois pedidos que criam o vínculo (digitar o código e
  aceitar o convite, DEC-031), as marcas de leitura da própria terapeuta (DEC-057), a resposta dela
  ao pedido do "Lido para o paciente", que grava só a preferência dela no vínculo (DEC-117), os avisos do
  mural dela (DEC-079), o formulário "Fale com a equipe" em Conta (`POST /profile/team-contact`,
  DEC-142, que só envia e-mail para o suporte sem guardar no banco), o "já vi" do mural da equipe
  (`PUT /therapist/team-notices/seen`, DEC-155), a conversa privada dela com a equipe
  (`/therapist/team-conversation`, DEC-156, com aceite da área `teamSupport`), a gaveta de frases da
  própria conta (`GET`/`PUT`/`DELETE /phrases/favorites`, DEC-171, só o código da frase) e as rotas próprias da Comunidade (DEC-113), que só leem ou alteram conteúdo
  publicado para esse grupo, mediante aceite específico de privacidade. As rotas da equipe em
  `/team/notices` (DEC-155) e `/team/conversations` (DEC-156) exigem e-mail em `TEAM_SUPPORT_EMAILS`
  e 2FA ativo e não concedem acesso a registros clínicos. A psicóloga pode moderar
  somente conteúdo de pacientes da própria comunidade, com 2FA ativo; conteúdo escrito por ela e
  denúncias correspondentes continuam com a plataforma. A moderação da plataforma exige e-mail
  autorizado e 2FA ativo. A moderação é isolada e não concede acesso a perfil ou registros clínicos
  (DEC-122).
  O canal privado de Mensagens (DEC-125) tem rotas próprias para leitura e envio pelas duas pessoas
  do vínculo ativo com aceite da área, sem tocar em registros clínicos.
- No Consultório (DEC-170), a psicóloga ou psiquiatra convidada acessa e altera apenas os dados
  que mantém no próprio Consultório. As verificações de acesso às áreas da conta do paciente
  continuam as mesmas. Sem o convite, fica só a leitura dos registros de sessão que ela escreveu (DEC-201).
- No papel de paciente: acesso somente aos próprios dados.
- Qualquer outro caso retorna **403**: outro método, paciente sem vínculo, vínculo revogado, área não liberada ou dado de outra pessoa.
- Tudo isso é garantido no backend, nunca só na interface.

## Consultório profissional (DEC-170)

- O piloto do Consultório é para contas com perfil de psicóloga ou psiquiatra, e-mail convidado em
  `PRACTICE_ACCESS_EMAILS` e verificação em duas etapas ativa. A lista vazia fecha o piloto. A API
  confere a sessão, o perfil, o convite e a verificação em duas etapas a cada requisição de `/practice`.
  Só ler e baixar os registros de sessão que a conta já escreveu, e trancá-los, dispensa o convite (DEC-201).
- `GET /practice/privacy` apresenta o aviso específico da conta e informa se ela o aceitou: versão
  `2026-12.12` (DEC-177) ou, com os registros de sessão abertos, `2026-12.21` (DEC-193). O aceite de uma
  versão posterior vale para as anteriores. `PUT /practice/privacy` registra o aceite explícito da
  versão mostrada.
  Repetir o aceite preserva a data original. O comprovante é individual e inclui conta, versão e
  data. A exclusão da conta remove esse comprovante. O aceite geral do Faísca continua separado.
- `GET /practice/access` só libera o acesso após o aceite da versão atual.
- A sessão informa se a própria profissional está convidada (`isPracticeInvited`) e em quantas fichas ela
  tem registros de sessão (`practiceNotePatients`, DEC-201), para mostrar os atalhos em Meus pacientes. A API
  confere todas as permissões independentemente do atalho.
- Em **Meus pacientes → Consultório · Pacientes**, a convidada vê a lista e o detalhe lado a lado
  no computador. No celular, a ficha abre a partir da lista. A ficha reúne os dados que a
  profissional cadastrou e, quando há vínculo ativo, os acessos de leitura disponíveis.
- Fichas (DEC-172): `GET` e `POST /practice/patients` listam as fichas ativas e criam uma ficha
  própria. Com `?archived=true`, a lista traz as arquivadas (DEC-201). Cada ficha guarda nome ou apelido
  obrigatório (120 caracteres), contato opcional (160) e observação administrativa opcional (300).
  `GET /practice/patients/:id` lê a ficha da profissional autenticada, ativa ou arquivada, e `PATCH` atualiza
  a ativa. `PUT /practice/patients/:id/archive` retira a ficha da lista ativa e preserva a data original do
  arquivamento em chamadas repetidas. `DELETE` no mesmo caminho **reativa a ficha**, que volta à lista com
  tudo como estava. Na arquivada, mudar os dados, o vínculo ou os registros de sessão, ou marcar consulta
  nova, retorna 409 `PRACTICE_PATIENT_ARCHIVED`. As consultas já marcadas ainda podem ser remarcadas ou
  desmarcadas. Nos dois casos, o horário aceito sai da agenda do paciente vinculado, e a remarcação não manda
  convite novo. O financeiro continua aceitando lançamento (DEC-177).
  A exclusão da conta da profissional remove suas fichas do banco ativo. A profissional pode
  cadastrar pessoas com ou sem conta, sem convite ou e-mail. O que acontece nas sessões fica nos
  registros de sessão (DEC-193), e os pagamentos, no Financeiro (DEC-177).
- `GET /practice/links` mostra os vínculos ativos da própria profissional para seleção.
  `PUT /practice/patients/:id/link` associa um desses vínculos ou retira a associação com
  `linkId: null`. O vínculo na conta do paciente segue governado pelas regras de vínculo.
  A ficha retorna o identificador para abrir as áreas existentes enquanto aquele vínculo está ativo.
  Outra profissional ou paciente não tem acesso à ficha (403).
- Quando uma ficha for ligada a um vínculo, consultar registros da conta do paciente continuará a
  exigir vínculo ativo, área liberada e aceites aplicáveis. O fim do vínculo retira essa leitura
  e preserva a ficha criada pela profissional.
- **Agenda (DEC-175):** a profissional consulta dia ou semana, marca horários em fichas ativas e
  pode remarcar ou desmarcar uma ocorrência futura. O fuso da interface é America/Sao_Paulo.
  A repetição semanal ou quinzenal tem data final e é verificada antes de gravar o conjunto.
  Sobreposições na agenda da profissional não são permitidas.
  A remarcação pode reenviar ao vínculo original. Para enviar a uma pessoa que foi vinculada
  depois do agendamento, marque uma nova consulta.
- **Convites:** só a pessoa do vínculo ativo recebe a proposta. Cada ocorrência tem uma resposta.
  O aceite inclui uma consulta na agenda pessoal se o dia estiver livre e o aviso da agenda tiver
  sido aceito. Recusar ou deixar pendente não muda a agenda pessoal nem o ciclo. Um novo horário
  pede um novo aceite. Desmarcar ou substituir retira somente o horário aceito que ainda estiver
  associado ao convite de um vínculo ativo. Uma edição pela agenda pessoal retira essa associação.
  Quando termina o vínculo, convites pendentes deixam de estar disponíveis e horários já aceitos
  ficam sob controle do paciente. Nenhum dado próprio da ficha aparece no convite.
- **Financeiro (DEC-177):** a ficha tem um valor padrão da sessão opcional (`sessionFeeCents`, de
  R$ 0,01 a R$ 10.000,00). Toda consulta da agenda que já começou e não foi desmarcada entra no
  financeiro **a receber**, pelo valor da ficha, sem a profissional precisar criar o lançamento.
  `PUT /practice/finance/consultations/:id` grava a situação da consulta: **a receber** (com valor
  próprio ou o da ficha), **pago** (valor, data e forma: Pix, dinheiro, cartão ou transferência) ou
  **sem cobrança** (falta, cortesia). O valor pago fica guardado e não muda se a ficha mudar. A data
  do pagamento vai até hoje e aceita adiantamento de até um ano antes da consulta. Consulta futura
  ou desmarcada retorna 409. `GET /practice/finance?month=AAAA-MM` devolve as consultas realizadas
  do mês (pela data da consulta), o resumo (recebido, a receber, sem valor e sem cobrança) e o saldo
  em aberto de todos os meses, com quantas estão a receber há mais de 30 dias. O filtro
  `practicePatientId` mostra só uma ficha, inclusive arquivada, que também aceita lançamento. O mês
  vai de 2020 a 2099. Outra profissional recebe 403.
  O paciente não vê nada do financeiro. A planilha (CSV) é montada no navegador, sem rota nem cópia
  no servidor, e neutraliza células que começam com `=`, `+`, `-` ou `@` (também TAB, quebra de linha,
  espaços antes deles e as versões de largura total). Fora desta etapa: Receita Saúde, nota fiscal,
  carnê-leão, convênios, cobrança automática e lembretes de pagamento ao paciente.
- Em **Consultório → Financeiro**, a profissional navega mês a mês (até o mês atual), vê os cartões
  Recebido, A receber e Sem cobrança e filtra Todas, A receber ou Pagas. "Registrar pagamento" abre
  uma janela com a situação, o valor (em reais), a data e a forma. Um aviso neutro soma o que está a
  receber em todos os meses e diz quantas consultas estão assim há mais de 30 dias, sem push nem
  e-mail. A ficha mostra o valor da sessão e, em **Pagamentos**, o total a receber dela, com o link
  para o Financeiro filtrado por ela. A planilha baixada se chama `faisca-financeiro-AAAA-MM.csv`
  (o nome do arquivo não leva nome de paciente; dentro dela há a coluna Paciente), com BOM e ponto e vírgula para o Excel em português.
- **Resumo do ano (DEC-178):** `GET /practice/finance/year?year=AAAA` soma os pagamentos marcados
  como **pagos** pela **data do pagamento** (e não pela data da consulta, como no mês), de todas as
  fichas da dona, inclusive arquivadas, sem consultas desmarcadas. Devolve o total do ano, o total e
  a quantidade de cada um dos 12 meses e a lista de pagamentos (data do pagamento, data da consulta,
  nome da ficha, valor e forma) para a planilha do ano, como a do mês (DEC-179). O ano vai de 2020 até o atual (no
  fuso do app); fora disso, 400. Outra profissional vê só os próprios pagamentos. Por contar pela
  data do pagamento, a soma dos meses na visão Mês pode ser diferente do total do ano (consulta de
  dezembro paga em janeiro). Não calcula imposto, não emite recibo nem nota e não preenche o
  carnê-leão: só soma o que a profissional registrou.
- Em **Consultório → Financeiro**, a escolha **Mês | Ano** (`?visao=ano`; com uma ficha escolhida, só
  o mês). A visão Ano navega de ano em ano (de 2020 até o atual) e mostra o cartão **Recebido em AAAA**,
  com a quantidade de pagamentos, e os 12 meses com o valor e uma barra proporcional (decorativa; o
  leitor de tela ouve o valor e a quantidade). Uma linha explica que a soma é pela data do pagamento e
  que, por isso, pode ser diferente da soma dos meses na visão Mês. **Baixar planilha do ano** gera
  `faisca-financeiro-AAAA.csv` no aparelho (o nome do arquivo não leva nome de paciente), com data do
  pagamento, data da consulta, paciente, valor e forma (DEC-179), com a mesma neutralização de células
  da planilha do mês. Ano sem pagamento mostra
  um estado vazio neutro, com a planilha desligada.
- Na **Agenda** (#495), o detalhe de uma consulta que já começou mostra a seção **Pagamento** (A
  receber, Pago ou Sem cobrança, com valor, data e forma) e o botão **Registrar pagamento** ou
  **Alterar pagamento**, que abre a mesma janela do Financeiro. Os dados vêm das rotas do Financeiro
  (`GET /practice/finance` do mês da consulta e `PUT /practice/finance/consultations/:id`), com as
  mesmas verificações; a consulta futura não busca nada e continua com Remarcar e Desmarcar.
- **Registros de sessão (DEC-193):** API e telas prontas, com a área fechada até alguém a abrir (roteiro no DEPLOY).
  Só a psicóloga com o e-mail também em `PRACTICE_NOTES_EMAILS` escreve, sempre nas próprias fichas ativas.
  Ler vale também na ficha arquivada e para quem perdeu o acesso e já escreveu algum registro; qualquer outra
  conta recebe 403. Sem a `PRACTICE_NOTES_KEYS`, ou se já há registros e nenhum deles usa uma chave da lista,
  as rotas dos registros e as da senha, menos a de trancar, respondem 503.
  - **Senha de novo (DEC-196):** os registros só abrem depois que a psicóloga digita a senha da conta
    naquele aparelho. Até lá, as rotas que entregam ou gravam registro respondem 403
    `PRACTICE_NOTES_LOCKED`. Em `/practice/notes-access`, `POST` confere a senha e abre, `GET` diz se está
    aberto e quantos segundos faltam, `PUT` avisa que ela está usando os registros (responde como o `GET`,
    sem reabrir o que fechou) e `DELETE` tranca. Senha errada é 400 (429 no 20º erro seguido) e conta no
    mesmo limite das outras rotas que a conferem (DEC-085, DEC-209). O `DELETE` pede só a sessão, para trancar
    até sem a chave, a área ou o convite; os outros três são de quem pode ler os registros e pedem também a chave.
  - Os registros fecham depois de 30 minutos sem uso, 12 horas depois da senha (mesmo em uso) ou quando
    ela tranca, sai da conta, troca a senha ou sai de todos os aparelhos. Fecham também no 10º e no 20º erro
    seguido de senha naquele aparelho (DEC-209). Só o `PUT` conta como uso: a tela o manda quando ela toca, rola
    ou escreve, no máximo uma vez por minuto, porque ele divide o limite de gravações com os rascunhos. As buscas
    não contam. A tela pergunta pelo `GET` antes de pedir registros, porque o 403 dos trancados conta no alerta de
    acessos negados (DEC-141).
  - Cada registro tem **tipo** (demanda e objetivos, evolução, encerramento ou reservado), **texto** de
    até 20.000 caracteres e **dia**: o da consulta ligada (da mesma ficha, já começada e não
    desmarcada) ou uma data informada, de 1950 até hoje. Mandar os dois, ou nenhum, é 400.
  - `GET /practice/patients/:id/notes` lista a versão atual de cada registro, 20 por vez, do
    atendimento mais recente ao mais antigo (`before` e `next`), com rascunhos e anulados.
    `POST` no mesmo caminho cria um **rascunho**.
  - `PUT /practice/notes/:noteId` salva o rascunho e, com `finalize: true`, o finaliza.
    `DELETE /practice/notes/:noteId?revision=N` apaga só rascunho. Depois de finalizado, os dois retornam
    **409**.
  - `POST /practice/notes/:noteId/corrections` grava a versão seguinte, já finalizada, e mantém a
    anterior. São até 50 versões; depois disso, a correção retorna 409. `PUT /practice/notes/:noteId/void`
    anula o finalizado, que continua no histórico e não muda mais. `GET /practice/notes/:noteId` traz a
    versão atual e as anteriores.
  - `revision` (rascunho) e `version` (finalizado) dizem o que a tela estava mostrando. Se o registro
    mudou em outra aba, a gravação e a exclusão retornam 409 em vez de passar por cima.
  - O texto é cifrado antes de ir para o banco. Um texto que não abre volta como `null`, e um rascunho
    nessa situação não pode ser editado nem apagado (409).
  - A ficha informa `sessionNotes` (dá para escrever: área aberta e ficha ativa) e `sessionNotesReadOnly` (há
    registros, mas só para ler). A agenda, só para quem tem a área, informa em `noteStatus` se a consulta está
    sem registro, com rascunho ou com registro finalizado. As duas funcionam com os registros trancados, porque
    não mostram o texto deles.
  - **PDF (DEC-201):** `POST /practice/patients/:id/notes/pdf` recebe o tipo, a senha da conta e, se quiser, o
    período (`from` e `to`, a partir de 1950, pelo dia do atendimento, com as duas pontas dentro). Os dois tipos
    vão do atendimento mais antigo ao mais novo:
    - `COMPLETE`, o **arquivo da psicóloga**, leva tudo: finalizados com as versões anteriores, reservados,
      anulados e rascunhos, cada um marcado. Um texto que não abre fica marcado no lugar dele.
    - `PATIENT_COPY`, a **cópia para o paciente**, leva só o texto atual dos finalizados, com a data da correção
      quando houve. Reservados, rascunhos, anulados e versões anteriores nunca entram. Uma frase igual em toda
      cópia diz que ela é do período indicado, que os corrigidos aparecem com o texto atual e que os três
      primeiros não fazem parte dela (DEC-204). Se um texto não abre, a cópia não é gerada (409).
  - A senha é pedida a cada PDF. Errada, ela conta no limite da DEC-085 e da DEC-209; com a senha certa, um pedido
    recusado por outro motivo não conta. Período sem registro retorna 409. Mais de 300 páginas, ou texto demais para
    montar, retorna 413: nada é cortado. São até 5 pedidos por minuto por conta. A API monta dois PDFs por vez, um por
    conta, somando os do ciclo (429). O PDF não fica guardado, e a API confere o acesso de novo antes de entregar.
    O nome do arquivo é `faisca-registros-AAAA-MM-DD.pdf` ou `faisca-copia-paciente-AAAA-MM-DD.pdf`.
  - Cada PDF manda um **e-mail** para a dona da conta, com o horário e o aparelho, sem o paciente nem o tipo do
    arquivo. Não dá para desligar. São no máximo 5 avisos por conta em 24 horas (DEC-204): do sexto PDF em diante,
    ou se o envio falhar, o PDF sai sem o e-mail.
  - `GET /practice/patients/:id/notes/summary` diz, no período, quantos registros vão na cópia e quantos são
    reservados, rascunhos e anulados, sem abrir nenhum texto.
  - **Sem o convite ou a área (DEC-201):** quem já escreveu registros continua com a leitura deles, o resumo e os
    dois PDFs, com a verificação em duas etapas, o aviso dos registros aceito e a senha naquele aparelho.
    `GET /practice/notes/patients` traz só o nome das fichas com registros, quantos são e, nas arquivadas, desde
    quando.
    Qualquer escrita retorna 403. Sem o convite, o resto do Consultório continua fechado.
  - **Telas (DEC-200):** na ficha, a seção **Registros da sessão** pede a senha, lista os registros e traz
    **Novo registro** e **Trancar**. Quando fecham, o texto sai da tela e da memória. O que ainda não foi salvo
    fica só na memória daquela tela e volta depois da senha. Sem internet, Trancar cobre na hora e insiste, em
    qualquer tela do app aberto, até a API confirmar. Na Agenda, a consulta que já começou mostra "Sem registro de sessão" ou "Registro em
    rascunho", e o detalhe leva à ficha. Uma falha passageira nas conferências automáticas do Consultório não
    fecha a tela aberta.
  - **Telas do PDF (DEC-205):** abaixo da lista, **Baixar tudo em PDF** e **Cópia para o paciente** abrem uma
    janela com o período, o que vai e o que fica fora, e a senha. Ela avisa, sem impedir, quando faltam o nome
    completo ou o CRP no perfil. Sem nada para o PDF no período, o botão de baixar fica desligado. O filtro
    **Arquivadas**, em Pacientes, abre a ficha só para leitura, com **Reativar ficha**. Quem perdeu o convite
    chega por **Meus pacientes → Consultório · Registros de sessão** e vê, depois da senha, só as fichas com
    registros.
  - O paciente não vê os registros no app, nenhuma IA os lê e o Faísca não os apaga por conta própria.
    Excluir a conta da profissional apaga tudo. Se há registros, `POST /auth/delete-account` só aceita com
    `practiceNotesKept: true`, a confirmação de que ela guardou os que precisa manter. Sem ela, responde 409
    antes de conferir a senha, e nada é apagado (DEC-201). A janela de excluir diz em quantas fichas há registros
    e traz a caixa da confirmação.
- Em **Consultório → Agenda**, a semana abre em colunas no computador. O celular abre no dia
  e mostra a semana em lista. Em **Meus registros**, um aviso neutro leva o paciente a **Consultas**,
  onde ele pode responder ao convite. Os horários aceitos seguem o resumo da agenda pessoal.
- No aviso do Consultório, a profissional é a controladora dos dados de seus pacientes nessa área
  e o Faísca atua como operador. Revisar com assessoria jurídica o contrato de operador, os prazos
  de guarda, a devolução e a exclusão de conteúdo na saída e a verificação de CRP/CRM (DEC-016)
  antes de tratar dados de pacientes no Consultório.

## Mensagens privadas (DEC-125)
- Em **Mensagens**, paciente e psicóloga ou psiquiatra veem as conversas dos seus vínculos ativos.
  As duas pessoas precisam aceitar o aviso de privacidade `2026-11.11` para consultar ou enviar.
  A conversa tem texto de até 2.000 caracteres, assunto (logística ou dúvida breve) e data, sem
  anexos nem recibos de leitura. O canal não atende urgências e a resposta depende da disponibilidade.
- O assunto é escolhido na primeira mensagem. A resposta segue o assunto da mensagem mais recente
  quando a pessoa começa a digitar. Para iniciar outro assunto, ela usa **Mudar de assunto** antes de enviar.
- **Mensagem nova (DEC-127):** cada pessoa tem o próprio "visto" da conversa. Chegou mensagem da
  outra pessoa depois dele, o menu mostra "Mensagens •" e a conversa aparece com "Nova" na lista, com
  uma prévia da última mensagem (até 80 caracteres) e a data. O "visto" de uma pessoa nunca aparece
  para a outra (sem recibo de leitura). O aviso de urgência cita o CVV (188) e o SAMU (192).
- **Sobre um registro (DEC-128):** o paciente pode escolher o assunto "Sobre um registro" e apontar um
  registro dele, só das áreas liberadas para aquela profissional. A conversa mostra um cartão com o
  tipo, a data e o começo do título, que abre o registro. A profissional responde sobre ele, mas não
  aponta registro novo, e pode desligar em Mensagens "Receber mensagens sobre registros" (começa
  ligado). Sem a área liberada, sem os aceites ou com o registro apagado, o cartão diz "Registro
  indisponível". Avisos por e-mail e push não citam o registro.
- O histórico pode ser baixado enquanto o vínculo estiver ativo. Revogar o vínculo suspende todo
  acesso dos dois lados. O histórico não aparece num novo vínculo. Excluir qualquer uma das contas
  apaga a conversa do banco ativo.
- Os avisos por e-mail e push são neutros e começam ligados. Cada parte escolhe os canais em Conta → Notificações → Configurar avisos de mensagens.
  Push depende de permissão e inscrição do aparelho. As mensagens ficam disponíveis no app mesmo
  quando os dois canais estão desligados.

## Lembretes (somente perfil paciente)
- Em Conta → Notificações, o paciente escolhe **um canal único** (DEC-089): **E-mail** (padrão) ou **Notificação no aparelho** (Web Push). Se o envio por notificação falhar ou não houver mais aparelho inscrito, o lembrete **cai automaticamente para o e-mail** e grava `lastFallbackAt` para avisar no app.
- Existem dois tipos de lembrete, ligados por padrão para novos perfis de paciente (DEC-125),
  cada um com liga/desliga e horário próprio. Contas existentes mantêm as escolhas anteriores:
  - **Manhã** (padrão `08:00`): enviado se houver **Atividade `PLANEJADA`** ou **Ação `PLANEJADA`** para hoje.
  - **Noite** (padrão `20:00`): enviado se houver **Atividade `PLANEJADA` ou `PENDENTE`** ou **Ação `PLANEJADA`** com data até hoje.
- **Horário de silêncio** (ligado por padrão, das `22:00` às `07:00`, ajustável): nenhum lembrete sai dentro desse intervalo; o que cairia nele aguarda e sai no fim do silêncio.
- **Pausar lembretes:** o paciente pode pausar os lembretes até uma data escolhida (de hoje até 1 ano à frente) ou retomar a qualquer momento; passada a data, os lembretes voltam sozinhos.
- No máximo um envio por tipo por dia de referência (2 no total), garantido por `NotificationLog`.
- Horários em intervalos de 15 minutos, no fuso America/Sao_Paulo.
- O texto é sempre neutro (regra 3): nunca inclui nome de atividade, nome de ação, notas ou observações, e respeita o ajuste **Linguagem direta** (DEC-087).
- Sair de um aparelho remove a inscrição de push daquela sessão; trocar a senha remove as dos outros aparelhos e mantém a do aparelho atual; "Sair de todos os aparelhos" remove todas (DEC-085, DEC-089).

## Privacidade (LGPD)
- Tarefas exigem a versão `2026-11.6` (DEC-106), Sono e humor e Remédio exigem `2026-11.7` (DEC-107), e a Comunidade exige `2026-11.8` (DEC-113), apresentadas junto com o texto novo no app.
- O sistema coleta nome, e-mail e senha (guardada só como hash), os registros e o que o aviso de privacidade descreve (preferências da conta, dados de segurança como os da verificação em duas etapas e os erros de senha com a conta aberta, vínculos e lembretes); nada além disso.
- Um **aviso de privacidade** público (`/privacidade`) diz quem é o responsável, o que é coletado e para quê, quem vê, onde os dados ficam, por quanto tempo, os direitos da pessoa e o contato. Ele tem link no cadastro, na tela de entrar, no rodapé do app e em Conta.
- Como os registros são dados de saúde (dado sensível na LGPD), o cadastro pede consentimento específico e destacado. A API grava a data e a versão do aviso aceito.
- Quando o aviso muda para cobrir dados novos, quem aceitou a versão anterior aceita de novo antes de usar a parte nova. Cada área exige a versão que passou a citá-la: o RPD, a partir da `2026-10.2`; os Episódios de tensão, a partir da `2026-10.3`; a agenda (hora, motivos e pausas), a partir da `2026-10.4`; a Ação, a partir da `2026-10.5`; as fotos da Ação, a partir da `2026-10.6`; as fotos das atividades, a partir da `2026-11.5` (DEC-103). Sem ela, só aquela área fica bloqueada (para paciente e terapeuta), e o resto do app funciona. Uma versão nova não bloqueia de novo uma área já liberada, e um aceite só libera todas. O "Sobre mim" exige a `2026-11`, e o Meus Planos, a `2026-11.2`. Uma versão sem área nova (a `2026-10.7`, das cópias de segurança; a `2026-11.3`, com os dados do 2FA, as mensagens ao suporte e o contato; e a `2026-11.4`, com as várias profissionais e as áreas liberadas) pede o aceite numa faixa no topo de Meus registros e de Meus pacientes, sem bloquear nada (DEC-078, DEC-096, DEC-098). Essa faixa diz a data e o que mudou na versão mais recente, e lembra que pode haver outras mudanças desde o último aceite (DEC-207).
- O aceite e o cadastro gravam a **versão do aviso que o app mostrou**: outra versão é recusada (409,
  com o pedido de atualizar o app), e um app antigo, que não manda a versão, grava a anterior, sem
  liberar a área nova (DEC-105).
- O contato do aviso é `suporte@minhafaisca.com.br` (DEC-096).
- Nenhum documento pessoal é solicitado.
- **Cópia de segurança** diária do banco, criptografada antes de sair do Railway e guardada no Cloudflare R2: 7 cópias diárias e 4 semanais, que expiram em até 5 semanas. Só é aberta para recuperar dados depois de um problema grave (DEC-075, DEC-078).
- A pessoa pode excluir a própria conta, o que apaga todos os seus dados e vínculos do app na hora. Nas cópias de segurança, eles expiram em até 5 semanas; se uma cópia for restaurada, as contas excluídas depois dela são apagadas de novo (DEC-077). A exclusão é confirmada com a senha, derruba todas as sessões abertas e gera um e-mail neutro avisando que a conta foi excluída e o prazo das cópias. A janela de excluir lembra ao paciente com vínculo ativo que, para só dar um tempo, basta desfazer o vínculo. Quem tem registros de sessão no Consultório precisa antes confirmar que guardou o que precisa manter (DEC-201).
- Nenhum dado real em seeds, fixtures ou testes.

## Praticar (DEC-188, #531; DEC-189, #536)
- **Praticar** (`/praticar`) fica no menu principal, entre Mensagens e Ajuda, para qualquer perfil
  com sessão: paciente, psicóloga e psiquiatra. Sem sessão, a rota leva ao login e volta ao treino.
  Pensamentos mostra um convite discreto ("Quer praticar com exemplos inventados?"), e Como funciona
  tem uma seção própria.
- O treino **"Que pensamento é esse?"** mostra um exemplo inventado por vez: a situação e o
  pensamento. A pessoa marca os padrões que acha que aparecem, entre os 8 da lista (tudo ou nada,
  generalização, filtro mental, leitura mental, catastrofização, raciocínio emocional, "deveria" e
  rótulo), nenhum ou **Não tenho certeza**, que desmarca os outros. **Ver explicação** funciona
  sempre.
- A explicação mostra, em tom neutro, o que a pessoa marcou, os **padrões que aparecem**, os que
  **também fazem sentido** e uma pergunta **para pensar**. Nos exemplos de preocupação que faz
  sentido, aparece "Nem todo pensamento difícil é um padrão". Padrão marcado que a explicação não cita
  aparece em **Sobre o que mais você marcou**, com a definição. Depois, **Mais um exemplo** ou **Por
  hoje é só** (em Linguagem direta, **Encerrar**).
- Os 30 exemplos vêm sorteados a cada visita, sem repetir na mesma visita; os dois do chefe vêm
  juntos, com o aviso "Mesma situação, outro pensamento". No fim, "Esses foram todos os exemplos por
  enquanto" e **Ver de novo**, em outra ordem.
- Sem placar, contador, nível, sequência, cronômetro ou cor de certo e errado. O foco vai para o
  título do exemplo, da explicação ou da mensagem a cada passo.
- **Nada é gravado:** o conteúdo é fixo no front, sem chamada à API, sem banco e sem guardar no
  aparelho. A profissional não vê se o paciente usou o treino.
- A tela avisa que é material educativo e não substitui a terapia, e cita as fontes da TCC usadas.

## Página pública “Como funciona” (DEC-124)
- A página `/como-funciona` é acessível sem sessão e pode ser aberta por links em Entrar, Cadastro,
  Conta e no rodapé; depois de entrar, o link **Ajuda** no cabeçalho também permite consultá-la sem
  sair da conta. Ela explica, em linguagem acolhedora e curta, a criação da conta, o vínculo e as
  permissões, cada área disponível, o treino Praticar, os recursos para profissionais, a instalação do PWA, segurança
  e privacidade, o ditado por voz e dúvidas frequentes.
- A página explica o que cada área faz e quem pode ver seus dados, sem orientar a execução de
  técnicas clínicas nem substituir a psicóloga. Cada seção clínica termina com “Na dúvida,
  converse com a sua psicóloga”. As descrições clínicas precisam ser revisadas por uma psicóloga
  antes de a página entrar em produção.
- Capturas de tela devem mostrar apenas dados fictícios e informar a data em que foram feitas. O
  texto escrito é a referência quando a interface mudar; a página deve ser revisada sempre que
  mudar um fluxo, uma área, as permissões, a privacidade, a segurança, a instalação ou uma dúvida
  frequente descrita nela.
- A página informa `suporte@minhafaisca.com.br` para dúvidas e comunicação de possíveis falhas de
  segurança. `/.well-known/security.txt` publica esse contato e a validade da política.
- Links para âncoras levam o foco à seção correspondente, para navegação por teclado e leitores de
  tela.

## Compartilhar um registro com a profissional (DEC-163, #226)

- Em um registro próprio, **Compartilhar registro** permite escolher a psicóloga ou a psiquiatra vinculada. A lista indica quando a área está fechada ou falta aceite. O botão não muda permissões.
- A pessoa pode abrir o menu do aparelho ou copiar `Você recebeu um link do Faísca.` e o endereço `/r/:id`. A mensagem não leva título, conteúdo, tipo ou identidade. `:id` é uma referência aleatória que pertence ao par registro e vínculo, sem cópia do registro.
- `GET /record-shares/recipients` e `POST /record-shares` exigem perfil de paciente e registro próprio. O POST confere a profissional escolhida, o vínculo ativo, a área e os aceites aplicáveis e reutiliza a mesma referência para o mesmo par.
- `GET /record-shares/:id` exige sessão com perfil de profissional. Confere a destinatária exata, o vínculo ainda ativo, a área compartilhada, os aceites aplicáveis e se o registro ainda existe. Quando permitido, devolve somente a localização necessária para abrir o registro na tela habitual, que aplica suas próprias permissões. Em caso de recusa, a tela mostra apenas que o link está indisponível. Sono e humor e Remédio do dia são conferidos separadamente.
- Os tipos são Atividade, Pensamento, Tensão, Ação, Tarefa, Plano, Registro de plano, Sono e humor e Remédio do dia.
- A psiquiatra só recebe links para registros até hoje, dentro do período de leitura das suas telas (DEC-099).

## Compartilhar o Faísca (DEC-134)
- Em Conta, pacientes e profissionais podem enviar um convite para conhecer o Faísca. O botão
  **Compartilhar** abre o menu do aparelho quando disponível. **Copiar convite** copia a mensagem e
  o link, com seleção manual se a cópia automática estiver indisponível.
- A mensagem explica como os registros podem apoiar as conversas na terapia. O link público leva
  a `https://minhafaisca.com.br/como-funciona`. Mensagem e link são fixos, sem dados da conta,
  registros, código de indicação ou rastreamento individual.

## Tom e interface
- Interface calma e acolhedora, sem aparência clínica, com modo claro e escuro. Exceção: o RPD usa termos clínicos suaves (DEC-039).
- Textos acolhedores ("Conta como foi?") por padrão, ou literais e objetivos com **Linguagem direta** ligada ("Avaliar atividade", DEC-087); nos dois modos, sem gamificação nem mensagens que gerem culpa.
- **Retorno ao guardar um registro** (issues #93 e #300): quando o paciente conclui uma atividade pelo "Conta
  como foi?", avalia uma Ação, salva Pensamentos ou Tensão (incluindo alterações permitidas e explicação
  alternativa), registra "Não aconteceu" ou "Não deu desta vez" ou registra diretamente em "Já fiz",
  o cartão assenta (~300 ms) e um ✓ se desenha uma vez num círculo
  verde-sálvia no canto dele; o leitor de tela ouve "Registro guardado.". É reconhecimento calmo, sem
  confete, "parabéns", contador ou movimento contínuo. O ✓ some ao abrir outra ação ou sair da tela.
  Com **Menos movimento** (conta ou sistema), nada se move e o ✓ aparece pronto. Só no contexto do
  paciente. Só aparece após salvar por inteiro, inclusive se a pessoa enviou um anexo; se a gravação
  falhar ou for parcial, fica o aviso correspondente. Voltar, avançar ou recarregar a página não
  repete a confirmação. Planejar uma atividade ou Ação não aciona esse retorno.
- **Sair sem salvar** (DEC-190, #341): nas páginas de Ação, Pensamentos, explicação alternativa, Tensão,
  plano e registro de plano, sair com algo preenchido e não salvo abre "Sair sem salvar?", com
  **Continuar preenchendo** (em destaque, e também o Esc) e **Sair sem salvar**. Com *Linguagem direta*,
  o texto é literal e o primeiro botão é **Voltar ao formulário**. Sem mudança desde que abriu, sai
  direto. Vale para Cancelar, "‹ Voltar", menu, Voltar do navegador e "Sair" da conta; ao fechar ou
  recarregar a aba, o aviso é o do navegador. Nada do que foi escrito é guardado no aparelho. Vale
  também, no Cancelar, no Esc e no Voltar (DEC-191), para as janelas de Atividade, Ação, Sono e humor,
  Remédios, Tarefas e Consultas, e, para a profissional, na ficha, na consulta e na cobrança do Consultório, no
  mural de avisos e no plano criado para o paciente.
- **Som e vibração ao salvar** (DEC-135): nos mesmos momentos do ✓, um som curto (Gota, Sino suave ou
  Madeira; duas notas subindo apenas ao concluir uma atividade pelo "Conta como foi?") e uma vibração leve, escolhidos em
  `Conta › Acessibilidade › Sons e vibração`, com volume e prévia. Começam desligados e ficam só no
  aparelho. Na primeira vez que o ✓ aparece, um convite discreto oferece Ouvir, Ligar som e Agora não.
- **Datas com o ano quando são de outro ano** (DEC-120): no app inteiro, uma data deste ano aparece
  como "15/09" ou "segunda-feira, 21/09"; de outro ano, no passado ou no futuro, ganha o ano
  ("15/09/2025", "21 a 27 de set. de 2025"). Os rótulos dos eixos dos gráficos ficam sem o ano. Os
  remédios e o que a pessoa sente mostram sempre o ano (#241).
- PWA instalável; usar o app exige conexão.
- **Card de Novidades:** uma melhoria do app é avisada uma vez, no topo das telas, até a pessoa
  tocar em "Entendi". O "já vi" fica na conta (vale em todos os aparelhos), e quem se cadastra
  depois não recebe como novidade o que já existia (DEC-054, DEC-055).
- **O que há de novo:** uma página reúne todas as novidades da pessoa, da mais nova para a mais
  antiga, com a data, inclusive as já vistas; abrir a página não fecha o card (DEC-060).
- **Avisos por e-mail de novidades importantes (DEC-119):** a pessoa pode desligar separadamente
  os avisos por e-mail em Conta → Notificações. Eles começam ligados, conforme a preferência do produto para
  notificações; desligar não afeta mensagens transacionais, lembretes nem avisos de segurança.
  Enviamos um e-mail individual até cinco minutos depois da publicação, apenas para novidades
  importantes cadastradas para e-mail; correções pequenas e mudanças internas ficam no app. O
  público é o definido para a novidade. Só recebe quem confirmou o e-mail, já tinha conta na data
  em que a novidade entrou no ar e estava inscrito nessa data. Novidades anteriores à ativação do
  recurso não geram e-mails retroativos. O texto é fixo, breve e neutro, sem registros, dados de
  saúde ou rastreamento de abertura; falha no envio não afeta o card nem o histórico dentro do app.
- **Dicas discretas de recursos do app (DEC-164, #153):** cartão discreto no topo das telas (nunca
  modal, nunca no meio de um formulário) que apresenta recursos do Faísca no momento certo, com
  frase curta, **"Entendi"** e um botão expansível (**"Como ativar"** / **"Como usar"**) que abre
  um passo a passo curto dentro do próprio cartão (sem dispensar a dica), com atalho direto para a
  tela do recurso quando existe e link para o guia completo em *Como funciona* (tudo adaptado também
  à *Linguagem direta*). Mostra no máximo uma dica por dia (fuso `America/Sao_Paulo`), separada por
  perfil (paciente e profissional), respeitando a prioridade
  `aviso de privacidade > Novidades > dica`. O que já foi visto fica salvo na conta no servidor
  (vale em todos os aparelhos), e a pessoa pode desligar em **Conta → Notificações** ("Não mostrar
  mais dicas").

## Fora do escopo (por ora)
- Exportação geral CSV/PDF (fora do PDF do ciclo, do PDF dos registros de sessão, da planilha do financeiro e da cópia dos dados próprios em ZIP)
- Modo demo
- Uso offline com sincronização
- Mais de uma profissional do mesmo tipo por paciente (hoje, uma psicóloga e uma psiquiatra)
- Verificação de CRP ou CRM (o número do conselho é só informado pela profissional)

### Ajuda com IA (#346, DEC-145, DEC-148 e DEC-149)

Quando habilitado, o botão flutuante **Ajuda com IA** abre um painel nas telas de quem tem sessão
ativa, tanto pacientes quanto profissionais. O painel apresenta a Faísquinha, assistente de IA, explica
para que serve a ajuda e também pode ser aberto no guia **Como funciona**, que continua público.
Cada envio exige confirmação explícita do aviso
`help-2026-11-27`. A API recebe somente a pergunta (3 a 500 caracteres), o aceite e sua versão.
O provedor recebe essa pergunta e a seleção versionada do guia público, em uma chamada independente.
A IA seleciona identificadores de seções. O servidor monta a resposta somente com os textos
aprovados dessas seções, em texto simples, com links locais. Texto livre gerado pelo modelo é descartado.
Os textos têm tom amigável, calmo e direto. Cada trecho responde a uma dúvida específica e começa
pelo passo que a pessoa pode seguir. Busca e filtros ficam em um trecho próprio, assim como ligação
entre registros. Quando a pessoa pede um exemplo de registro preenchido (#404, #408), o chat pode mostrar
o caso fictício da seção **Exemplos práticos** do guia, com fonte própria e os campos preenchidos. A
fonte abre o exemplo correspondente, agrupado por assunto. Exemplos de uso das funções (#409)
incluem uma situação fictícia, como usar a função e o resultado que aparece no Faísca, de acordo com
o perfil, os aceites e as permissões da função. O provedor recebe os títulos e termos
do catálogo para selecionar a fonte e o servidor monta a resposta com os campos aprovados. Pedidos de orientação ou
interpretação de relatos pessoais seguem o encaminhamento à profissional. Em assuntos como
privacidade e exclusão de conta, a orientação é gentil e objetiva.
A Faísquinha fala em primeira pessoa, num tom acolhedor e breve (DEC-150): cada resposta com fonte
começa pela frase fixa "Achei isto no guia:". A IA também escolhe um motivo numa lista fixa, e sem
fonte o servidor mostra a frase aprovada desse motivo: dúvida do app sem resposta no guia orienta o
suporte e a profissional, pergunta clínica encaminha à profissional e assunto fora do app explica
que a ajuda é só sobre o Faísca. Cumprimentos e perguntas sobre a própria Faísquinha recebem uma
apresentação que diz que ela é uma assistente de IA, e agradecimentos recebem uma resposta curta
(DEC-151). O assistente opera sem ferramentas e sem consultas a registros pessoais.

A IA interpreta a intenção da mensagem antes da resposta (#366, DEC-162), sempre escolhendo em listas
fixas, e o servidor continua montando o texto só com frases aprovadas:
- **intenções combinadas:** um cumprimento ou agradecimento junto de outra intenção vira uma abertura
  curta ("Oi!" ou "De nada!") antes da resposta. Com fonte, a resposta começa por "Oi! Achei isto no
  guia:" ou "De nada! Sobre a sua dúvida, achei isto no guia:". Só cumprimento ou só agradecimento
  continua com a frase própria, sem abertura repetida;
- **mensagem ambígua** (sobre o app, mas sem dar para saber o que a pessoa quer fazer): a Faísquinha
  pergunta de volta. Com até três seções possíveis, elas aparecem só como links, no lugar das
  fontes, sem os trechos; sem pista, a frase pede o que a pessoa quer fazer, com exemplos;
- **fora do app:** a frase explica o limite pelo tema: outro aplicativo, pedido de tarefa (escrever,
  traduzir, calcular) ou assunto geral. Desabafo e relato de como a pessoa está continuam no
  encaminhamento à profissional.

As mensagens fictícias de exemplo ficam em `help-intents.ts`, configuráveis pela equipe por PR: uma
lista entra nas instruções da IA, e outra, nunca enviada nas instruções, serve para avaliar frases
novas no script local `scripts/help-intent-eval.ts`.

Antes de cada envio, a interface obtém um token CSRF em GET /help/csrf. O POST /help/ask exige o token no cabeçalho e um cookie assinado e vinculado à sessão. Tokens ausentes, alterados ou de outra sessão retornam 403 antes de consumir cota.

O limite é 10 tentativas por conta e dia de São Paulo, reservado atomicamente no banco antes
da chamada. Falhas também contam. Há limite adicional de três tentativas por minuto por conta.
O banco guarda somente a contagem, o dia, a versão e o horário do aceite, com exclusão em cascata
com a conta. Contagens com mais de 30 dias são removidas na próxima utilização da conta.
O painel mostra as perguntas e respostas em balões, com o campo de digitação e o botão **Autorizar e
enviar** fixos abaixo da conversa. No computador, o painel ocupa a lateral direita de cima a baixo; no
celular, sobe da base. O aviso de envio à OpenAI fica visível junto do campo,
antes do envio. O limite diário não aparece no painel (DEC-151): só a mensagem de quando ele é atingido. Os atalhos aparecem na conversa, abaixo da boas-vindas, com a pergunta inteira, e
preenchem o campo para revisão. Eles ficam em cinco temas (DEC-165), escolhidos em **Sobre o que é a sua
dúvida?**; cada tema mostra três perguntas, para o painel não empurrar a conversa para baixo no celular, e
continua disponível depois da primeira pergunta. **Conhecer o Faísca** (aberto no começo) pergunta o que é a
plataforma, como ela ajuda a organizar o acompanhamento entre consultas e o que dá para fazer no app
(#401, DEC-154). **Registrar** ensina a registrar um pensamento, planejar uma atividade e ver um registro de
Tensão preenchido; **Consultas e profissional**, o ciclo da consulta, a pauta da próxima sessão e o que a
profissional vê; **Organizar**, ligar e buscar registros e usar Meus Planos; **Conta e celular**, instalar no
celular, recuperar a senha e ativar a verificação em duas etapas. Essas perguntas também podem ser feitas com outras
palavras, e as respostas citam fontes do guia público. Perguntas sobre a assistente continuam recebendo sua apresentação.
A confirmação acontece ao acionar o botão de envio de cada pergunta. A conversa fica na memória do painel e é descartada ao
limpá-lo, fechá-lo ou trocar de conta. Mensagens anteriores ficam visíveis no painel e cada envio leva
somente a pergunta atual. Links de fonte fecham o painel e levam à seção do guia. No provedor, a requisição
usa `store: false`, com retenção de monitoramento sujeita ao contrato e à configuração confirmados
antes da ativação. O aviso `2026-11.16` explica esse processamento e preserva os avisos anteriores.

### Revisão leve opcional com IA (#422, DEC-160)

Quando habilitada, oferece ao paciente apoio opcional de **revisão estritamente leve** durante a
digitação ou edição de relatos longos ainda abertos: corrige apenas erros óbvios de ortografia e
digitação, acentuação, abreviações comuns em português, pontuação básica e quebra de parágrafos,
sem alterar palavras por sinônimos, suavizar emoções ou mudar números.

- **Campos elegíveis (6 grupos):** observações de **Atividades** e **Ação**; **Situação**,
  **Comportamento**, **Consequência** e **Explicação alternativa** do RPD; **Situação**,
  **Comportamento** e **Consequência** de **Episódios de tensão**; **O que ficou combinado** e
  **Resposta** de **Tarefas**; e respostas de **Meus Planos**. O **Pensamento automático** do RPD
  (frase literal da TCC) e o **"Sobre mim"** ficam explicitamente de fora.
- **Autorização e imutabilidade (regras 1 e 2):** apenas contas com perfil de paciente acessam
  `GET /ai-text-review/csrf` e `POST /ai-text-review/review` (conta só de terapeuta recebe `403`).
  A rota nunca lê nem altera registros no banco; a revisão ocorre sobre o rascunho no formulário e
  o paciente decide se aplica ou descarta antes de salvar.
- **CSRF e consentimento:** exige token CSRF vinculado à sessão (`faisca_text_review_csrf` +
  `X-CSRF-Token`), aceite explícito (`accepted: true`) e versão `ai-own-records-2026-12-04`. O banco
  guarda apenas contagem diária, versão e horário do aceite em `AiTextReviewUsage` (limpeza após
  30 dias e exclusão em cascata com a conta) e contagem mensal global em
  `AiTextReviewMonthlyUsage`, nunca o texto original nem a sugestão.
- **Filtro local de crise e conferência no servidor:** textos com termos de autolesão, suicídio ou
  morte (lista compartilhada com a DEC-152) não são enviados ao provedor e não consomem cota
  (`200 SKIPPED_SENSITIVE`). Toda sugestão do provedor passa por conferência determinística de
  caracteres, termos clínicos novos, preservação exata de números e alinhamento estrito de palavras
  na mesma ordem; se falhar, é descartada (`200 REJECTED`).
- **Cotas e ativação:** começa desligada (`AI_TEXT_REVIEW_ENABLED=false` e
  `AI_TEXT_REVIEW_RETENTION_CONFIRMED=false`), com rate limit de 5 requisições por minuto por conta,
  cota diária configurável (padrão 15, fuso de São Paulo) e teto mensal global (padrão 1000).
  As telas (painel embutido abaixo do campo com destaque das alterações e botão Desfazer) entram no
  PR de frontend (DEC-056).
