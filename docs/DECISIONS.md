# Registro de decisões

Formato: decisão → motivo. Uma decisão só muda com uma nova entrada que substitui a antiga.

## DEC-001 — Hospedagem
- **Decisão:** backend no Railway (plano Hobby); frontend na Vercel.
- **Motivo:** já uso o Railway; o processo fica sempre ligado, o que permite o agendador dentro da API.

## DEC-002 — Instância Postgres própria
- **Decisão:** o Faísca tem uma instância Postgres própria, separada do FinTrack.
- **Motivo:** isolamento físico de dados de saúde (LGPD) e backups independentes.

## DEC-003 — Dois usuários de banco
- **Decisão:**
  - `faisca_migrator` altera a estrutura (DDL) e é usado só no `prisma migrate`.
  - `faisca_app` só lê e grava dados (DML) e é usado pela API em runtime.
- **Motivo:** menor privilégio; mesmo que a API seja comprometida, ela não altera a estrutura do banco. O superusuário da instância nunca é usado pela aplicação.

## DEC-004 — Canais de lembrete
- **Decisão:** Web Push (PWA) e e-mail (Resend); o paciente escolhe o canal por tipo de lembrete.
- **Motivo:** o push é imediato no Android; o e-mail serve de alternativa.

## DEC-005 — Conteúdo neutro nas notificações
- **Decisão:** notificações e e-mails de lembrete nunca contêm nome de atividade, notas ou observações.
- **Motivo:** aparecem na tela de bloqueio e na caixa de entrada.

## DEC-006 — Agendador
- **Decisão:**
  - `node-cron` dentro da API, a cada 5 minutos.
  - Idempotência pela tabela `NotificationLog`, com chave única (usuário, tipo, data).
  - Horários em intervalos de 15 minutos.
- **Motivo:** simples com o processo sempre ligado; restarts não geram envio duplicado.

## DEC-007 — Fuso e datas
- **Decisão:** fuso fixo America/Sao_Paulo; timestamps em UTC; `activityDate` como DATE.
- **Motivo:** o "dia" fica consistente para lembretes, semana e destaque.

## DEC-008 — TypeScript
- **Decisão:** TypeScript no backend e no frontend; Zod para validar a entrada.
- **Motivo:** tipos ajudam a manutenção, dão contexto para agentes de IA e valorizam o portfólio.

## DEC-009 — Repositório único
- **Decisão:** um repositório com `backend/` e `frontend/`, cada um com seu próprio `package.json` (sem workspaces).
- **Motivo:** simplicidade de setup e de deploy separado.

## DEC-010 — Autenticação
- **Decisão:**
  - login com e-mail e senha;
  - JWT em cookie httpOnly + Secure + SameSite (nunca em localStorage);
  - senhas com bcrypt;
  - rate limit nas rotas de autenticação.
- **Motivo:** fluxo conhecido e seguro; o cookie httpOnly reduz o risco de roubo de token por XSS.

## DEC-011 — Autorização por contexto
- **Decisão:**
  - no contexto de terapeuta, só GET e apenas de pacientes com vínculo ativo;
  - no contexto de paciente, só os próprios dados;
  - o resto retorna 403, verificado em middleware no backend.
- **Motivo:** é a regra central de privacidade e o foco dos testes de autorização.

## DEC-012 — Registros finais imutáveis
- **Decisão:** atividades CONCLUIDA e NAO_REALIZADA não podem ser editadas nem excluídas; a tentativa retorna **409** (conflito de estado, diferente de 403, que é falta de permissão).
- **Motivo:** integridade do histórico que a terapeuta analisa.

## DEC-013 — Uma conta, dois perfis
- **Decisão:** a conta pode ter o perfil de paciente, o de terapeuta ou os dois. Eles são escolhidos no cadastro e podem ser ativados depois.
- **Motivo:** psicólogas também fazem terapia; evita duas contas para a mesma pessoa.

## DEC-014 — Cadastro mínimo e aberto
- **Decisão:**
  - cadastro aberto com nome, e-mail e senha, e confirmação de e-mail;
  - nenhum documento pessoal é pedido;
  - a terapeuta pode se cadastrar pela interface.
- **Motivo:** menos atrito e mínimo de dados coletados (LGPD).

## DEC-015 — Vínculo por convite ou por código
- **Decisão:**
  - **Convite por e-mail:** não expira, vale uma vez, token guardado como hash.
  - **Código de 8 caracteres:** vale 24h e uma vez, guardado como hash, com limite de 5 tentativas erradas em 15 minutos.
  - Um paciente tem uma única terapeuta ativa.
- **Motivo:** o convite vai para um destinatário escolhido pelo paciente. O código é curto e pode ser copiado ou adivinhado, por isso expira e tem limite de tentativas. O hash evita que um vazamento do banco exponha convites ou códigos válidos.

## DEC-016 — Sem verificação de CRP (adiado)
- **Decisão:** o perfil de terapeuta não pede CRP.
- **Motivo:**
  - o CRP é público, então digitá-lo não prova identidade;
  - não existe API pública oficial do Cadastro Nacional do CFP;
  - quem protege os dados é o consentimento do paciente (convite ou código), que conhece a terapeuta e vê nome e e-mail de quem se vinculou.
- **Reavaliar se:** o Faísca virar produto para profissionais (cobrança, diretório ou selo de verificado), com um processo real de verificação.

## DEC-017 — Consultas registradas pelo paciente
- **Decisão:** o paciente registra as datas das consultas; elas servem para o filtro "desde a última consulta" e para o destaque dos 7 dias antes da próxima.
- **Motivo:** mantém a terapeuta 100% somente leitura.

## DEC-018 — PWA sem uso offline
- **Decisão:** o app é instalável e guarda a interface em cache, mas gravar exige conexão.
- **Motivo:** sincronização offline é complexa demais para o MVP.

## DEC-019 — Convenções do repositório
- **Decisão:**
  - documentação, commits e comentários em pt-BR;
  - Conventional Commits;
  - uma branch e um PR por etapa;
  - fim de linha LF, garantido por `.gitattributes`.
- **Motivo:** histórico legível e scripts que funcionam no CI e no deploy, que rodam em Linux.

## DEC-020 — Postgres local com Docker Compose
- **Decisão:**
  - em desenvolvimento, Postgres 17 via `docker compose` em `backend/`;
  - o `docker/init-db.sh` cria `faisca_migrator` e `faisca_app`, e o CI usa o mesmo script;
  - no Railway, os usuários são criados à mão, uma vez, com o passo a passo do `backend/README.md`.
- **Motivo:** ambiente igual para todos, sem instalar Postgres na máquina, e os dois usuários
  (DEC-003) já existem desde o primeiro dia, inclusive no CI.

## DEC-021 — Testes do backend com Vitest + Supertest
- **Decisão:** testes de unidade e de integração HTTP do backend com Vitest + Supertest, sobre o
  `createApp()` e sem abrir porta. O Playwright em `tests/` fica para API ponta a ponta e E2E.
- **Motivo:** o Vitest roda TypeScript/ESM sem configuração extra e é rápido. O Supertest testa as
  rotas e os middlewares (incluindo a autorização) dentro do próprio projeto.

## DEC-022 — Logs com pino
- **Decisão:** logs em JSON com pino, com `redact` de campos sensíveis (senha, token, código de
  vínculo, nome, notas, observação, cookie). O ESLint proíbe `console`.
- **Motivo:** o JSON é fácil de filtrar no Railway, e o `redact` é uma rede de segurança para a
  regra de logs sem dados sensíveis. Ele não dispensa o cuidado de não logar esses dados.

## DEC-023 — API no mesmo domínio do front, via proxy
- **Decisão:**
  - o front chama sempre `/api/...` no próprio domínio;
  - em produção, o `vercel.json` repassa `/api/*` para a API no Railway;
  - em dev, o proxy do Vite faz o mesmo para `localhost:3333`;
  - o cookie de sessão será `SameSite=Lax`.
- **Motivo:** Vercel e Railway ficam em sites diferentes, e o cookie da API seria de terceiros,
  bloqueado pelo Safari e restrito no Chrome, o que quebraria o login da DEC-010. Com o proxy o
  cookie é first-party, sem depender do domínio próprio (ainda em aberto).
- **Consequência:** há mais um proxy na frente da API; o `trust proxy` do Express precisa ser
  ajustado na etapa de rate limit para ler o IP real do usuário.

## DEC-024 — Frontend: dados do servidor, testes e fontes
- **Decisão:**
  - TanStack Query para buscar e fazer cache dos dados da API em memória;
  - Vitest + Testing Library + jsdom nos testes, com a API simulada pelo MSW;
  - fontes Nunito e Inter hospedadas no próprio app (Fontsource), sem Google Fonts;
  - service worker próprio (`injectManifest`) com precache só do shell.
- **Motivo:** o Query cuida de carregamento, erro e recarga sem código repetido; os testes seguem
  o mesmo ferramental do backend (DEC-021); sem requisições a terceiros (LGPD) e com as fontes no
  cache do PWA; o service worker próprio deixa explícito que a API nunca entra em cache e já
  recebe o Web Push depois.

## DEC-025 — Sessão, links por e-mail e respostas neutras
- **Decisão:**
  - sessão de **30 dias**, renovada (cookie novo) no máximo uma vez por dia de uso;
  - o JWT leva um `sessionVersion`; redefinir a senha incrementa o valor e derruba todas as
    sessões abertas;
  - links de confirmação de e-mail valem **24 horas**; de redefinição de senha, **1 hora**. Valem
    uma vez, pedir outro invalida o anterior e o banco guarda só o hash (SHA-256);
  - o link abre uma tela do front, que confirma por POST (antivírus de e-mail abrem links sozinhos,
    e um GET consumiria o token). Depois de confirmar, a pessoa vê "e-mail confirmado" e entra
    pelo botão Entrar; o link não cria sessão;
  - cadastro, reenvio de confirmação e "esqueci a senha" respondem igual exista ou não a conta.
    Cadastro com e-mail já confirmado só envia um aviso ao dono do e-mail;
  - login com e-mail inexistente compara a senha com um hash fictício, para levar o mesmo tempo;
  - senha com mínimo de 8 caracteres e máximo de 72 bytes (limite do bcrypt), sem regras de
    composição; bcrypt (`bcryptjs`) com custo 12; JWT com `jose` (HS256);
  - rate limit em memória, com respostas 429: cadastro 5/h por IP; login 10 falhas a cada 15 min por
    IP + e-mail; reenvio e "esqueci a senha" 3/h por e-mail e 10/h por IP. Confirmar e redefinir
    não têm limite: o token tem 256 bits e não há o que adivinhar;
  - `trust proxy` configurável por `TRUST_PROXY_HOPS`, com valor de produção confirmado no deploy.
- **Motivo:** o app é de uso diário no celular, e pedir login toda semana gera atrito; o
  `sessionVersion` compensa a falta de revogação do JWT no caso que mais importa (senha vazada);
  as respostas neutras evitam descobrir quem usa o Faísca, o que já é um dado de saúde.
- **Limitação conhecida:** sair da conta apaga o cookie, mas o JWT copiado antes continua válido
  até expirar ou até a senha ser redefinida. O contador em memória zera a cada deploy e não serve
  para mais de uma instância.

## DEC-026 — Testes com banco e pasta `tests/`
- **Decisão:**
  - o Vitest do backend roda contra um Postgres de verdade, no banco `faisca_test`, criado e
    migrado sozinho antes dos testes. Os arquivos rodam em sequência e os dados são apagados
    antes de cada teste;
  - os e-mails passam por uma interface `Mailer`; nos testes, um mailer em memória guarda as
    mensagens para os testes lerem os links;
  - `tests/` (Playwright, `package.json` próprio) sobe a API em uma porta própria (3334), pelo
    `backend/scripts/e2e-server.ts`: banco `faisca_test` recriado, usuários fictícios já
    confirmados e uma caixa de entrada de teste (`/__test__/emails/latest`) que só existe nesse
    servidor. Dois projetos: `api` (só HTTP) e `e2e` (Chromium), que também sobe o front na
    porta 5174 com o `/api` repassado para a API de testes;
  - o CI tem um workflow próprio para `tests/`.
- **Motivo:** as regras de autorização e de estado dependem do banco (vínculo ativo, unicidade,
  transações), e simular o Prisma esconderia justamente esses erros. O servidor de testes fica
  fora de `src/`, então nada dele entra no build de produção.

## DEC-027 — Telas de conta no front
- **Decisão:**
  - a sessão vem de `GET /auth/me` (TanStack Query, chave `session`); 401 vira "sem sessão", não
    erro. Guardas de rota: `RequireAuth` (manda para `/entrar?next=...`) e `GuestOnly`;
  - o `?next=` só aceita caminhos internos (começando com `/`, sem `//`);
  - as telas abertas por link de e-mail leem o `?token=` e em seguida o tiram da barra de
    endereço; a confirmação de e-mail é enviada sozinha ao abrir a tela, uma única vez;
  - depois do cadastro, o e-mail vai para a tela seguinte no state da navegação, não na URL;
  - no cadastro, nenhum perfil vem marcado: a pessoa escolhe (SPEC, "Contas e perfis");
  - sair e redefinir a senha limpam os dados em memória do TanStack Query.
- **Motivo:** o token e o e-mail na URL ficariam no histórico e em capturas de tela; o `next`
  sem validação deixaria usar o link do Faísca para mandar a pessoa a outro site. Os guardas
  só evitam telas vazias: quem protege os dados é o backend.

## DEC-028 — API de atividades
- **Decisão:**
  - rotas do contexto de paciente em `/activities`, sempre com o id da sessão. Cada transição da
    SPEC tem uma rota própria (`/start`, `/complete`, `/not-done`), com schema próprio, em vez de
    um `PATCH` que aceite `status`. O `PATCH` edita só nome, data e, na PENDENTE, a vontade;
  - schemas Zod estritos: campo que não pertence ao estado (ex.: prazer numa PLANEJADA) dá 400;
  - respostas: 401 sem sessão; 403 para conta sem perfil de paciente ou atividade de outra
    pessoa; 404 para id inexistente; 409 `ACTIVITY_FINALIZED` em registro final (DEC-012),
    `INVALID_TRANSITION` em transição fora da SPEC e `DATE_IN_FUTURE` ao concluir ou marcar
    "não aconteceu" um dia que ainda não chegou (400 com o mesmo código ao criar já concluída);
  - imutabilidade à prova de corrida: update e delete condicionais (`updateMany`/`deleteMany`
    com o status e a data lidos). Se outra requisição mudou o registro no meio, nada é gravado
    e a resposta é 409;
  - CHECKs no banco como segunda linha de defesa: notas inteiras de 0 a 10, campos exigidos
    por estado, observação só nos estados finais, nome de 1 a 100 e observação até 1000
    caracteres;
  - sem trigger no banco para a imutabilidade: ele também bloquearia a exclusão da conta em
    cascata (LGPD);
  - a lista pede `from` e `to` (`AAAA-MM-DD`), com até 42 dias, e ordena por dia e depois por
    `createdAt`;
  - vontade, prazer e realização entram no `redact` do logger (DEC-022).
- **Motivo:** uma rota por transição torna impossível pular um estado mandando o campo errado,
  e os testes seguem a tabela da SPEC um para um. O update condicional fecha a janela entre ler
  e gravar, que uma checagem só no código deixaria aberta. Os 42 dias cobrem a semana e um mês
  com as semanas das pontas, sem permitir baixar o histórico inteiro de uma vez.

## DEC-029 — Telas de atividades
- **Decisão:**
  - "Meus registros" fica em `/registros`, com a semana na URL (`?semana=AAAA-MM-DD`, qualquer dia
    abre a semana dele). `/` leva a `/registros` para quem é paciente e a `/pacientes` para quem é
    só terapeuta; cada tela exige o seu perfil, e só quem tem os dois vê a alternância;
  - formulários em `<dialog>` nativo, aberto como modal: o navegador cuida do foco, do Esc e de
    deixar o resto da página inerte, sem biblioteca nova;
  - notas em slider grande de 0 a 10, com legendas nos extremos. O slider começa **sem valor
    escolhido** ("—") e o formulário só envia depois que a pessoa mexe nele;
  - "Conta como foi?" numa PLANEJADA pede também a vontade e faz duas chamadas (`start` e
    `complete`); "Não aconteceu" ao criar faz `POST` como PLANEJADA e `not-done`. O backend
    continua seguindo a SPEC. Se só a primeira chamada gravar, o formulário fecha e a tela avisa
    o que ficou salvo, para não reenviar e duplicar;
  - os botões seguem o estado: registro final não tem ações, e "Conta como foi?" e "Não
    aconteceu" só aparecem a partir do dia da atividade;
  - gráfico de barras agrupadas por atividade feita (vontade, prazer, realização), em três
    intensidades da escala de notas, com o valor escrito em cada barra e uma tabela para leitor
    de tela; a partir de 8 atividades, rolagem lateral; sem animação com `prefers-reduced-motion`;
  - datas com `Intl` no fuso de São Paulo, sem biblioteca de datas;
  - pensado primeiro para o celular: topo só com a marca e "Sair" (o tema fica no rodapé),
    "Nova atividade" flutuando no canto de baixo, formulários como painel que sobe de baixo
    com Cancelar/Salvar sempre visíveis, botões do card em grade de duas colunas e slider com
    polegar de 28px. A partir de 640px (`sm`), o layout de desktop.
- **Motivo:** a semana na URL sobrevive a recarregar e ao botão voltar. O slider sem valor inicial
  evita que um 5 "sugerido" vire resposta sem a pessoa pensar nele, o que distorceria o registro.
  Os passos duplos resolvem o caso comum (planejou, fez e só depois abriu o app) sem afrouxar a
  máquina de estados da DEC-028. O uso principal é no celular, com uma mão: as ações ficam ao
  alcance do polegar e nada importante some atrás da rolagem.

## DEC-030 — Consultas
- **Decisão:**
  - model `Appointment` só com o dia (`appointmentDate`, DATE), sem horário, e **uma consulta
    por dia** por paciente, garantida por índice único no banco (a segunda dá 409
    `APPOINTMENT_EXISTS`);
  - rotas do contexto de paciente em `/appointments` (listar, criar, mudar a data, excluir),
    com as mesmas respostas das atividades (401, 403, 404). `GET /appointments` devolve a lista,
    da mais recente para a mais antiga, e já calcula `last` e `next` no fuso de São Paulo;
  - telas: card "Consultas" no topo de `/registros` (próxima e última, com a distância em dias),
    página `/consultas` com "Próximas" e "Anteriores" e um selo "consulta" no dia da semana;
  - `DialogForm` e `DialogActions` passam para `components/ui/dialog.tsx`, usados por
    atividades e consultas.
- **Motivo:** a SPEC fala em datas, e o dia basta para "última", "próxima", o filtro e o destaque
  da terapeuta; o horário pode entrar depois, se os lembretes precisarem. Duas sessões no mesmo
  dia são raras, e a unicidade evita cadastrar a mesma consulta duas vezes. Calcular última e
  próxima na API deixa o "hoje" num lugar só, e a visão da terapeuta vai reaproveitar o cálculo.

## DEC-031 — Vínculo paciente ↔ terapeuta
- **Decisão:**
  - quatro tabelas: `TherapistLink` (o vínculo, com `method`, `revokedAt` e `seenByPatientAt`),
    `LinkInvite`, `LinkCode` e `LinkCodeAttempt`. No banco, índice único parcial para **um vínculo
    ativo por paciente** e **um convite pendente por paciente**, e CHECK para ninguém se vincular
    a si mesmo;
  - a regra "terapeuta só GET" vale para os **dados de paciente**. Os dois POSTs que criam o
    vínculo (`/links/redeem-code` e `/links/accept-invite`) são permitidos: não leem nem alteram
    registros, e o consentimento veio do paciente (código ou convite). Os dados continuarão em
    `/therapist/patients/:patientId/...`, só GET e só com vínculo ativo (etapa 4b);
  - rotas do paciente em `/link` (situação, convite, cancelar convite, código, revogar, marcar o
    aviso como visto), sempre com o id da sessão; da terapeuta em `/links` (resgatar código,
    aceitar convite, listar pacientes). `POST /auth/profiles` ativa o perfil que faltava;
  - código de 8 caracteres do alfabeto `23456789ABCDEFGHJKMNPQRSTVWXYZ` (sem 0/O, 1/I/L, U/V),
    mostrado como `K7M4-P9QX`, gerado com `crypto.randomInt`. Guardado como **HMAC-SHA-256** com
    a chave `LINK_CODE_SECRET`, fora do banco. A terapeuta pode digitar em minúsculas, com ou sem
    traço; formato impossível dá 400 e não conta como tentativa;
  - tentativas erradas ficam no banco (`LinkCodeAttempt`, só terapeuta e horário): 5 em 15 minutos
    dão 429 até com o código certo. A contagem trava a linha da terapeuta (`SELECT ... FOR UPDATE`),
    então tentativas simultâneas não passam do limite;
  - gerar código, convidar e aceitar o convite apagam os códigos não usados do paciente: um
    caminho aberto por vez;
  - o convite pode ser aceito por uma conta com **outro e-mail** que não o convidado; o aceite
    ativa o perfil de terapeuta se faltar. Quem se cadastra pelo link manda o `inviteToken` no
    cadastro e o vínculo nasce quando confirmar o e-mail; se o convite deixou de valer, a conta
    segue normal. Convidar o próprio e-mail, digitar o próprio código ou abrir o próprio convite
    dá 400 `SELF_LINK` e não gasta o código nem o convite;
  - o paciente é avisado **no app** (`seenByPatientAt`) **e por e-mail**, com nome e e-mail de quem
    se vinculou. Os e-mails de vínculo nunca citam atividade, nota ou observação;
  - convites limitados a 5 por hora por paciente (em memória), porque cada um manda e-mail para
    um endereço escolhido.
- **Motivo:** o índice parcial garante as regras da SPEC mesmo com duas requisições ao mesmo
  tempo. O código tem só ~39 bits: um SHA-256 puro seria quebrado por força bruta por quem
  tivesse uma cópia do banco, e o HMAC exige também a chave. O limite no banco sobrevive a
  deploys, o que o contador em memória da DEC-025 não faz. Exigir o mesmo e-mail travaria a
  terapeuta que usa outro endereço, e quem recebeu o link já é quem o paciente escolheu. O aviso
  por e-mail cobre o caso de alguém se vincular sem o paciente perceber no app.
- **Limitação conhecida:** sem domínio próprio, o e-mail de convite não chega a terceiros em dev
  (veja "Em aberto"); o fluxo por código funciona inteiro.

## DEC-032 — Telas do vínculo
- **Decisão:**
  - link **Conta** no topo, ao lado de Sair. A tela `/conta` tem "Minha terapeuta" (só para quem
    é paciente) e "Perfis" (ativa o perfil que falta, via `POST /auth/profiles`);
  - "Minha terapeuta" segue a situação da API: sem vínculo, **Gerar código** e **Convidar por
    e-mail** (painel com o e-mail); convite pendente, o e-mail e **Cancelar convite**; vínculo
    ativo, nome, e-mail, "desde" e **Desfazer vínculo**, com confirmação;
  - o código aparece **uma vez só**, na resposta de quando é gerado, com **Copiar** e, quando o
    navegador oferece, **Compartilhar** (Web Share). Se a pessoa sair da tela, a API diz que há um
    código válido e a tela oferece gerar outro, que invalida o anterior;
  - aviso de novo vínculo no topo de `/registros`, com nome e e-mail, até tocar em **Entendi**
    (`POST /link/seen`);
  - `/pacientes`: campo de código (aceita minúsculas e com ou sem traço, confere o formato antes
    de enviar) e a lista de vinculados. Abrir os registros fica para a 4b;
  - `/convite` funciona com ou sem sessão. Sem sessão, **Entrar** ou **Criar conta** levam o token
    no state da navegação e voltam para `/convite`; o cadastro já vem com "Acompanhar pacientes"
    marcado e envia o `inviteToken`. O guarda `GuestOnly` repassa esse state quando redireciona
    logo depois do login;
  - textos sem presumir o gênero de quem atende ("quem acompanha sua terapia");
  - `npm run db:seed-dev` (backend) cria ou restaura `terapeuta.dev@faisca.test`, já confirmada,
    com senha fictícia documentada no README do backend. Só roda com `NODE_ENV=development` e
    não loga e-mail nem senha.
- **Motivo:** o código só existe em texto na hora em que nasce, porque o banco guarda o HMAC
  (DEC-031); mostrar de novo exigiria guardá-lo. O state da navegação sobrevive a recarregar a
  página e não vai para histórico, favoritos nem capturas de tela, como já fazemos com o token
  dos e-mails (DEC-027). Sem domínio próprio, o convite não chega a uma segunda pessoa em dev, e
  a terapeuta fictícia permite testar os dois lados no navegador.

## DEC-033 — API da visão da terapeuta
- **Decisão:**
  - rotas só de leitura sob `/therapist/patients/:patientId`: o resumo (nome, e-mail, desde quando,
    última e próxima consulta, o "hoje" e o período de destaque), `/activities?from&to` e
    `/appointments`. As respostas têm o mesmo formato das rotas do paciente, com notas,
    observações, `activityDate` e `createdAt`, e sem o `userId`;
  - uma cadeia única no prefixo: `onlyReads` (método que não seja GET/HEAD é **403 antes de tudo**,
    até do login e em caminhos que não existem) → sessão → perfil de terapeuta → **vínculo
    ativo**, conferido a cada requisição. Sem vínculo, vínculo revogado, paciente de outra
    terapeuta, id inexistente ou inválido: o mesmo 403 `FORBIDDEN`;
  - os services de atividades e consultas do paciente são reaproveitados, com o id do paciente
    vindo da URL só depois do vínculo conferido;
  - destaque calculado na API: da próxima consulta −7 até a véspera (sem o dia da consulta); sem
    próxima consulta, de hoje −6 até hoje;
  - a terapeuta pede até **92 dias** de atividades por vez (o paciente segue com 42). O filtro
    "desde a última consulta" vai do dia da última consulta até hoje; se passar de 92 dias, a
    tela mostra os 92 mais recentes e avisa. Sem consulta passada, o filtro fica desabilitado;
  - `db:seed-dev` ganha a `paciente.dev@faisca.test`, vinculada à terapeuta dev, com atividades e
    consultas fictícias em volta de hoje.
- **Motivo:** o 403 antes do login deixa impossível qualquer escrita pela porta da terapeuta, sem
  depender de cada rota lembrar da regra. A resposta igual para todos os casos negados não revela
  se alguém usa o Faísca. Calcular o destaque na API mantém o "hoje" num lugar só (como na
  DEC-030). Os 92 dias cobrem o intervalo comum entre consultas sem baixar o histórico inteiro.

## DEC-034 — Telas da visão da terapeuta
- **Decisão:**
  - cada item de `/pacientes` leva a `/pacientes/:id`: nome, e-mail, "vinculado desde", as
    consultas (próxima e última) e uma faixa que diz qual período está **em destaque** e por quê;
  - o período fica na URL, como em `/registros` (DEC-029): `?semana=AAAA-MM-DD` ou
    `?periodo=desde-a-ultima-consulta`. Na semana aparecem os 7 dias; no filtro "desde a última
    consulta" aparecem **só os dias com registro**. Sem consulta passada, o filtro fica
    desabilitado, com a explicação;
  - dias do destaque com borda e selo âmbar (destaque pontual, frontend/CLAUDE.md), além dos selos
    "hoje" e "consulta";
  - o `ActivityCard` ganha o modo `readOnly`: sem botões e com "Registrado em" (`createdAt`), já
    que a SPEC mostra as duas datas. O gráfico da semana é o mesmo;
  - 403 em qualquer chamada (vínculo desfeito, inclusive com a tela aberta): "Registros
    indisponíveis", com texto acolhedor e volta para a lista, que é recarregada. Não tenta de novo
    em 403.
- **Motivo:** com até 92 dias, listar todos os dias encheria a tela de dias vazios; na semana, os
  dias vazios mostram o ritmo. A URL guarda o período ao recarregar e voltar. Esconder os botões é
  só conforto: quem barra a escrita é o 403 da API (DEC-033).

## DEC-035 — Excluir a própria conta
- **Decisão:**
  - `POST /auth/delete-account` com `{ password }`, atrás do `requireAuth` e com limite de 10
    senhas erradas em 15 minutos por conta. A conta apagada é sempre a da sessão. Com a senha
    errada, a resposta é 400 `INVALID_PASSWORD` e nada é apagado;
  - exclusão definitiva (hard delete) do usuário. Atividades, consultas, vínculos (inclusive os
    revogados), convites, códigos e tokens saem em cascata no banco; só o `signupUser` de um
    convite de outra pessoa vira `null`. Não há migration nova;
  - as sessões abertas caem na hora, porque o `requireAuth` busca o usuário a cada requisição. O
    cookie da sessão atual é limpo na resposta;
  - depois de apagar, um e-mail neutro avisa que a conta foi excluída, sem link. Se o envio falhar,
    nada é desfeito. O log leva só o id;
  - o outro lado do vínculo não é avisado: a terapeuta deixa de ver a pessoa na lista, e a
    paciente fica sem vínculo em **Conta**;
  - no front, a seção **Excluir conta** fica no fim de `/conta`. O dialog diz o que some e pede a
    senha, e depois a pessoa vai para `/entrar` com o aviso de conta excluída;
  - excluir só um dos perfis fica fora do escopo por ora.
- **Motivo:** a SPEC pede que a exclusão apague todos os dados e vínculos (LGPD). A senha protege
  contra quem pega o celular desbloqueado, e o limite impede testar senhas por essa rota. O
  e-mail avisa a dona da conta se não foi ela quem excluiu.

## DEC-036 — Aviso de privacidade, consentimento e domínio
- **Decisão:**
  - o app passa a ter uso real (o autor e a psicóloga dele), com dados de saúde reais. Antes disso,
    entra um aviso de privacidade público em `/privacidade`, com o responsável (Lucas Pereira de
    Lima), o contato, o que é guardado (inclusive o IP só em memória, no rate limit), a finalidade,
    quem vê, os serviços e o país (Railway, Vercel e Resend, nos EUA), a proteção, a retenção, os
    direitos na LGPD, o aviso de que não é prontuário e o CVV (188);
  - no cadastro, uma caixa de marcar **obrigatória e desmarcada**. A API recusa `acceptPrivacy`
    diferente de `true` (400) e grava `privacyAcceptedAt` e `privacyVersion` no usuário (migration
    `privacy_consent`). Refazer o cadastro de uma conta ainda não confirmada atualiza o aceite;
  - a versão é `2026-10`, em `PRIVACY_VERSION` (backend) e no texto da página (front). Mudar o
    texto exige mudar as duas e avisar no app;
  - o link do aviso no cadastro abre em outra aba, para não perder o formulário;
  - domínio comprado: **`minhafaisca.com.br`** (Registro.br). É configurado no deploy, tanto para o
    app quanto para o remetente do Resend.
- **Motivo:** dado de saúde é sensível na LGPD e pede consentimento específico e destacado (art. 11,
  I), e cabe ao responsável provar o consentimento (art. 8º, § 2º), por isso a data e a versão.
  Sem domínio próprio, o Resend não entrega e-mail para uma segunda pessoa (a psicóloga).
- **Pendente no deploy:** confirmar o prazo das cópias de segurança do Railway e, se for o caso,
  deixar o texto de retenção mais preciso.

## DEC-037 — Deploy: Railway, Vercel e o domínio
- **Decisão:**
  - o app fica em `minhafaisca.com.br` (Vercel), e a API em **`api.minhafaisca.com.br`** (domínio
    próprio apontado para o Railway). O `vercel.json` já nasce com o destino certo e não depende da
    URL gerada pelo Railway, e trocar de hospedagem não mexe no front. O cookie continua first-party
    pelo proxy `/api` (DEC-023);
  - Railway e Resend na região **US East**, a mais próxima do Brasil entre as do Railway e a mesma
    que o aviso de privacidade cita;
  - `backend/railway.json` versionado: build, start, **pre-deploy com `npm run db:deploy`** (as
    migrations rodam antes de a versão entrar; se falharem, a anterior continua), healthcheck em
    `/health` e deploy só quando algo muda em `backend/`. O `prisma` foi para `dependencies`, porque
    a CLI roda em produção;
  - deploy automático da `main`, com **Wait for CI** no Railway. Na Vercel, o `ignoreCommand` só
    deixa a `main` gerar build: um preview de PR usaria a API e o banco de produção;
  - cabeçalhos de segurança no front (`HSTS`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`
    e `Permissions-Policy`). A **CSP fica para depois**, porque precisa ser testada com o service
    worker e as fontes;
  - `TRUST_PROXY_HOPS` confirmado no deploy com um log de nível `debug` que conta as entradas do
    `X-Forwarded-For`, sem registrar os IPs (regra 7);
  - backups automáticos do Postgres ligados no Railway, com a retenção informada no aviso de
    privacidade;
  - o passo a passo dos painéis fica em `docs/DEPLOY.md`, e os READMEs apontam para ele.
- **Motivo:** o uso real (o autor e a psicóloga dele) pede e-mail entregue a terceiros, HTTPS e
  PWA instalável no celular. Versionar a configuração evita depender de cliques nos painéis. O
  pre-deploy e o Wait for CI evitam subir uma versão quebrada ou com migration pela metade.

## DEC-038 — Ajustes depois do primeiro deploy
O Faísca entrou no ar em `minhafaisca.com.br` em 30/09/2026. O que o deploy real mostrou:
- **Decisão:**
  - **sem backup do banco:** o plano Hobby do Railway não tem backups (só o Pro, cerca de US$ 20
    por mês). Com dois usuários, o custo não se justifica. O volume do Postgres persiste
    normalmente; o que falta é uma cópia para um acidente raro. Um backup manual no computador do
    autor criaria uma cópia de dados de saúde fora do controle do app. O aviso de privacidade diz
    "Não guardamos cópias de segurança", e a exclusão de conta não deixa rastro. Revisar se o uso
    crescer. Substitui o item de backups da DEC-037;
  - **Resend em São Paulo:** o Resend escolheu a região sozinho (`sa-east-1`). O aviso diz que os
    e-mails saem de servidores em São Paulo; o Railway e a Vercel seguem nos EUA. A versão do aviso
    continua `2026-10`, porque ninguém tinha se cadastrado em produção antes da correção;
  - **`PORT=3333` obrigatória** no Railway, igual à porta do domínio `api.`. Sem ela, a API sobe na
    8080, o healthcheck passa e o domínio responde 502;
  - **`TRUST_PROXY_HOPS=2`**, confirmado pelo log de debug: pela Vercel chegam 2 entradas no
    `X-Forwarded-For`;
  - **limite de login por e-mail**, além do de IP + e-mail (DEC-025): 20 senhas erradas em 15
    minutos no mesmo e-mail bloqueiam, venham de qualquer IP. Quem chama `api.minhafaisca.com.br`
    direto, sem a Vercel, pode forjar o `X-Forwarded-For` e trocar de "IP" a cada tentativa. Os
    outros limites já não dependem só do IP: a exclusão de conta conta por usuário, o código de
    vínculo por terapeuta, no banco, e a recuperação de senha por e-mail;
  - start em produção com `node dist/server.js` (no `railway.json`). O `npm start` fica para uso
    local, com o `.env`, e o log de produção deixa de mostrar ".env not found";
  - `overrides` no `backend/package.json` para `deepmerge-ts` (^8.0.2) e `mysql2` (^3.24.5). As 4
    vulnerabilidades altas vinham de versões fixadas pela CLI do Prisma 7.10, e o conserto sugerido
    pelo npm era voltar para o Prisma 6. Nenhuma era alcançável pelo app (o `mysql2` só serve para
    MySQL, e o `deepmerge-ts` só lê o `prisma.config.ts`). Validar, gerar o client e aplicar as
    migrations continuam funcionando. Remover os `overrides` quando o Prisma atualizar as duas;
  - o `docs/DEPLOY.md` registra os tropeços do primeiro deploy: o TCP Proxy para o `psql` (e
    removê-lo depois), as referências `${{...}}` do Railway, a espera de ~2 h do DNS no Registro.br,
    o sentido do redirecionamento do `www` na Vercel e a espera do certificado.
- **Motivo:** deixar o aviso de privacidade fiel ao que acontece de fato antes do primeiro cadastro
  real, fechar o drible do rate limit e fazer o próximo deploy não tropeçar nos mesmos pontos.

## DEC-039 — API do Registro de Pensamentos (RPD) e novo aceite do aviso
- **Decisão:**
  - o Registro de Pensamentos da TCC entra como registro **independente** das atividades (issue
    #48): dia da situação, situação, pensamento automático, o quanto acredita nele (0–10), uma ou
    mais emoções com intensidade (0–10), comportamento e consequência. **Todos obrigatórios**;
    textos de 1 a 1000 caracteres;
  - emoções de uma **lista fechada** (enum `Emotion`): tristeza, ansiedade, medo, raiva, culpa,
    vergonha, frustração, solidão, alegria, alívio e **outra**, que leva um nome livre de 1 a 50
    caracteres. Cada emoção aparece uma vez por registro. Ficam em `ThoughtRecordEmotion`, uma linha
    por emoção, e saem na ordem da lista;
  - termos clínicos suaves na interface: "Registro de Pensamentos (RPD)" e "pensamento automático",
    e não "pensamentos disfuncionais". É vocabulário técnico correto e não julga o que a pessoa
    escreveu. É a exceção ao "sem aparência clínica" da SPEC;
  - o dia da situação é DATE, **só até hoje** (400 `DATE_IN_FUTURE`), separado do `createdAt`;
  - **editar e excluir só no dia em que o registro foi feito** (São Paulo, pelo `createdAt`).
    Depois, 409 `THOUGHT_RECORD_LOCKED`, como a atividade finalizada (DEC-012). A escrita é
    condicional (`createdAt` ≥ início de hoje, como na DEC-028), e a resposta traz `editable`, para
    o "hoje" ficar só na API. Na edição, a lista de emoções que vier substitui a anterior inteira;
  - rotas do paciente em `/thought-records` (`GET ?from&to` com até 42 dias, `POST`, `PATCH /:id`,
    `DELETE /:id`), ordenadas por dia da situação e depois por `createdAt`. A terapeuta lê em
    `GET /therapist/patients/:patientId/thought-records`, com até 92 dias, atrás da mesma cadeia da
    DEC-033. Tudo sai em cascata ao excluir a conta;
  - **nova versão do aviso de privacidade, `2026-10.2`**, que cita o RPD. Quem aceitou a versão
    anterior aceita de novo por `POST /auth/accept-privacy` (`{ acceptPrivacy: true }`, com data e
    versão gravadas, como no cadastro). O `/auth/me` devolve `privacyUpToDate`. Sem o aceite, só a
    área de RPD responde 403 `PRIVACY_CONSENT_REQUIRED`, **para paciente e para terapeuta**; o resto
    do app segue igual;
  - os textos, a crença, as emoções e as intensidades entram no `redact` do logger (regra 7). Os
    lembretes não mudam (regra 3);
  - fora do escopo por ora: as colunas de reestruturação ("pensamento alternativo" e "como me sinto
    agora").
- **Motivo:** pensamentos e emoções são dados de saúde ainda mais sensíveis que as notas, e o
  consentimento na LGPD é para finalidades determinadas (art. 8º, § 4º, e art. 11, I). Por isso o
  aceite é renovado antes do uso, sem tirar o acesso ao que a pessoa já usava. Exigir todos os
  campos mantém o registro completo para a sessão, e o prazo de um dia deixa corrigir um erro de
  digitação sem reescrever o que a terapeuta já pode ter lido.

## DEC-040 — Telas do Registro de Pensamentos
- **Decisão:**
  - as telas principais do paciente ganham **abas**: **Atividades** (`/registros`) e **Pensamentos**
    (`/pensamentos`). Quem tem os dois perfis continua com "Meus registros / Meus pacientes" acima,
    e "Meus registros" fica marcado também em Pensamentos e Consultas;
  - `/pensamentos` navega por semana, como `/registros` (`?semana=AAAA-MM-DD`), mas mostra **só os
    dias com registro**, porque o RPD não é diário. O cartão mostra todos os campos, a crença e as
    emoções com a intensidade numa cor só, que varia o preenchimento (sem vermelho/verde);
  - o formulário fica em **página própria** (`/pensamentos/novo?dia=AAAA-MM-DD` e
    `/pensamentos/:id/editar`), e não num dialog: são sete campos, e as emoções abrem um slider
    cada. Para editar, a API ganha `GET /thought-records/:id` (mesma cadeia e mesma conferência de
    dono das outras rotas do paciente). Ao salvar, a pessoa volta para a semana do dia da situação
    com o aviso "Registro salvo.";
  - editar e excluir aparecem só com `editable`. Fora do prazo, o cartão mostra "Registrado em", e a
    página de edição explica que o registro ficou como está. O 409 da API leva à mesma mensagem;
  - visão da terapeuta: os botões **Atividades | Registro de Pensamentos** em `/pacientes/:id`, com a
    aba na URL (`?aba=pensamentos`) junto do período. O seletor de período e o destaque valem para as
    duas abas, e cada aba só pergunta à API quando está aberta. Os cartões são os mesmos, só leitura;
  - novo aceite do aviso (DEC-039): sem ele, `/pensamentos`, as páginas do formulário e a aba da
    terapeuta mostram o pedido de aceite no lugar do conteúdo (caixa desmarcada e link para
    `/privacidade` em outra aba) e nem chamam a API. O mesmo pedido aparece se a API responder 403
    `PRIVACY_CONSENT_REQUIRED`. Depois do aceite, a sessão é atualizada e as telas recarregam;
  - uma **faixa discreta** em Atividades e em Meus pacientes avisa que o aviso mudou, com "Ver o que
    mudou", enquanto o aceite não for feito. Não bloqueia nada;
  - textos: a exclusão de conta lista o Registro de Pensamentos, e o vínculo em Conta diz que a
    terapeuta lê "atividades, Registro de Pensamentos e consultas";
  - `db:seed-dev` grava a versão atual do aviso nas contas dev, cria 5 RPDs fictícios para a
    `paciente.dev` e a conta `aviso-antigo.dev@faisca.test`, com a versão anterior.
- **Motivo:** abas deixam o RPD a um toque, sem esconder as atividades. Uma página própria aguenta
  um formulário longo no celular melhor que um dialog, e guarda o lugar ao recarregar. A faixa
  cumpre o "avisamos no app antes" do aviso de privacidade sem obrigar ninguém a aceitar para
  continuar usando o resto.

## DEC-041 — Versão nova do app com "Atualizar" e aceite do aviso com o texto da terapeuta
- **Decisão:**
  - o service worker passa de `autoUpdate` para **`prompt`**. A versão nova é baixada e fica
    esperando. No topo de qualquer tela, uma faixa avisa "Tem uma versão nova do Faísca" com
    **Atualizar** (a versão nova assume e a página recarrega) e **Agora não** (ela assume sozinha
    quando todas as abas do app forem fechadas). O app aberto procura versão nova **de hora em
    hora** e **sempre que volta para a frente** (`visibilitychange`). O registro sai do
    `registerSW.js` injetado e vai para o `src/app/update-prompt.tsx` (`virtual:pwa-register/react`);
  - a faixa não recarrega sozinha: atualizar no meio de um formulário apagaria o que a pessoa
    estava escrevendo;
  - transição: as telas abertas na versão antiga não têm a faixa. A primeira versão com ela só
    assume depois que o app for fechado de vez uma vez; dali em diante, a faixa aparece;
  - o pedido de aceite do aviso (DEC-039 e DEC-040) ganha o **texto de quem aceita**. Na aba da
    terapeuta: "Para ver o Registro de Pensamentos dos seus pacientes…" e "inclusive com o acesso
    aos pensamentos e emoções dos meus pacientes como dados de saúde". O paciente segue com "o uso
    dos meus pensamentos e emoções". A API e o aceite gravado não mudam.
- **Motivo:** com `skipWaiting` imediato, a versão nova assumia em segundo plano, mas a tela aberta
  continuava com o código antigo até recarregar. O PWA instalado fica dias assim, e a psicóloga não
  via a aba de Pensamentos depois do deploy. O texto do paciente ("meus pensamentos") dava a
  entender à terapeuta que o aceite não era com ela.

## DEC-042 — API dos Episódios de tensão e aceite do aviso por área
- **Decisão:**
  - os **Episódios de tensão** entram como registro independente das atividades e do RPD (issue
    #52): dia, hora opcional, situação, tensão (0–10), vontade de vocalizar (0–10), o que fez e o que
    aconteceu depois. Tudo obrigatório, **menos a hora**; textos de 1 a 1000 caracteres. Na tela, as
    duas notas vão de "nenhuma" a "muito forte", e a vontade de vocalizar leva a dica "falar, gritar,
    se movimentar…", porque cobre o tique vocal ou de ansiedade, e não só a voz;
  - tabela `TensionEpisode`: `episodeDate` (DATE, **só até hoje**, 400 `DATE_IN_FUTURE`) e
    `episodeTime` (TIME sem segundos, **opcional**, no relógio de São Paulo, como `'HH:MM'` na API).
    Se o dia for hoje, a hora não pode ser depois de agora (400 `TIME_IN_FUTURE`); a edição confere
    o dia e a hora juntos, com o que já estava gravado. Notas e tamanhos também têm CHECK no banco;
  - **editar e excluir só no dia em que o registro foi feito**, como o RPD: depois, 409
    `TENSION_EPISODE_LOCKED`, com escrita condicional e `editable` na resposta. `episodeTime: null`
    apaga a hora;
  - ordem: dia, depois hora, com os **sem hora no fim** do dia, na ordem em que foram registrados;
  - rotas do paciente em `/tension-episodes` (`GET ?from&to` com até 42 dias, `GET /:id`, `POST`,
    `PATCH /:id`, `DELETE /:id`). A terapeuta lê em `GET /therapist/patients/:patientId/tension-episodes`,
    com até 92 dias, atrás da mesma cadeia da DEC-033. Tudo sai em cascata ao excluir a conta;
  - nova versão do aviso de privacidade, **`2026-10.3`**, que cita os episódios. O aceite passa a ser
    **por área**: cada área exige a versão que passou a citá-la (RPD a partir da `2026-10.2`,
    episódios a partir da `2026-10.3`), comparando pela posição numa lista ordenada de versões
    (`PRIVACY_VERSIONS`), e não como texto. O middleware vira `requirePrivacy(area)`. O `/auth/me`
    mantém `privacyUpToDate` (para a faixa "o aviso mudou") e ganha `privacyAreas`; os bloqueios do
    RPD no front passam a usar `privacyAreas.thoughtRecords`;
  - as duas notas entram no `redact` do logger (regra 7); os textos já estavam. Os lembretes não
    mudam (regra 3);
  - deploy: esta etapa vai para produção junto com a das telas, porque a faixa e o pedido de aceite
    do app ainda falam só do RPD.
- **Motivo:** o tique e a tensão são dados de saúde novos, e o consentimento na LGPD é para
  finalidades determinadas: por isso um novo aceite antes do uso. Exigir só "a versão atual" faria
  cada versão nova bloquear de novo o RPD de quem acabou de aceitá-lo; com a versão mínima por área,
  o novo aceite só é pedido para o que é novo. A hora ajuda a ver padrões, mas é o campo mais fácil
  de esquecer: obrigá-la levaria a horários inventados.

## DEC-043 — Telas dos Episódios de tensão
- **Decisão:**
  - as telas do paciente ganham a terceira aba: **Atividades | Pensamentos | Tensão** (`/tensao`).
    Num celular de 360px, as três abas usam texto menor e menos espaço interno; no computador, nada
    muda. "Meus registros" fica marcado também em `/tensao`;
  - `/tensao` navega por semana (`?semana=AAAA-MM-DD`) e mostra **só os dias com episódio**, como
    `/pensamentos`. O cartão mostra a hora ("às 14:30" ou **"sem horário"**), as duas notas em barras
    numa cor só e os três textos. Editar e excluir só com `editable`; depois, "Registrado em";
  - formulário em **página própria** (`/tensao/novo?dia=AAAA-MM-DD` e `/tensao/:id/editar`): dia,
    hora (opcional, "Pode deixar em branco se não lembrar"), o que estava acontecendo, tensão e
    vontade de vocalizar ("nenhuma" a "muito forte", com a dica "Falar, gritar, se movimentar…"), o
    que fez e o que aconteceu depois. A tela avisa antes de enviar uma hora de hoje que ainda não
    chegou. Ao salvar, volta para a semana do episódio com "Registro salvo.". O `ScoreField` ganha
    uma dica opcional embaixo do rótulo;
  - visão da terapeuta: os botões passam a ter **nomes curtos, iguais às abas do paciente**
    (**Atividades | Pensamentos | Tensão**), no lugar de "Registro de Pensamentos" da DEC-040, que
    não cabia com três botões no celular. A aba `?aba=tensao` usa o mesmo período e o mesmo destaque,
    com os cartões só leitura;
  - **gráfico da tensão** para a terapeuta (acima dos cartões) e **também para o paciente** (no fim
    da semana). Eixo do tempo contínuo: cada episódio é um ponto, posicionado pelo dia e pela hora
    (sem hora, no meio do dia), ligado ao seguinte na ordem do tempo. Um eixo só, de 0 a 10. Os
    **dias de consulta** aparecem como uma faixa "consulta". Toque ou mouse no ponto mostra o dia, a
    hora e as duas notas, e uma tabela com os mesmos dados fica para leitor de tela;
  - cores do gráfico: sálvia em dois tons (`--color-score-10` para a tensão, `--color-score-6` para a
    vontade de vocalizar). Passam no validador de paleta da skill de visualização (separação para
    daltonismo e visão normal, contraste ≥ 3:1, nos dois temas). As checagens de croma e faixa de
    luminosidade, pensadas para paletas de matizes diferentes, não se aplicam à regra de cor única do
    `frontend/CLAUDE.md`, e a leitura não depende só da cor: linha contínua × tracejada, círculo ×
    quadrado, legenda e tabela;
  - aviso de privacidade: o pedido de aceite recebe a **área** e quem aceita (textos próprios para o
    paciente e a terapeuta em cada área) e passa para `features/auth/`. A faixa "o aviso mudou" cita
    **só as áreas que faltam liberar** e sai da tela em que o pedido da área já aparece;
  - textos: a exclusão de conta lista os Episódios de tensão, e o vínculo em Conta diz que a
    terapeuta lê "atividades, Registro de Pensamentos, Episódios de tensão e consultas";
  - `db:seed-dev` cria 6 episódios fictícios para a `paciente.dev` (alguns sem hora, um no dia da
    última consulta) e a conta `aviso-rpd.dev@faisca.test`, só com a versão do aviso do RPD.
- **Motivo:** repetir o desenho do RPD deixa a parte nova familiar para quem já usa o app. O eixo de
  tempo contínuo mostra quando os episódios se concentram sem inventar uma nota para os dias sem
  episódio, e a faixa de consulta ajuda a terapeuta a ligar a tensão às sessões. O paciente também vê
  o gráfico, como já vê o das atividades: perceber o próprio padrão antes da sessão faz parte do
  acompanhamento.

## DEC-044 — Gráfico das atividades com barras horizontais
- **Decisão:**
  - o gráfico "Como foram as atividades feitas" (paciente e terapeuta) troca as colunas verticais
    do Recharts por **barras horizontais** em HTML. Cada atividade ocupa um bloco: o **nome
    inteiro** numa linha, com o **dia ao lado** ("Academia · seg, 28/09"), e embaixo as três
    barras (vontade antes, prazer e realização), na mesma ordem e nos mesmos tons de sálvia, sobre
    uma trilha que marca até onde vai o 10, com o valor escrito no fim;
  - a legenda fica acima das barras. Sai a rolagem lateral para mais de 8 atividades: o gráfico
    cresce para baixo;
  - a tabela para leitor de tela continua, com o dia junto do nome da atividade;
  - o Recharts segue no projeto, usado pelo gráfico da tensão (DEC-043).
- **Motivo:** num celular de 360px, cinco atividades deixavam uns 9 caracteres para cada nome
  no eixo, e os nomes se sobrepunham (visto em produção). Abreviar mais deixaria nomes iguais
  ("Consulta c…") e pioraria com mais atividades. Na horizontal, nenhum nome precisa ser cortado,
  e rolar para baixo é o gesto natural no celular. O dia liga a barra ao dia da lista logo abaixo e
  separa duas atividades com o mesmo nome na semana (ou no período da terapeuta).

## DEC-045 — Agenda de consultas recorrentes (API)
- **Decisão:**
  - as consultas passam a ter uma **agenda** (issue #30): `AppointmentSchedule` guarda a primeira
    sessão (`startDate`), a hora (`time`, TIME sem segundos, no relógio de São Paulo) e a frequência
    (`SEMANAL | QUINZENAL`). As sessões são **calculadas** (`sessions.ts`, funções puras), sem uma
    linha por sessão. Mudar a agenda fecha a regra em vigor (`endDate` na véspera da nova, `endReason`
    `MUDANCA`) e cria outra; encerrar a terapia fecha com `ENCERRAMENTO`. Índice único parcial: uma
    regra em vigor por paciente;
  - `AppointmentException` muda uma sessão específica, identificada pelo dia em que cairia pela
    regra: `DESMARCADA` ou `REMARCADA` (novo dia e hora), sempre com **motivo de 1 a 500
    caracteres**. Dá para desfazer. Desmarcar vale para sessão passada (falta); remarcar, só para
    sessão que ainda não começou e para um horário que ainda não chegou;
  - `TherapyPause`: início (hoje ou depois) e volta opcional. Sem sessões de `startDate` até a véspera
    do `returnDate`; "Retomar agora" encerra a pausa hoje (ou desfaz a que ainda não começou). Uma
    pausa por vez, e só com agenda em vigor;
  - a consulta **avulsa** (`Appointment`) continua, agora com `appointmentTime` obrigatório nas novas.
    As de antes da agenda ficam sem hora e contam o dia todo para "última" e "próxima";
  - **um horário por dia**: avulsa, remarcação, desfazer uma remarcação e agenda nova não podem cair
    num dia com sessão agendada (409 `APPOINTMENT_EXISTS` ou `SCHEDULE_CONFLICT`), conferido no
    service; a desmarcada libera o dia;
  - última e próxima passam a considerar a hora: a sessão de hoje às 14:00 é a próxima até 14:00;
  - datas: a primeira agenda pode começar até 365 dias atrás; mudanças, pausas e remarcações vão de
    hoje até 365 dias à frente. Encerrar apaga as sessões que ainda não começaram, inclusive avulsas
    e remarcações, e termina a pausa;
  - rotas do paciente: `GET /appointments?from&to` (até 400 dias; sem período, de 91 dias atrás a 91
    à frente) devolve `status` (`SEM_AGENDA | ATIVA | PAUSADA | ENCERRADA`), `schedule`, `pause`,
    `sessions`, `upcoming` (as próximas 6, inclusive desmarcadas), `last` e `next`. Escrita em
    `PUT /appointments/schedule`, `POST /appointments/schedule/end`, `POST /appointments/pause`,
    `POST /appointments/pause/resume`, `POST /appointments/sessions/:date/cancel`,
    `POST /appointments/sessions/:date/reschedule` e `DELETE /appointments/sessions/:date/change`;
    as avulsas seguem em `POST`, `PATCH` e `DELETE /appointments/:id`;
  - `GET /appointments/calendar.ics`: as sessões dos próximos 12 meses, um evento por sessão (e não
    RRULE, para pausas e exceções saírem certas), duração de 1 hora, texto neutro "Consulta" e a
    desmarcada como `CANCELLED`. O motivo nunca vai para o arquivo;
  - terapeuta: `GET /therapist/patients/:patientId/appointments` devolve a mesma agenda, com os
    motivos. O resumo do paciente ganha `agendaStatus` e `pause` (sem motivos), para o selo "em pausa"
    ou "encerrada" na tela dela. A lista de pacientes não muda: o selo usa o resumo de cada um, sem
    expor dado de paciente fora de `/therapist/patients/...`;
  - aviso de privacidade **`2026-10.4`**, com a área `appointmentSchedule`. Sem ela, o paciente lê a
    agenda, mas não grava hora, motivo nem pausa; excluir, encerrar e retomar seguem liberados. A
    terapeuta precisa dela para ler a agenda com os motivos (o resumo segue aberto);
  - `reason` entra no `redact` do logger (regra 7). O destaque da terapeuta não muda nesta etapa
    (vem com o ciclo da consulta, issue #29), só passa a usar o dia da próxima sessão calculada.
- **Motivo:** a terapia é semanal ou quinzenal, e cadastrar cada data à mão não reflete o uso real.
  Calcular as sessões a partir da regra evita gerar linhas sem fim e deixa mudar a agenda, pausar e
  encerrar sem apagar o histórico. O motivo obrigatório dá contexto à terapeuta sobre faltas e
  remarcações, e o arquivo `.ics` leva a agenda ao calendário do celular sem expor dado de saúde.

## DEC-046 — Telas da agenda de consultas
- **Decisão:**
  - `/consultas` vira a página da agenda: o bloco **"Sua agenda"** com a regra por extenso ("Toda
    quinta-feira, às 14:00" ou "A cada duas semanas, na quinta-feira, às 14:00"), a pausa, os botões
    **Mudar**, **Pausar** (ou **Retomar agora**) e **Encerrar**, e o link **"Adicionar à agenda do
    celular"** (`.ics`). Sem agenda, **Configurar agenda**; depois de encerrar, **Agendar de novo**;
  - **Próximas** (as 6 da API) e **Anteriores** (as do período que já começaram, da mais recente para
    a mais antiga). Cada sessão mostra dia, hora e distância, um selo (desmarcada, remarcada de dd/mm,
    avulsa) e o motivo. Ações: **Remarcar** e **Desmarcar** nas próximas, **Registrar falta** nas
    anteriores, **Desfazer** nas que mudaram, **Mudar** e **Excluir** nas avulsas. Desmarcar e
    remarcar pedem o motivo (até 500 caracteres) no próprio diálogo;
  - **Nova consulta avulsa** (dia e hora) no topo da página, no lugar de "Nova consulta";
  - o card "Consultas" de `/registros` mostra a próxima e a última com a hora, "Configure sua
    agenda" sem agenda, a pausa e o encerramento. O selo "consulta" da semana (Atividades e Tensão)
    pede a agenda **do período aberto** e marca só as sessões agendadas;
  - sem o aceite da `2026-10.4`, `/consultas` mostra o pedido de aceite e a lista só para ler, sem
    nenhuma ação. A faixa "o aviso mudou" passa a citar a agenda;
  - terapeuta: o card "Consultas" de `/pacientes/:id` ganha o selo da situação ("Em pausa até
    12/10", "Terapia encerrada", "Sem agenda") e o botão **"Ver a agenda"**, que mostra a regra, a
    pausa, as próximas e as 6 anteriores mais recentes com os motivos, só leitura, ou o pedido de
    aceite dela. Sem o aceite, o selo "consulta" usa só a última e a próxima do resumo. Em
    `/pacientes`, cada item ganha o mesmo selo, a partir do resumo de cada paciente;
  - o aviso de privacidade passa à versão 4 (agenda, motivos, pausas e o arquivo `.ics`), e a exclusão
    de conta cita a agenda.
- **Motivo:** a agenda substitui o cadastro de datas soltas sem mudar onde a pessoa já procura as
  consultas (card e `/consultas`). Mostrar a desmarcada riscada, com o motivo, em vez de sumir com
  ela, mantém o histórico que a terapeuta usa para entender as faltas. O selo na lista poupa a
  terapeuta de abrir cada paciente para saber quem está em pausa.

## DEC-047 — Gráfico das atividades: colunas a partir do tablet
- **Decisão:** o gráfico "Como foram as atividades feitas" escolhe o formato pela largura da tela:
  abaixo de **768px**, as barras horizontais da DEC-044 (nome inteiro e dia); a partir de 768px
  (tablet e computador), as **colunas lado a lado** do Recharts, como antes, com o nome cortado em
  14 caracteres e rolagem lateral a partir de 9 atividades. A troca é feita por um hook
  `useMediaQuery`, e só um dos dois formatos é montado. A tabela para leitor de tela não muda.
- **Motivo:** o pedido do usuário. No tablet e no computador, as colunas cabem e deixam a comparação
  entre atividades mais direta; o problema que levou às barras era só o celular estreito.

## DEC-048 — Correção da agenda no mesmo dia e consultas antigas absorvidas
- **Decisão:**
  - mudar a agenda **no mesmo dia em que ela foi criada** (dia de São Paulo, pelo `createdAt`) é uma
    **correção**: as regras criadas hoje saem inteiras, com as desmarcações e remarcações delas, sem
    deixar sessões no histórico. A regra anterior que uma delas tinha fechado (`MUDANCA`) volta a
    valer e é fechada de novo pela regra nova. Se depois disso não sobra regra nenhuma, valem as
    regras da primeira agenda, que pode começar no passado;
  - ao criar ou mudar a agenda, uma **consulta antiga sem hora** (avulsa de antes da agenda) que cai
    num dia da regra nova é a mesma sessão: sai, e a sessão da agenda fica no lugar, com a hora.
- **Motivo:** em produção, uma agenda criada por engano começando no dia e corrigida minutos depois
  deixou uma sessão falsa no histórico, que também encurtaria o ciclo da consulta. Um engano no mesmo
  dia não é histórico a preservar. E quem já usava o app antes da agenda tinha as consultas como
  datas soltas, que bateriam com a agenda nova e a impediriam de começar no passado.

## DEC-049 — Ciclo da consulta (API)
- **Decisão:**
  - o ciclo é calculado na API, a partir das sessões **agendadas** da agenda (`cycleFor`, função pura
    em `sessions.ts`): do dia seguinte à sessão anterior até o dia da sessão. Desmarcada não fecha
    ciclo, remarcada fecha no dia novo, avulsa fecha. O primeiro ciclo tem o passo da regra da
    sessão (7 ou 14 dias; 7 para avulsa). Sem próxima sessão, ciclo aberto até hoje. Teto de 42
    dias, o mesmo limite das listas do paciente, ficando com os mais recentes (`truncated`);
  - `GET /appointments/cycle?date=AAAA-MM-DD` (sem `date`, hoje) devolve `today` e `cycle`: `from`,
    `to`, a sessão que fecha o ciclo (dia, hora e tipo; `null` no ciclo aberto), `truncated` e um dia
    do ciclo anterior e do seguinte (`previous`, `next`), para as setas. Sem nenhuma sessão, `cycle`
    é `null`. O `date` vai até 365 dias à frente (400 `DATE_TOO_FAR`), para o cálculo não pesar na
    API. A terapeuta lê o mesmo em `GET /therapist/patients/:patientId/cycle`, atrás da cadeia
    da DEC-033;
  - as duas rotas **não pedem o aceite da agenda**: devolvem só dias e horas, como o resumo, nunca
    motivos;
  - a rota é nova e não muda nenhuma existente: a API vai para produção antes das telas, sem a janela
    em que o front novo fala com a API antiga (como no deploy da agenda). O `highlight` do resumo
    continua na resposta até as telas deixarem de usá-lo.
- **Motivo:** a psicóloga discute o que aconteceu desde a sessão anterior. Contar a partir das sessões
  (e não um tamanho fixo de 7 ou 14 dias) não deixa buraco depois de uma desmarcação nem sobreposição
  numa remarcação. Calcular na API mantém o "hoje" e as regras da agenda num lugar só.

## DEC-050 — Telas do ciclo da consulta
- **Decisão:**
  - as três abas do paciente (Atividades, Pensamentos, Tensão) e a visão da terapeuta abrem no
    **ciclo da consulta** atual (`GET .../cycle`, DEC-049), com a alternância **Ciclo | Semana**. O
    período fica na URL: `?ciclo=AAAA-MM-DD` (um dia do ciclo) ou `?semana=AAAA-MM-DD`; sem nenhum dos
    dois, o ciclo de hoje. Sem nenhuma sessão na agenda, não aparece a alternância e vale a semana,
    como antes. Trocar de aba mantém o período, e salvar um pensamento ou episódio volta para o ciclo
    do dia registrado;
  - cabeçalho do ciclo: "Consulta de 07/10" e "01/10 a 07/10" (no ciclo aberto, "Desde a última
    consulta" e "até hoje"), setas para o ciclo anterior e o seguinte, "Voltar para o ciclo atual",
    aviso quando o ciclo passa de 42 dias, **"Sua consulta é daqui a N dias"** ("A consulta é…" para a
    terapeuta) e o **resumo do ciclo**: "7 dias · 5 atividades feitas · 2 pensamentos registrados ·
    1 episódio de tensão", só números, sem meta; a área que a terapeuta ainda não liberou no aviso
    fica de fora do resumo;
  - no ciclo, todos os dias aparecem nas Atividades (como na semana); Pensamentos e Tensão seguem
    mostrando só os dias com registro. Gráficos e textos dizem "no ciclo" e "neste ciclo";
  - terapeuta: saem o **destaque âmbar** e o filtro **"desde a última consulta"** (DEC-033, DEC-034),
    substituídos pelo ciclo; o `highlight` do resumo deixa de ser usado pelas telas;
  - componentes compartilhados em `features/cycle/` (`usePeriod`, `PeriodNav`, resumos), e hooks das
    listas por período (`useRange…`).
- **Motivo:** a psicóloga discute o que aconteceu desde a sessão anterior; abrir as duas telas no
  mesmo recorte deixa paciente e terapeuta olhando a mesma coisa. Manter a semana como alternativa
  preserva o hábito de quem já usa o app. O resumo e a contagem dão contexto sem cobrança, seguindo o
  tom do app.

## DEC-051 — API da Ação
- **Decisão:**
  - a **Ação** entra como registro independente das atividades (issue #62): tabela
    `BehavioralAction` com `actionDate` (DATE), `name` (1 a 100), `category`
    (`PRAZER | CONEXAO | REALIZACAO`), `status` (`PLANEJADA | AVALIADA | NAO_REALIZADA`),
    `expectation` (0 a 10, sempre), `pleasure` e `achievement` (0 a 10, só na avaliada) e
    `observation` (até 1000, na avaliada e na não realizada). CHECKs no banco para notas, textos e
    os campos de cada estado;
  - datas: **planejar** de hoje até 7 dias à frente; **registrar algo já feito** (criar já
    `AVALIADA`) de 7 dias atrás até hoje; **avaliar** ou marcar **não realizada** só a partir do
    dia da ação (400 `ACTION_NOT_YET`), sem prazo depois dele. Fora da janela, 400
    `DATE_OUT_OF_RANGE`;
  - **avaliada e não realizada são finais**: editar, avaliar de novo ou excluir é 409
    `ACTION_FINALIZED`, com escrita condicional (`status = PLANEJADA`). Na planejada, mudar só o nome,
    o tipo ou a expectativa vale mesmo com o dia já passado; mudar o dia segue a janela de planejar;
  - rotas do paciente em `/actions` (`GET ?from&to` com até 42 dias, `GET /:id`, `POST`,
    `PATCH /:id`, `POST /:id/evaluate`, `POST /:id/not-done`, `DELETE /:id`). A terapeuta lê em
    `GET /therapist/patients/:patientId/actions`, com até 92 dias, atrás da cadeia da DEC-033;
  - aviso de privacidade **`2026-10.5`**, com a área `actions`: sem ela, paciente e terapeuta não
    usam a Ação, e o resto do app segue igual;
  - `expectation` entra no `redact` do logger (regra 7); nome, prazer, realização e observação já
    estavam. Tudo sai em cascata ao excluir a conta;
  - a meta por ciclo e as telas vêm na DEC-052.
- **Motivo:** a ativação comportamental compara o que a pessoa esperava com o que sentiu; guardar a
  expectativa antes e as notas depois, em dois momentos, preserva essa comparação. Manter a não
  realizada registrada, em vez de excluí-la, mostra os ciclos com mais e com menos ações sem culpa.
  As janelas de 7 dias cobrem o planejamento até a próxima sessão semanal e o esquecimento comum.

## DEC-052 — Telas da Ação
- **Decisão:**
  - quarta aba **Ação** (`/acao`) no paciente; no celular, as quatro abas passam a uma **grade 2×2**
    (e os botões da terapeuta também), porque "Pensamentos" não cabe numa linha com quatro abas;
  - a tela segue o período das outras abas (ciclo ou semana, DEC-050) e tem: o bloco recolhível **"O
    que é a Ação?"** com os três tipos e exemplos; a **meta do ciclo** ("Neste ciclo"), com um espaço
    por tipo (dois no ciclo de 14 dias ou mais) que se preenche com uma ação feita, sem número de
    "faltam" nem cor de alerta; os dias com ação; o atalho **"Repetir do ciclo passado"**, com as
    ações do ciclo anterior levando ao formulário já com o nome e o tipo; e o **gráfico** de
    expectativa × prazer × realização no fim;
  - o cartão mostra o tipo, o estado ("Planejada", "Feita", "Não deu desta vez") e a **expectativa ao
    lado do resultado** ("Esperava 3 · Prazer 7 · Realização 6"). Na planejada: **"Conta como foi?"**
    e **"Não deu desta vez"** a partir do dia da ação, **Editar** e **Excluir**;
  - formulário em página própria (`/acao/nova?dia=&nome=&tipo=` e `/acao/:id/editar`): **"Vou fazer"
    | "Já fiz"**, tipo com a descrição, nome com o **exemplo do tipo escolhido** no placeholder e na
    dica, dia (com a janela de cada modo) e expectativa; no "Já fiz", também prazer, realização e
    observação. Ao salvar, volta para o ciclo do dia com "Ação salva.";
  - o gráfico das atividades vira um componente genérico (`ScoreChart`), usado pelas atividades e
    pela Ação, com o mesmo desenho (barras no celular, colunas a partir do tablet);
  - o resumo do ciclo ganha "N ações feitas"; a exclusão de conta cita as ações;
  - terapeuta: aba **Ação** em `/pacientes/:id?aba=acao`, só leitura, com a meta, os cartões e o
    gráfico, ou o pedido de aceite dela.
- **Motivo:** repetir o desenho das outras áreas deixa a parte nova familiar. A meta em espaços mostra
  o que já foi feito sem placar nem culpa (frontend/CLAUDE.md), e a expectativa ao lado do
  resultado é o que dá sentido à Ação: perceber que muitas vezes foi melhor do que se esperava.

## DEC-053 — Textos do RPD e da Tensão com até 5000 caracteres
- **Decisão:**
  - os textos do Registro de Pensamentos (situação, pensamento automático, comportamento e
    consequência) e dos Episódios de tensão (situação, o que fez e o que aconteceu depois) passam de
    1000 para **5000 caracteres** (issue #67), no Zod, no CHECK do banco (migration nova, que troca
    só o CHECK) e no front. As **observações** das atividades e da Ação continuam em 1000;
  - nesses campos, o formulário **não usa mais `maxLength`**, que corta em silêncio o texto colado.
    O `TextAreaField` ganha `limit`: um **contador** aparece a partir de 80% do limite ("4.850 de
    5.000 caracteres") e, se passar, mostra quanto passou. Quem barra é a validação, no front e na
    API;
  - nos cartões (paciente e terapeuta), texto com mais de 700 caracteres abre **recolhido**, com
    um trecho de até 500, cortado no último espaço, e o botão **"Ver mais" / "Ver menos"**;
  - deploy: a API sobe antes do front (#66). Com a ordem invertida, um texto acima de 1000 daria
    400 até a API nova subir.
- **Motivo:** o limite de 1000 foi estourado num uso real. Relatos de situação e de pensamento podem
  ser longos, e cortar o relato atrapalha o que a terapia precisa ler. 5000 (cerca de uma página)
  dá folga e ainda barra um texto colado por engano. Aumentar não perde dado: as colunas são `TEXT`
  e todo registro que já existe continua válido. As observações são notas curtas e ficam como
  estão. O contador e o "Ver mais" evitam o corte silencioso e mantêm os cartões legíveis.

## DEC-054 — API da explicação alternativa no RPD e do card de Novidades
- **Decisão:**
  - o RPD ganha as colunas de reestruturação que a DEC-039 tinha deixado de fora (issue #69),
    como na ficha "Avaliando Pensamentos: Perspectiva alternativa" usada na terapia (Beck, 2022):
    a **explicação alternativa** (`alternativeExplanation`, opcional, 1 a 5000 caracteres) e o
    **"como me sinto agora"** (`intensityAfter` em cada emoção, 0 a 10). A reavaliação só existe
    com a alternativa e cobre **todas** as emoções do registro, ou nenhuma. Continua um registro
    só, e não uma área nova: a alternativa responde ao pensamento daquele registro;
  - `alternativeAddedAt` guarda quando a alternativa entrou (CHECK: as duas colunas juntas). No
    PATCH do dia, ela é marcada quando a alternativa aparece, mantida quando o texto muda e apagada
    junto com ela (o `null` apaga a alternativa e a reavaliação);
  - **adicionar depois do dia:** `POST /thought-records/:id/alternative` (`{ alternativeExplanation,
    emotionsAfter? }`), uma vez só, se a alternativa estiver vazia (senão 409
    `ALTERNATIVE_ALREADY_SET`, com escrita condicional para dois envios ao mesmo tempo). O prazo é a
    **hora marcada da primeira consulta agendada que ainda não tinha começado quando o registro foi
    feito**: passou, 409 `ALTERNATIVE_DEADLINE_PASSED`; sem consulta, 409 `NO_NEXT_APPOINTMENT`;
  - **prazo congelado:** ao criar o registro, a API guarda essa hora em `alternativeDeadlineAt`
    (segunda migration). Depois, vale **o que vier primeiro**: o prazo congelado ou a consulta pela
    agenda de agora. Assim, desmarcar ou apagar uma consulta que já passou não reabre o prazo, e
    antecipar a consulta o encurta; remarcar para depois não o estende. Os registros sem prazo
    congelado (os de antes deste PR e os feitos sem consulta agendada) são congelados na primeira
    vez que a paciente os vê com uma consulta pela frente (lista ou página de edição), com escrita
    condicional. A leitura da terapeuta não grava nada;
  - a reavaliação, se vier, precisa listar exatamente as emoções do registro (400
    `EMOTIONS_MISMATCH`). O resto do registro continua travado, e o PATCH depois do dia segue em
    409;
  - a resposta do RPD traz `alternativeDeadline` (dia e hora da consulta, ou null) e
    `canAddAlternative`, para o "agora" ficar só na API, como o `editable`. A agenda é lida uma vez
    por pedido, e não uma por registro. A terapeuta lê os campos novos na rota de sempre, só GET;
  - **card de Novidades:** `User.seenAnnouncement` guarda a última novidade vista. O `/auth/me`
    devolve `pendingAnnouncement` (a atual, ou null), e `POST /auth/announcement-seen`
    (`{ announcement }`) marca só a atual; outra é 400. Conta nova já nasce com a atual vista. Os
    textos ficam no front; a lista das novidades fica em `auth/announcements.ts`;
  - logs: `alternativeExplanation`, `intensityAfter` e `emotionsAfter` entram no `redact` (regra 7).
    Lembretes não mudam (regra 3);
  - **sem nova versão do aviso de privacidade**: a finalidade é a mesma do RPD já aceito
    (pensamentos e emoções). O texto do aviso passa a citar os campos novos nas telas (DEC-055), e
    o card de Novidades conta a mudança para todos;
  - `db:seed-dev`: os RPDs dos dias anteriores passam a ter `createdAt` no próprio dia (travados,
    como no uso real), dois com alternativa e um aberto para adicionar até a próxima consulta.
- **Motivo:** a explicação alternativa é a parte da TCC que trabalha o pensamento, e muitas vezes
  só aparece depois do momento. O prazo até a consulta seguinte deixa adicionar com o registro
  ainda recente, e por isso mais fiel ao que se viveu, e a data guardada mostra à terapeuta se ela
  veio no dia ou depois. Sem consulta agendada não há prazo a contar, e o app é para quem faz
  terapia (a agenda obrigatória segue na issue #65). As Novidades ficam no banco porque, no
  iPhone, o Safari e o app instalado não dividem o armazenamento.
  O prazo congelado veio da revisão (revisor-regras): sem ele, a própria pessoa podia reabrir o
  prazo mexendo no passado da agenda.
- **Limites conhecidos:** num registro feito sem consulta agendada, a primeira consulta marcada
  depois, mesmo que bem mais tarde, abre o prazo até ela. E um registro de antes deste PR que a
  paciente ainda não abriu depois do deploy pode ter o prazo reaberto se ela mexer no passado da
  agenda antes de vê-lo; na prática, o botão de adicionar só aparece depois de ver a lista, que já
  congela.

## DEC-055 — Telas da explicação alternativa e do card de Novidades
- **Decisão:**
  - **formulário do RPD:** depois de "Consequência", o campo **Explicação alternativa** (opcional,
    com a dica "Existe outro jeito de olhar para essa situação? O que você diria a uma pessoa
    querida que tivesse esse pensamento?"). Com ela escrita, aparece **Como me sinto agora**: a
    caixa "Quero dizer como me sinto agora" abre um slider por emoção, com a nota de antes na dica,
    e aí todas ficam obrigatórias (a API exige todas ou nenhuma). Na edição, apagar o texto manda
    `null` e apaga a alternativa;
  - **cartão:** a alternativa num bloco com fundo pêssego (`bg-accent/10`, borda `accent`), o
    destaque pontual que o visual permite, e "Adicionada em dd/mm" quando ela entrou num dia
    depois do registro. As emoções reavaliadas aparecem como "8 → 4" (a barra segue a de antes);
  - **depois do dia, sem alternativa:** dentro do prazo, o botão **"Adicionar explicação
    alternativa"** com "até sex, 17/10, às 10:00"; sem consulta agendada, o convite "Agende sua
    próxima consulta…" com link para a agenda; prazo encerrado, **nada**, para o cartão não falar
    de prazo perdido. Sem contagem de dias, que soaria como cobrança;
  - **página `/pensamentos/:id/alternativa`:** mostra no topo a situação e o pensamento automático
    daquele registro, explica que é uma vez só e até quando, e tem o mesmo bloco do formulário. Um
    409 da API mostra a mensagem dela no lugar do formulário. Registro de hoje leva ao "Editar";
  - **card de Novidades** no topo das telas de quem entrou (`AppLayout`), com borda e fundo
    pêssego: título, texto do perfil de paciente e/ou de terapeuta (quem tem os dois vê os dois),
    **"Entendi"** e, no perfil de paciente, **"Ver meus pensamentos"** (os dois marcam como vista).
    Os textos ficam no front, por id; um id desconhecido não mostra nada;
  - **resumo do ciclo:** "2 pensamentos registrados (1 com explicação alternativa)", com os
    parênteses só quando há alguma;
  - **aviso de privacidade:** o item do RPD passa a citar a explicação alternativa e o "como me
    sinto agora", **sem versão nova** (exceção registrada no comentário de `privacy-page.tsx`);
  - o "Ver mais" / "Ver menos" dos textos longos (DEC-053) fica sempre sublinhado, para não passar
    despercebido.
- **Motivo:** o bloco da alternativa é o mesmo nos dois lugares (formulário e adicionar depois),
  para a pessoa reconhecer. Mostrar o pensamento ao adicionar depois ajuda quem volta dias depois
  a lembrar do que está respondendo. O destaque pêssego e o "antes → agora" deixam à vista, para a
  terapeuta, o que foi reestruturado e se a alternativa ajudou. A finalidade do RPD não mudou, por
  isso não há novo aceite; o card de Novidades conta a mudança a todos.

## DEC-056 — Ordem do deploy: a API antes do front
- **Decisão:**
  - num merge, a Vercel publica o front em ~1 min e o Railway, a API em ~8–9 min (espera o CI,
    build, migration no pre-deploy e healthcheck). Por isso, **mudança de contrato da API** (rota,
    formato de resposta ou de entrada que o front usa) **nunca vai no mesmo PR que o front que
    depende dela** (issue #66):
    1. primeiro o PR da API, **aditivo**: a API nova continua aceitando o front que está no ar;
    2. merge e conferência da API em produção;
    3. só então o PR do front;
  - remover ou renomear algo do contrato segue o "expandir e depois contrair": a API aceita os dois
    formatos, o front muda, e só depois um PR tira o antigo;
  - o `GET /health` passa a devolver `version`: os 7 primeiros caracteres do commit no ar
    (`RAILWAY_GIT_COMMIT_SHA`, preenchido pelo Railway; `null` fora dele). Depois do merge da API,
    o `version` igual ao commit do merge confirma que ela já está no ar;
  - o passo a passo de cada deploy fica na skill `deploy-checklist`; o `docs/DEPLOY.md` segue com o
    primeiro deploy e aponta para ela.
- **Motivo:** nos deploys da agenda (#56/#57) e da Ação (#63/#64), o front novo falou com a API
  antiga por ~8 e ~9 minutos (rotas em 404, telas que podiam quebrar). Nos do ciclo (#60/#61) e da
  explicação alternativa (#71/#72), feitos em dois PRs, não houve janela nenhuma. Fazer a Vercel
  esperar o Railway (deploy hook disparado por um workflow) exigiria segredo novo e mudanças nos
  dois painéis, e deixaria sem deploy os PRs só de front; para um projeto solo, a regra de
  processo, verificável pelo `/health`, resolve com menos peças.
- **Limite conhecido:** depende de disciplina; a skill `deploy-checklist` classifica o PR antes do
  merge para lembrar da regra. A proteção da `main` com checks obrigatórios (que destravaria o
  auto-merge) fica para depois, porque os workflows filtram por pasta (issue nova).

## DEC-057 — API das marcas de leitura da terapeuta ("Lido")
- **Decisão:**
  - a terapeuta marca como **lido** um Pensamento, um Episódio de tensão ou uma Ação de um paciente
    vinculado (issue #79). Atividades ficam de fora. É a **segunda exceção da regra 1** do
    AGENTS.md ("terapeuta: só GET"), depois dos POSTs do vínculo (DEC-031): ela grava só **as
    próprias marcas**, na tabela `ReadMark`, e **nunca altera o registro do paciente**;
  - as escritas ficam num **prefixo próprio**: `PUT /therapist/read-marks/:patientId` marca e
    `DELETE` desmarca, com `{ items: [{ type, id }] }` (até 500, para o "Marcar todos"). A cadeia
    é sessão → perfil de terapeuta → vínculo ativo; `/therapist/patients/...` continua com o
    `onlyReads` antes de tudo. Cada item é conferido: registro de outro paciente, ou de área sem o
    aceite do aviso, recusa o pedido inteiro (403) e nada é gravado;
  - `ReadMark` tem uma coluna por área (`thoughtRecordId`, `tensionEpisodeId`, `actionId`, CHECK
    de exatamente uma), `therapistId`, `patientId` e `readAt`; some em cascata com o registro ou
    com qualquer uma das contas. Uma marca por terapeuta e registro: a terapeuta nova de uma
    paciente começa sem marcas;
  - **status:** `NAO_LIDO` (sem marca), `LIDO` (marca igual ou depois do `updatedAt`) ou
    `ATUALIZADO` (o registro mudou depois da marca). As listas da terapeuta de Pensamentos,
    Tensão e Ação passam a trazer `readStatus` e `readAt`. O congelamento do prazo da explicação
    alternativa (DEC-054) passa a preservar o `updatedAt` (e só grava se o registro não mudou
    desde a leitura), para não "atualizar" nada à toa; e a edição do RPD sempre renova o
    `updatedAt`, porque mudar só as emoções (outra tabela) não o mudava;
  - `GET /therapist/patients/:patientId/unread` traz os não lidos e atualizados das três áreas, de
    qualquer data, na ordem das listas, com `counts`; área sem o aceite vem como `null`, em vez de
    403. `GET /links/patients` ganha `unreadCount`, só das áreas com aceite;
  - o **paciente não vê** as marcas: nenhuma rota dele muda. Logs só com ids (regra 7);
  - tudo o que já existia começa **não lido**: um "Marcar todos" resolve.
- **Motivo:** o ciclo responde "o que aconteceu nesta semana?", mas não "o que eu ainda não vi?":
  um registro do ciclo passado, ou uma explicação alternativa adicionada na véspera, passava
  despercebido. A marca é um dado de trabalho da terapeuta sobre a própria leitura, não uma
  escrita no prontuário; por isso cabe numa exceção estreita, num prefixo à parte, e o resto da
  visão da terapeuta segue com a garantia do `onlyReads`. Esconder do paciente evita a expectativa
  de resposta ("ela não leu o que eu escrevi").
- **Limite conhecido:** o contador da lista de pacientes lê ids e datas e conta na memória; com
  muitos registros por paciente, valeria uma consulta agregada no banco.

## DEC-058 — Telas do "Lido" da terapeuta
- **Decisão:**
  - o texto fala em **"para ler"** ("4 para ler", "5 registros para ler"), e não em "não lidos":
    soa como uma tarefa tranquila, e não como pendência atrasada;
  - na tela do paciente, um **card acima das abas**, só quando há algo para ler: "5 registros para
    ler", com a divisão por área e o botão **"Ver os registros para ler"**. Uma quinta aba
    quebraria a grade 2×2 do celular (DEC-052);
  - a visão **"Para ler"** (`?aba=para-ler`) junta Pensamentos, Tensão e Ação fora do ciclo, do mais
    antigo ao mais novo, com a área e o dia acima de cada cartão, o link "‹ Voltar ao ciclo" e, sem
    nada pendente, "Você já leu todos os registros de {nome}";
  - nas abas, um **número discreto** ao lado do nome (lido como ", 2 para ler" pelo leitor de
    tela), sem cor de alerta; o botão de cada cartão leva no nome, para o leitor de tela, a
    situação ou o nome do registro; ao marcar na visão "Para ler", o foco vai para o título;
  - no rodapé de cada cartão, só na visão da terapeuta: **"Marcar como lido"**; lido, **"Lido em
    dd/mm"** e **"Marcar como não lido"**; atualizado, o selo pêssego **"Atualizado depois que você
    leu"** e "Marcar como lido". Nunca marca sozinho ao abrir;
  - **"Marcar todos como lidos (N)"** no topo de cada lista e da visão "Para ler", só com algo
    pendente, marca exatamente a lista aberta, depois da confirmação **"Marcar N registros como
    lidos?"** (dá para desfazer em cada registro);
  - na lista de pacientes, o selo neutro **"4 para ler"**;
  - card de Novidades **só para a terapeuta** (`2026-10-lido`). Cada novidade passa a ter um
    **público** na API (todos ou só terapeuta), e a pendente é a mais recente que vale para o perfil
    da pessoa, depois da última vista: assim a novidade da terapeuta não esconde, de quem é só
    paciente, a da explicação alternativa que ela ainda não viu. `POST /auth/announcement-seen` só
    aceita a novidade pendente da pessoa (outra → 400);
    casos aceitos: conta nova nasce com a mais recente vista, então quem ativa o perfil de
    terapeuta depois não recebe a do "Lido"; e quem tem os dois perfis vê só a mais recente
    (continua valendo "uma novidade por vez", DEC-054);
  - aviso de privacidade: "A terapeuta pode marcar os seus registros como lidos, para se organizar.
    Essa marca é só dela: você não a vê.", **sem nova versão** (como na DEC-055);
  - `db:seed-dev` grava marcas da terapeuta dev nos três estados.
- **Motivo:** mostrar o que falta ler sem transformar a leitura em cobrança, nem para a psicóloga.
  O card só aparece quando é útil, e o "Marcar todos" com confirmação resolve a estreia, em que
  tudo começa para ler (DEC-057).

## DEC-059 — Visual dos campos: borda com contraste, foco sálvia e opções desenhadas
- **Decisão:**
  - nova cor **`--faisca-field-border`** (`#8a7f70` no claro, `#6a8b92` no escuro), só para a borda
    dos campos, com contraste de 3,7 a 4,4:1 contra o fundo e a superfície. A borda de antes
    (`--faisca-border`, 1,3 a 1,7:1) não atendia a WCAG 1.4.11 (3:1) e continua só nos cartões;
  - estilo central em `components/ui/field-styles.ts` (como o `button-styles.ts`):
    `fieldClasses` para texto, data, hora e textos longos (borda de 1,5px, cantos arredondados,
    hover em sálvia mais leve; foco com borda e anel sálvia sólidos e `outline-hidden`, que continua visível no alto contraste do sistema) e `choiceCardClasses` para os cartões de opção
    (marcado: borda sálvia e fundo tingido);
  - erro do campo com **ícone** (`FieldError`), para não depender só da cor (WCAG 1.4.1), também nos
    grupos de opções, ligado ao `fieldset` por `aria-describedby`;
  - caixa de seleção e rádio desenhados no `index.css` sobre o elemento nativo (teclado, leitor
    de tela e formulário iguais), voltando ao controle do sistema em alto contraste
    (`forced-colors`) e sem transição com `prefers-reduced-motion`.
- **Motivo:** o usuário pediu campos com a identidade do Faísca, e a revisão mostrou que a borda
  dos campos quase não aparecia. Um estilo central muda todos os formulários de uma vez e prepara
  o perfil (#83).
- **Limite conhecido:** o anel colorido da foto de perfil fica para o PR do perfil (#83).

## DEC-060 — Página "O que há de novo"
- **Decisão:**
  - página **`/novidades`** com todas as novidades do app que valem para a pessoa, da mais nova
    para a mais antiga, com a **data** em que cada uma entrou no ar e o texto do perfil dela
    (paciente, terapeuta ou os dois). Uma novidade só para terapeutas não aparece para quem é só
    paciente;
  - os textos saem do card para `features/announcements/announcement-texts.tsx`, com `date` e
    `patient`/`therapist` opcionais; card e página leem do mesmo lugar;
  - selo **"Nova"** na novidade ainda não fechada. **Abrir a página não conta como "Entendi"**: o
    card continua no topo até a pessoa tocar nele;
  - entradas: seção "Novidades do Faísca" na Conta e o link "Ver todas as novidades" no card
    (escondido na própria página);
  - **`/novidades#<id>`** abre e foca direto uma novidade, para o link das mensagens de novidade
    por canal (#82).
- **Motivo:** o card mostra uma novidade por vez; quem perde um card, ou tem os dois perfis e só vê
  a mais recente, não tinha como rever o que mudou. Só front, sem API.
- **Limite conhecido:** a data é escrita à mão no texto de cada novidade, no dia em que ela vai ao ar.

## DEC-061 — Perfil básico: nome completo e foto (API)
- **Decisão:**
  - **nome completo** opcional (`User.fullName`, até 120 caracteres, CHECK no banco), separado do
    `name` ("Como podemos te chamar?"), que continua sendo o nome mostrado no app;
  - **foto no próprio Postgres**, numa tabela à parte (`UserAvatar`), e não num serviço de
    arquivos: já reduzida a 256×256 em WebP (~20 KB), ela tem a mesma proteção e as mesmas regras
    dos outros dados. O serviço de arquivos fica para os laudos (#84), decidido lá;
  - o servidor confere o **tipo pelos primeiros bytes do arquivo** (JPEG, PNG ou WebP; até 5 MB e
    25 MP), antes de abri-lo, e processa uma foto por vez; o envio tem limite de 20 por hora por
    conta, porque processar imagem é caro numa instância pequena. Ele também endireita pela
    orientação da câmera, recorta no centro e **regrava sem metadados** (sem a localização GPS da
    foto). O recorte manual fica no front; o servidor recorta de novo por garantia;
  - rotas: `GET`/`PATCH /profile` e `GET`/`PUT`/`DELETE /profile/avatar`, sempre da própria
    conta; `GET /link/therapist/avatar` para o paciente ver a foto da terapeuta vinculada; e
    `GET /therapist/patients/:patientId/avatar`, dentro da cadeia de vínculo ativo (regra 1);
  - fora dessas rotas, só a **versão da foto** (`avatarVersion`, a data da última troca) aparece
    em `/link`, `/links/patients` e no resumo do paciente, para o front pedir a imagem certa sem
    cache antigo. A regra do `backend/CLAUDE.md` foi atualizada;
  - corpo grande demais passa a responder **413** (`PAYLOAD_TOO_LARGE`), e não 500;
  - `fullName` entra no `redact` dos logs (regra 7);
  - foto e nome completo são dados pessoais, mas não de saúde: o aviso de privacidade os cita
    **sem novo aceite** (como na DEC-055), na etapa das telas;
  - o **celular** fica para as notificações (#82): sem confirmação por código, seria um dado sem uso.
- **Motivo:** o pedido do perfil (#83), com o menor risco possível: nada de serviço novo logo
  depois do ataque ao Railway, e nada da foto que não seja necessário guardar.
- **Limite conhecido:** como o Faísca não tem backup no plano Hobby (DEC-038), a foto também não tem.

## DEC-062 — Incidente do Railway (out/2026): troca de todos os segredos
- **Decisão:**
  - em 21/10/2026, o Railway confirmou acesso indevido às variáveis de ambiente dos clientes (parte
    delas descriptografada) e pediu que todos trocassem os segredos. Os deploys ficaram pausados por
    mais de um dia (plano Hobby voltou em 22/10, 18h08 de Brasília);
  - não houve sinal de uso indevido no Faísca, e o banco **não estava aberto na internet** (o TCP
    Proxy da configuração inicial tinha sido removido, como manda o DEPLOY). Mesmo assim, **todos os
    segredos foram trocados** em 22/10: senhas do `postgres`, do `faisca_app` e do
    `faisca_migrator`, `JWT_SECRET`, `LINK_CODE_SECRET` e a chave do Resend (a antiga foi apagada).
    As chaves VAPID ainda não existem em produção;
  - as senhas do banco foram trocadas pelo **Console** do Postgres (`\password`), sem reabrir o
    banco na internet; o passo a passo virou a seção "Trocar os segredos" do `docs/DEPLOY.md`;
  - efeito para quem usa: todos saíram da conta (JWT novo) e entraram de novo;
  - no mesmo dia, o IP `216.198.79.1` da Vercel parou de responder e o site ficou fora por ~10 h;
    o registro A do domínio raiz passou para `76.76.21.21`.
- **Motivo:** dado de saúde em risco. Trocar tudo é barato perto do custo de um segredo vazado.
- **Limite conhecido:** não há como saber se a conta do Faísca estava no grupo afetado; o Railway
  só avisa por e-mail os casos confirmados, e nenhum chegou. Sem monitor de queda, o site fora do ar
  foi percebido por acaso: um monitor externo (ex.: UptimeRobot) fica recomendado.

## DEC-063 — Paletas de cores (API)
- **Decisão:**
  - cinco paletas, escolhidas pelo usuário a partir de uma prévia: **Sálvia** (a atual e padrão),
    **Lavanda**, **Oceano**, **Areia** e **Alto contraste**. Todas conferidas no contraste nos dois
    temas: AA nas quatro coloridas e AAA no Alto contraste;
  - a escolha fica **na conta** (`User.palette`, enum `Palette`; null = Sálvia), e não no aparelho,
    para valer no celular e no computador. O tema (claro, escuro, automático) continua no aparelho;
    paleta e tema se combinam;
  - vem no `/auth/me` (`palette`, já resolvida para `SALVIA` quando vazia), para o app aplicar as
    cores logo ao abrir, e muda pelo `PATCH /profile`, sempre da própria conta. O PATCH agora aceita
    só os campos enviados (nome completo, paleta ou os dois); corpo vazio é 400;
  - a lista de paletas do Zod (`PALETTES`) é conferida contra o enum do Prisma num teste;
  - as notas de 0 a 10 e os gráficos acompanham a cor principal de cada paleta, num tom só, sem
    vermelho e verde (nas telas).
- **Motivo:** o pedido do perfil (#83): personalização, com uma opção de alto contraste que ajuda
  quem enxerga pior. O enum evita guardar um nome de paleta que o app não conhece.
- **Limite conhecido:** paleta nova pede migration (o enum) e um bloco de cores nas telas.

## DEC-064 — Fotos na Ação (API)
- **Decisão:**
  - na Ação **avaliada**, até **10 fotos**, todas opcionais. O prazo para adicionar e remover é a
    **próxima consulta** depois da avaliação (mesma regra do prazo da explicação alternativa,
    DEC-054); sem consulta marcada, não há prazo. Fora da avaliada, 409 `PHOTOS_NOT_ALLOWED`; depois
    do prazo, 409 `PHOTOS_CLOSED`;
  - a Ação passa a guardar **quando foi avaliada** (`evaluatedAt`). As já avaliadas recebem o
    `updatedAt` na migration, porque avaliada é final e só mudava na avaliação;
  - **no Postgres**, numa tabela à parte (`ActionPhoto`, em cascata com a ação): a foto grande cabe em
    **2560 px** (WebP, qualidade 85, sem aumentar fotos menores) e a **miniatura** é um quadrado de
    400 px. Envio de até **20 MB** e **50 MP**, uma imagem por vez na API toda (fila em
    `lib/images.ts`), 60 envios por hora por conta, e o limite de 10 conferido antes de tratar a imagem;
    tipo conferido pelos primeiros bytes; **sem metadados** (sem GPS). O tratamento de imagem foi
    para `lib/images.ts`, usado também pela foto de perfil;
  - **gatilho para sair do Postgres:** quando as fotos passarem de **1 GB**, ou com os laudos (#84),
    migrar para um serviço de arquivos; o vídeo fica para essa etapa;
  - **a psicóloga vê as fotos** (só GET, vínculo ativo), pelo prefixo da terapeuta;
  - foto nova ou removida conta como mudança da ação: quem já leu vê **"atualizado"** (DEC-057);
  - **área nova no aviso de privacidade** (versão `2026-10.6`, `actionPhotos`): as fotos fazem parte
    do registro de saúde e podem mostrar outras pessoas. Sem o aceite, a Ação funciona e só as fotos
    pedem o aceite (paciente e terapeuta). A API **conhece** a versão, mas a **versão atual** (a que o
    cadastro e o aceite gravam) continua a `2026-10.5` até o PR das telas, que traz o texto do aviso
    e troca a atual para a `2026-10.6`. Assim ninguém aceita um texto que ainda não viu;
  - o prazo das fotos é **congelado** (`photosDeadlineAt`) na avaliação ou na primeira leitura do
    paciente com uma consulta pela frente, como o da alternativa: desmarcar ou apagar uma consulta
    que já passou não reabre; antecipar a consulta encurta. A leitura da terapeuta não grava nada;
  - a lista da Ação traz `photos` (id e data), `photosDeadline` e `photosOpen`; as imagens vêm por
    rota própria (`?size=thumb|full`), com cache privado de um dia (uma foto não muda: trocar é
    remover e adicionar).
- **Motivo:** o pedido do usuário (#95): guardar os bons momentos das ações, que ajudam na ativação
  comportamental e dão assunto para a sessão.
- **Limite conhecido:** sem backup no plano Hobby (DEC-038).

## DEC-065 — Fotos na Ação (telas) e aviso de privacidade versão 6
- **Decisão:**
  - no cartão da ação **avaliada**, as fotos aparecem como **miniaturas**; tocar abre a foto grande
    numa janela ("Foto 1 de 3"), com **Anterior** e **Próxima** (também pelas setas do teclado);
  - o paciente, dentro do prazo, tem **"Adicionar fotos"** (escolhe várias de uma vez; o app manda
    uma por vez e mostra "Enviando 2 de 3…") e **"Remover foto"** na foto aberta, com confirmação.
    O cartão mostra o prazo ("até seg, 28/09, às 14:00"), quantas fotos cabem ("2 de 10") e o lembrete
    de que as fotos aparecem para a psicóloga e de conferir se outras pessoas na foto estão de acordo.
    Mais de 20 MB, ou além do limite de 10, fica de fora com aviso, sem enviar;
  - o seletor pede só JPEG, PNG e WebP: assim o iPhone converte a foto HEIC antes de enviar;
  - depois do prazo, as fotos continuam à vista, sem adicionar nem remover; sem fotos e sem prazo,
    o cartão não fala de fotos. A **terapeuta** vê as miniaturas e a foto grande, pelo endereço do
    vínculo, sem botões de mudança;
  - sem o aceite da versão que cita as fotos, a Ação funciona normalmente: "Adicionar fotos" (ou
    "Ver as fotos", para a terapeuta) abre o pedido de aceite numa janela. Quem não aceitou pode
    aceitar quando quiser, pela faixa do aviso ou pelo próprio cartão;
  - o **aviso de privacidade** passa à **versão 6** (`2026-10.6` vira a atual): cita as fotos em "O
    que guardamos", em "Quem vê" e em "Por quanto tempo" (remover a foto também a apaga);
  - **card de Novidades** `2026-10-fotos-acao`, para pacientes e terapeutas.
- **Motivo:** fechar o #95 com a API já no ar (DEC-064, DEC-056); trocar a versão do aviso no mesmo
  PR que mostra o texto, para ninguém aceitar o que ainda não leu.
- **Limite conhecido:** o envio da foto HEIC depende da conversão do próprio iPhone (testar no
  aparelho da psicóloga); a foto sobe sem barra de progresso por arquivo.

## DEC-066 — Fotos da Ação sem cache no aparelho
- **Decisão:** as imagens das fotos da Ação (paciente e terapeuta, miniatura e grande) vão com
  `Cache-Control: no-store`, no lugar do cache privado de um dia da DEC-064.
- **Motivo:** a foto é dado de saúde e pode mostrar outras pessoas. Com cache, ela ficava no disco
  do aparelho depois de sair da conta ou de desfazer o vínculo, inclusive num celular dividido.
- **Limite conhecido:** a foto é baixada de novo a cada visita. As miniaturas têm 400 px, então o
  custo é pequeno. A foto de perfil continua com `private, no-cache` (DEC-061), porque mostra só o
  rosto de quem a enviou, que já aparece para quem tem vínculo. As fotos baixadas antes desta
  mudança podem continuar no aparelho por até 24 horas, pelo cache antigo.

## DEC-067 — Observações da Ação e das atividades com até 5000 caracteres
- **Decisão:** a observação da Ação (ao contar como foi, ao registrar já feita e em "não deu desta
  vez") e a das atividades (ao concluir e em "não realizada") passam de 1000 para **5000
  caracteres**, no Zod, no CHECK do banco (migrations novas, que trocam só o CHECK) e no front, com
  o mesmo contador da DEC-053 e sem `maxLength`. No cartão, observação longa abre recolhida, com
  "Ver mais". Muda o que a DEC-053 tinha decidido para as observações.
- **Motivo:** o limite estourou num uso real (o relato de uma ação de conexão). Na Ação, a
  observação é o lugar de contar como foi, que a terapia lê; cortar o relato atrapalha. A DEC-053
  tinha deixado as observações em 1000 por serem notas curtas, e elas não são. As atividades vão
  junto, a pedido do usuário, para o limite ser o mesmo em todo o app. Aumentar não perde dado: as
  colunas são `TEXT` e todo registro que já existe continua válido.
- **Limite conhecido:** deploy da API antes do front (DEC-056). Com a ordem invertida, uma
  observação acima de 1000 daria 400 até a API nova subir.

## DEC-068 — Seu perfil: nome completo e paletas (telas)
- **Decisão:**
  - em **Conta**, no topo, a seção **"Seu perfil"**: nome completo (opcional; só a própria pessoa
    vê) e a **paleta de cores**, em cartões com uma amostra de cor, e o botão "Salvar perfil";
  - ao tocar numa paleta, as cores do app **mudam na hora, como prévia** (escolha do usuário). Só
    ficam ao salvar; quem sai de Conta sem salvar volta à paleta da conta;
  - cada paleta é um bloco de tokens no CSS (`:root[data-palette=...]`, com claro e escuro), sem
    mexer nas telas. A **escala das notas** (0 a 10) de cada uma foi gerada a partir da cor
    principal, com o mesmo contraste de cada degrau da Sálvia; no **Alto contraste**, os degraus
    são mais fortes (do 3 em diante, ao menos 3:1). Todas as cores de texto, campo e botão passam
    no AA nos dois temas (conferido por script);
  - a paleta da conta vem no `/auth/me` e é aplicada no `<html>` ao abrir. A última aplicada também
    fica no aparelho (`faisca:palette`, como o tema), lida pelo `theme-init.js` antes do React, para
    o app não abrir piscando a Sálvia;
  - o aviso de privacidade cita o nome completo e a paleta **sem versão nova** (DEC-061): são dados
    pessoais da própria conta, não de saúde.
- **Motivo:** o pedido do perfil (#83), com as paletas escolhidas pelo usuário (DEC-063). A prévia
  na hora ajuda a escolher sem ir e voltar.
- **Limite conhecido:** a foto de perfil fica para o próximo PR (recorte com react-easy-crop). Ao
  sair da conta, a paleta da última pessoa continua no aparelho até a próxima entrar.

## DEC-069 — Foto de perfil (telas)
- **Decisão:**
  - em **Seu perfil**, acima do nome: a foto num **círculo com anel na cor principal da paleta**;
    sem foto (ou se ela não carregar), as **iniciais** do nome no mesmo círculo (só letras: "Ana
    (fictícia)" vira "AF"). Botões "Escolher foto" / "Trocar foto" e "Remover foto", com confirmação;
  - ao escolher, abre o **recorte** (react-easy-crop 6.2.4, aprovado pelo usuário): círculo,
    arrastar para posicionar e zoom pelo controle ou com dois dedos. O app desenha só o pedaço
    escolhido num quadrado de 512 px e envia em JPEG; a API recorta de novo, reduz a 256 px e tira os
    metadados (DEC-061). O seletor pede só JPEG, PNG e WebP, para o iPhone converter a HEIC;
  - a foto salva na hora (sem o "Salvar perfil"), porque já passou pela confirmação do recorte;
  - onde aparece: a da **terapeuta** no cartão do vínculo, em Conta (ajuda a conferir que é a pessoa
    certa); a do **paciente** na lista "Meus pacientes" e no topo da página dele, para a terapeuta. A
    imagem é decorativa (o nome está sempre ao lado em texto), sem texto alternativo próprio;
  - o aviso de privacidade cita a foto e quem a vê, **sem versão nova** (DEC-061).
- **Motivo:** fechar o perfil básico (#83) com o menor risco: a imagem é tratada no servidor e só
  aparece para quem tem vínculo.
- **Limite conhecido:** a foto só aparece nos lugares acima; no topo do app (perto de "Conta") fica
  para depois, se fizer falta.

## DEC-070 — Proteção da main com CI obrigatório
- **Decisão:**
  - a `main` passa a exigir **PR** (sem aprovação de outra pessoa: o projeto tem um dono só) e o CI
    verde nos quatro jobs: `backend`, `frontend`, `playwright` e `migrations`;
  - a branch **não** precisa estar atualizada com a `main` para o merge: senão cada merge obrigaria
    a atualizar e rodar de novo o CI dos outros PRs abertos;
  - force push e exclusão da `main` ficam bloqueados;
  - a regra **não** vale para administradores: o dono mantém uma saída para correção de emergência;
  - os quatro workflows rodam em **todo PR**, com um job `changes` que confere se o PR mexe na área;
    se não mexe, o job principal é pulado, e o GitHub conta pulado como aprovado (PR #111). Sem
    isso, um PR que não toca numa área esperaria para sempre pelo resultado dela;
  - com a proteção, o **merge automático** do GitHub passa a funcionar: ligado no PR, o merge
    acontece sozinho quando o CI fica verde.
- **Motivo:** item 2 do plano de Engenharia de Contexto (#92, #77). Nenhum código entra na `main`
  sem passar pelo CI, e o merge deixa de depender de alguém lembrar de conferir os checks.
- **Limite conhecido:** o dono ainda pode contornar a regra como administrador; isso fica
  reservado a emergências, e o hook do Claude Code continua bloqueando force push na `main`.

## DEC-071 — Revisor de segurança e npm audit no CI
- **Decisão:**
  - subagente **`revisor-seguranca`**, só de leitura, em dois modos: **por área** (backend,
    frontend, testes, dependências), para revisar o código inteiro uma área por vez, e **pelo
    diff**, antes de PR que mexa em login, sessão, senha, vínculo, envio de arquivo ou
    dependências. Ele entrega uma lista priorizada (alta, média, baixa) com `arquivo:linha`, o
    cenário de ataque e o teste que provaria a falha; **não corrige**: o usuário aprova e cada
    correção sai num PR pequeno, com um teste que falha antes e passa depois. Não substitui pentest;
  - workflow **`audit-ci.yml`**: `npm audit --omit=dev --audit-level=high` no backend e no
    frontend, em todo PR e toda segunda de manhã. **Só avisa** (escolha do usuário): não entra nos
    checks obrigatórios da main (DEC-070), para uma falha publicada num dia qualquer não travar
    todos os PRs, inclusive uma correção urgente sem relação com ela;
  - **alertas do Dependabot** ligados no GitHub, sem os PRs automáticos de atualização (escolha do
    usuário, para evitar barulho). A varredura de segredos do GitHub já estava ativa.
- **Motivo:** item 3 do plano de Engenharia de Contexto (#92). A falha do `sharp` (corrigida no
  #109) mostrou que dependência fica insegura sem ninguém mexer no código.
- **Limite conhecido:** o `npm audit` só conhece falhas publicadas; a revisão lê o código, mas
  não ataca o app em execução.

## DEC-072 — Confirmação de e-mail aplica o cadastro do link clicado e confere a senha dele
- **Decisão:**
  - cada cadastro com um e-mail ainda não confirmado gera o **próprio link**, que guarda a senha
    (só o hash), o nome e os perfis **daquele cadastro** (`AuthToken.pending*`, com CHECK no banco).
    Um cadastro novo não invalida o link de outro;
  - **confirmar exige a senha daquele cadastro**: o link de outra pessoa com o mesmo e-mail só
    confirma com a senha dela, que a dona não sabe. A senha é conferida antes de usar o link, então
    um erro de digitação não o gasta. Link de antes desta DEC, sem os dados do cadastro, confere com
    a senha da conta. A tela do link pede "a senha que você escolheu ao criar a conta", com o
    atalho "esqueceu a senha? crie uma nova" (que também confirma o e-mail). Entrou em dois PRs: a
    API aceitando a senha e depois a tela pedindo e a API exigindo (a Vercel publica antes do
    Railway, DEC-056);
  - confirmar aplica os dados do link clicado, incrementa o `sessionVersion` (derruba qualquer
    sessão anterior) e apaga os outros links de confirmação. Conta já confirmada não muda;
  - o reenvio manda o link do cadastro pendente mais recente, que só confirma com a senha daquele
    cadastro; sem nenhum cadastro pendente válido (links vencidos), não manda nada e quem pediu
    refaz o cadastro;
  - limites do cadastro: **3 por hora por e-mail e IP juntos** (outra pessoa não gasta a cota da
    dona do e-mail) e **10 por hora só por e-mail** (barra quem troca de "IP" para mandar e-mails
    sem fim), além do limite por IP. A confirmação tem limite de erros por IP;
  - cada link novo apaga os links de confirmação vencidos da conta; "esqueci a senha" antes de
    confirmar apaga os pendentes. Nada de hash de senha nem nome guardado além do necessário;
  - dois links diferentes clicados juntos esperam a vez (a conta é travada primeiro), sem erro 500;
  - o e-mail cumprimenta pelo nome daquele cadastro; `pendingPasswordHash` e `pendingName` entram
    no `redact` dos logs (regra 7).
- **Motivo:** a primeira revisão de segurança (`revisor-seguranca`, DEC-071) achou uma tomada de
  conta: quem se cadastrava antes com o e-mail de outra pessoa e uma senha própria ficava com a
  conta quando a dona se cadastrava e confirmava. Com a conta, dava para gerar um código de vínculo
  e ler os registros dela. A revisão da primeira correção mostrou que só aplicar os dados do link
  clicado não bastava: os e-mails são idênticos e o outro pode mandar vários. Por isso o usuário
  escolheu somar a senha na confirmação, que fecha o caso de verdade.
- **Limite conhecido:** "esqueci a senha" antes de confirmar mantém o nome e os perfis do primeiro
  cadastro (a pessoa ajusta em Conta). O convite anexado a um cadastro (`attachInvite`) ainda vale
  para a conta inteira, e não para o link: revisar nas próximas correções de segurança.

## DEC-073 — Respostas de conta no mesmo tempo e `no-store` como padrão da API
- **Decisão:**
  - cadastro, "esqueci a senha" e reenvio da confirmação **validam o pedido e respondem**; buscar a
    conta, gerar o link e mandar o e-mail acontecem **depois da resposta** (`lib/background.ts`).
    Pedido inválido continua recebendo 400 na hora. Uma falha nesse trabalho vai para o log só com
    o tipo da tarefa e o nome e o código do erro, sem a mensagem (que pode citar o e-mail); a
    pessoa vê a mesma resposta neutra da DEC-025 e pode pedir de novo. Os testes que leem o e-mail
    logo depois do pedido (Vitest e a API do Playwright) rodam o trabalho antes de responder
    (`runInline`);
  - o **hash da senha do cadastro continua antes da resposta**: ele sempre acontece, exista a
    conta ou não, então não muda o tempo, e a parte que ocupa a CPU não entra na fila;
  - o trabalho depois da resposta tem **teto: 4 tarefas de uma vez e até 50 esperando de cada
    tipo**; o que passar disso é descartado com aviso no log. Sem teto, quem forja IPs encheria a
    memória; com cota por tipo, uma enxurrada de cadastros não barra o "esqueci a senha" de
    ninguém. No deploy, a API espera até 5 s pelas tarefas pendentes antes de encerrar;
  - **toda resposta da API sai com `Cache-Control: no-store`**, inclusive erros do CORS e do JSON
    (o middleware vem logo depois do `helmet`). Quem precisa de outro valor troca na própria rota (a
    foto de perfil continua `private, no-cache`, DEC-061).
- **Motivo:** a revisão de segurança (DEC-071) mostrou que o texto já era igual (DEC-025), mas o
  tempo não: com conta, a API esperava o banco e o Resend; sem conta, respondia na hora. Medindo o
  tempo, dava para descobrir quem usa o Faísca, um app de terapia. Responder antes do trabalho
  deixa o tempo igual sem atrasar todo mundo; um tempo mínimo fixo deixaria tudo mais lento e
  ainda vazaria quando o Resend demorasse. O `no-store` padrão evita que registros de terapia
  fiquem guardados no aparelho ou em proxies por esquecimento numa rota nova.
- **Limite conhecido:** se a API reiniciar (deploy) no instante entre a resposta e o envio, o
  e-mail não sai; a pessoa pede de novo. Dentro de um mesmo tipo a cota é dividida: quem tem
  muitos IPs pode lotar a fila de "esqueci a senha" e o pedido de outra pessoa naquele momento é
  descartado (ela vê a resposta neutra e pede de novo depois); juntar pedidos iguais por e-mail
  fica para quando houver sinal de abuso.

## DEC-074 — Teto de fotos por conta e convite sem o nome no assunto
- **Decisão:**
  - além das 10 por ação (DEC-064), **cada conta guarda até 300 fotos**, somando todas as ações. Acima
    disso, o envio recebe 409 `ACCOUNT_PHOTO_LIMIT` com a orientação de remover uma foto de alguma
    ação que ainda esteja no prazo. O limite é conferido antes de tratar a imagem e de novo na transação,
    com a conta e depois a ação travadas (sempre nessa ordem), para dois envios juntos não passarem;
  - o assunto do e-mail de convite passa a ser fixo: **"Você recebeu um convite para o Faísca"**. O
    nome de quem convida continua no corpo, escapado, com o aviso "se não conhece quem enviou, pode
    ignorar".
- **Motivo:** a revisão de segurança (DEC-071) apontou que o teto por ação não segurava quem cria
  ações sem fim: com até 20 MB enviados por foto, uma conta podia encher o Postgres do Railway e
  derrubar o app para todos. 300 são 30 ações cheias, muito acima do uso real, e o usuário
  escolheu esse número. O nome é escrito livremente no cadastro, então no assunto ele virava um
  meio de mandar phishing com o domínio do Faísca (ex.: um "nome" que imita um banco).
- **Limite conhecido:** fotos de ações com o prazo já fechado não podem ser apagadas (DEC-064), então
  quem chegar ao teto só libera espaço nas ações ainda no prazo. Enviando várias fotos de uma vez
  no limite, a tela repete o aviso para cada uma (mostrar uma vez só fica para um PR do front). Rever o número se alguém chegar
  perto em uso real.

## DEC-075 — Cópia de segurança diária, criptografada e fora do Railway
- **Decisão:**
  - o Faísca passa a ter **cópia de segurança do banco** (substitui o "sem backup" da DEC-038). Um
    serviço próprio no Railway (`backup/`, Postgres 18) faz o `pg_dump` pela **rede privada**: o
    banco continua fechado para a internet. Ele confere se a cópia abre,
    **criptografa com `age`** antes de sair e envia para o **Cloudflare R2**, fora do Railway;
  - a cópia é feita pelo **`faisca_backup`**, que só tem `SELECT` no schema `public`, inclusive nas
    tabelas futuras (`ALTER DEFAULT PRIVILEGES`). O papel `pg_read_all_data` foi descartado porque
    também lê o `pg_authid`, onde ficam os hashes das senhas. O `faisca_app` e o `faisca_migrator`
    não mudam (regra 6). A conexão vem das variáveis `PG*` do libpq, sem senha na linha de comando;
  - em texto claro, a cópia **nunca toca o disco**: ela sai do `pg_dump` direto para o `age`, e uma
    cópia do fluxo passa inteira por um `pg_restore` que não grava nada. O log registra o SHA-256,
    que é conferido antes de restaurar. A chave pública precisa ser uma só, senão o script para;
  - a **chave pública** fica no repositório (`backup/age-recipient.txt`). A **chave privada** fica só
    com o autor, no gerenciador de senhas e em papel. Nunca vai para o Railway, o GitHub ou uma conversa;
  - **retenção:** 7 cópias diárias (`daily/`, 7 dias) e 4 semanais, as de domingo (`weekly/`, 28
    dias). Quem apaga as antigas são as regras de expiração do R2. Por até um dia, até a expiração
    rodar, pode haver uma a mais. Uma **trava de retenção** do R2 impede apagar ou sobrescrever uma
    cópia antes do prazo, mesmo com a chave de envio (6 e 27 dias, um a menos que a expiração);
  - o CI (`backup-ci.yml`) testa o ciclo inteiro com dados fictícios: cópia pelo usuário só de
    leitura, criptografia com uma chave descartável, cópia que não abre sem a chave e restauração
    num banco vazio;
  - **ordem de entrada:** a cópia **diária** (o `cronSchedule`) só entra junto com o **aviso de
    privacidade novo, em versão nova e com novo aceite** (DEC-036). A mudança é material: dado de
    saúde passa a sair do Railway e a ficar guardado depois da exclusão. Até lá, o serviço roda com
    `BACKUP_TEST_ONLY=1`, que só grava na pasta `test/`, **sem trava**. A cópia de teste é apagada à
    mão logo depois do teste de restauração (e expira em 1 dia), para o aviso atual, que diz "não
    guardamos cópias de segurança", seguir verdadeiro na prática. Sem cron, **cada deploy** do
    serviço roda o script uma vez;
  - a restauração é testada à mão, uma vez por mês, num contêiner descartável, porque precisa da
    chave privada.
- **Motivo:** com o cadastro aberto e uso real, um volume corrompido, um erro de migration ou um
  incidente como o do Railway em out/2026 (DEC-062) apagaria registros de terapia para sempre. O
  backup do Railway só existe no plano Pro (~US$ 20/mês), enquanto o R2 tem 10 GB grátis e não cobra
  para baixar uma cópia. Rodar no GitHub Actions obrigaria a deixar o banco aberto na internet.
  Criptografar antes de sair faz uma cópia vazada ser inútil sem a chave. A preocupação da DEC-038
  (dados de saúde fora do controle do app) fica atendida porque nada sai do Railway em texto claro.
- **Limite conhecido:** quem exclui a conta continua nas cópias **por até 5 semanas**, até elas
  expirarem. O mesmo vale para uma foto removida da Ação. O aviso de privacidade novo precisa dizer
  as duas coisas. O "sem backup" citado nos limites da DEC-064 e da DEC-065 deixa de valer com esta
  decisão. Se a chave privada se perder, as cópias
  ficam inúteis. A chave de envio do R2 também consegue ler, mas sem a chave privada o que ela lê não
  serve para nada. A restauração em produção (banco novo) está descrita, mas não foi ensaiada.

## DEC-076 — Ajustes de acessibilidade (API)
- **Decisão:**
  - cinco ajustes de acessibilidade na conta (`User`, booleanos, desligados por padrão; issue #87):
    **`directLanguage`** (Linguagem direta), **`oneThingAtATime`** (Uma coisa por vez),
    **`comfortableReading`** (Leitura confortável), **`noTimePressure`** (Sem pressão de tempo) e
    **`reducedMotion`** (Menos movimento);
  - ficam **na conta** (e não só no aparelho), para valerem no celular e no computador, e são
    **abertos a todos** (paciente e terapeuta), sem precisar informar condição de saúde;
  - vêm agrupados em `accessibility` no `GET /auth/me` (para o app aplicá-los logo ao abrir) e no
    `GET /profile`, e mudam pelo `PATCH /profile` (`{ accessibility: { ... } }`, sempre da própria
    conta). O `PATCH /profile` continua aceitando só os campos enviados (nome completo, paleta e/ou
    qualquer subconjunto dos cinco ajustes); objeto `accessibility` vazio é 400;
  - **sem nova versão do aviso de privacidade**: são preferências de interface da própria conta, como
    a paleta (DEC-063), e não dados de saúde; a terapeuta não vê os ajustes do paciente. A pergunta
    sobre neurodivergência e as condições de saúde entram na etapa do Perfil de saúde, com aceite
    próprio.
- **Motivo:** o "efeito rampa" e o fato de muitos adultos usarem os ajustes sem diagnóstico fechado:
  qualquer pessoa (inclusive a terapeuta) pode ligar um ajuste quando quiser, sem precisar declarar
  um diagnóstico. Subir a API antes das telas segue a DEC-056.
- **Limite conhecido:** os efeitos visuais e de formulário de cada ajuste entram no PR das telas da
  seção Acessibilidade.

## DEC-077 — Lista de contas excluídas, para a restauração não trazer ninguém de volta
- **Decisão:**
  - ao excluir a conta, o id dela entra na tabela **`DeletedAccount`**, na mesma transação. Só o id
    (um UUID aleatório) e a data: sem nome, sem e-mail e sem relação com nenhum outro dado;
  - a lista fica **35 dias**, o prazo das cópias de segurança (DEC-075). A API apaga o que passou do
    prazo ao subir e uma vez por dia (`setInterval`, sem `node-cron`: é o único job e é idempotente);
  - ao restaurar uma cópia, as contas excluídas depois dela são apagadas de novo
    (`docs/DEPLOY.md`, "Restaurar em produção"). Se o banco atual ainda abre, a lista vem dele; se
    ele sumiu, vem do log `Conta excluída`, que já registrava o `userId`;
  - o aviso de privacidade pode, então, prometer que uma conta excluída não volta com uma
    restauração.
- **Motivo:** uma cópia de segurança é uma foto do passado. Restaurar uma cópia de segunda depois de
  alguém excluir a conta na terça traria a conta de volta, com os registros de saúde, contra o que
  o aviso e a LGPD prometem. Fora das cópias de segurança, o id não identifica ninguém, e a lista
  some depois delas (35 dias contra 28 da cópia semanal mais antiga). Ainda não há cópia guardada
  de antes desta lista: as diárias só começam com o aviso novo (DEC-075).
- **Limite conhecido:** se o banco sumir inteiro, a lista depende do log do Railway, que no plano
  Hobby guarda poucos dias: uma restauração feita muito depois do desastre pode não achar todas as
  exclusões. O log só serve enquanto o `userId` não for mascarado (comentário em
  `auth.service.ts`). A restauração em produção continua não ensaiada.

## DEC-078 — Aviso de privacidade versão 7: cópias de segurança e cópia diária ligada
- **Decisão:**
  - o aviso de privacidade passa à **versão 7** (`2026-10.7`, "versão 7, de outubro de 2026"), que conta
    as cópias de segurança da DEC-075. **Como protegemos:** uma cópia por dia, criptografada antes de
    sair do servidor, que só quem cuida do Faísca consegue abrir e que só é usada num problema grave.
    **Onde ficam:** no Cloudflare R2, fora do Brasil. **Por quanto tempo:** a exclusão apaga do app na
    hora; as cópias expiram em até 5 semanas e, até lá, não são abertas; se uma cópia for usada, o que
    já tinha sido excluído é apagado de novo (DEC-077); uma foto removida da Ação segue o mesmo prazo.
    Sai o "não guardamos cópias de segurança";
  - **sem área nova:** a versão não traz dado novo, muda onde e por quanto tempo os dados ficam. Por
    isso não bloqueia nenhuma área (`PRIVACY_AREAS` não muda), mas pede o aceite de novo, como a
    DEC-075 previa. Como a faixa de antes (DEC-043) só citava áreas bloqueadas e não apareceria, quem
    está com o aviso desatualizado e sem área faltando vê no topo de Meus registros e de Meus
    pacientes a faixa **"O aviso de privacidade mudou"**, com o resumo, o link "Ver o que mudou", a
    caixa desmarcada "Li e concordo" e o botão "Aceitar". Ela some depois do aceite;
  - o **e-mail de conta excluída** e a **janela de excluir conta** contam que as cópias expiram em até
    5 semanas. Para o paciente com vínculo ativo, a janela lembra que dá para só dar um tempo:
    desfazer o vínculo em Conta e voltar quando quiser, com os registros guardados (sem vínculo, a
    frase não aparece);
  - **card de Novidades** `2026-10-copias-seguranca`, para todos, com link para o aviso;
  - a **cópia diária** entra no ar: `"cronSchedule": "0 6 * * *"` (3h em São Paulo) no
    `backup/railway.json`. Depois do merge, com o aviso no ar, a variável `BACKUP_TEST_ONLY` é apagada
    no Railway (roteiro no DEPLOY). Até isso acontecer, o cron grava só em `test/`, que expira em 1 dia;
  - o roteiro do backup no DEPLOY ganha os tropeços da primeira configuração: o serviço do banco se
    chama `faisca`, a `}` a mais no `PGHOST`, o `R2_ENDPOINT` sem bucket, a chave privada com o
    prefixo `AGE-SECRET-KEY-` e o nome com a pasta na frente no download do R2.
- **Motivo:** a DEC-075 condicionou a cópia diária a um aviso novo com novo aceite, porque dado de
  saúde passa a sair do Railway e a ficar guardado depois da exclusão. Bloquear o app inteiro por uma
  mudança sem dado novo seria desproporcional; uma faixa com aceite explícito informa e registra o
  consentimento sem atrapalhar o uso. Lembrar o desvínculo na hora de excluir evita que alguém apague
  tudo quando só queria uma pausa.
- **Limite conhecido:** quem não aceitar a versão 7 continua usando o app, e os dados dessa pessoa
  também entram nas cópias, porque a cópia é do banco inteiro. O aceite aqui registra que a pessoa foi
  informada; quem não concordar pode excluir a conta, e as cópias expiram em até 5 semanas. A faixa
  fica em Meus registros e Meus pacientes, e não em Conta nem nas páginas de formulário.

## DEC-079 — Mural de avisos da terapeuta (API)
- **Decisão:**
  - a terapeuta publica **avisos** para todos os pacientes com vínculo ativo de uma vez. É de **mão
    única**: sem comentários, sem interação entre pacientes e sem lista de quem recebe. A ideia
    inicial era um feed em que os pacientes também postassem e comentassem. Essa parte foi recusada
    (ver o motivo);
  - é a **terceira exceção da regra 1** do AGENTS.md ("terapeuta: só GET"), depois do vínculo
    (DEC-031) e do "Lido" (DEC-057). Ela grava **só o próprio aviso**, nunca dado de paciente. As
    escritas ficam num prefixo próprio, `POST`/`PATCH`/`DELETE /therapist/notices`, com a cadeia
    sessão → perfil de terapeuta, sem vínculo (o aviso não é sobre um paciente).
    `/therapist/patients/...` continua com o `onlyReads` antes de tudo. `GET /therapist/notices` lista
    os dela. Aviso de outra terapeuta → 403; que não existe → 404;
  - `TherapistNotice`: `therapistId`, `body` (1 a 2000 caracteres, CHECK na migration), `createdAt` e
    `updatedAt`; some com a conta dela. Limite de **10 publicações por hora**;
  - o paciente (`GET /notices`) vê **todos** os avisos da terapeuta com vínculo ativo, **inclusive os
    de antes do vínculo**, do mais novo para o mais antigo, com `seen` e `unseenCount`. Sem vínculo,
    lista vazia. `PUT /notices/seen` com `{ ids }` (até 100) grava o "já vi" em `NoticeSeen`. Um id de
    outra terapeuta recusa o pedido inteiro (403), como no "Lido";
  - o "já vi" é **só do paciente**: a terapeuta **não vê quem leu**. Um aviso **editado não volta a
    ser "Novo"** (só mostra que foi editado), para uma correção de digitação não virar ruído;
  - **sem notificação** nesta etapa: push e e-mail (#32) ainda não existem. Quando entrarem, o texto
    é neutro e sem a palavra "psicóloga", porque a tela bloqueada revelaria que a pessoa faz terapia;
  - o **aviso de privacidade** cita o mural no PR das telas, **sem versão nova**, como o "Lido" e a
    foto do perfil (DEC-058, DEC-069): o aviso é conteúdo da terapeuta, e não dado de saúde do
    paciente; o "já vi" fica só com ele. A v7 tinha acabado de pedir um aceite a todos;
  - logs só com ids (regra 7); `body` entrou no `SENSITIVE_KEYS`.
- **Motivo:** a terapeuta precisava avisar todos de uma vez (férias, feriados) sem mandar mensagem
  um a um. O feed entre pacientes foi recusado mesmo como opcional: estar nele já revela quem é
  paciente de quem, prints tiram o texto do app, uma postagem de crise ou um conselho errado chega a
  quem leu, e a psicóloga passaria a responder por um espaço de grupo sem enquadre nem mediação.
  Esconder quem leu evita a pressão do "ela vai ver que eu não li", pelo mesmo motivo da DEC-057.
- **Limite conhecido:** a lista do paciente traz todos os avisos, sem paginação; com centenas de
  avisos, valeria paginar. O limite por hora fica na memória da instância, como os outros.

## DEC-080 — Mural de avisos (telas)
- **Decisão:**
  - **terapeuta:** página **`/mural`**, com atalho num cartão em Meus pacientes ("Abrir o mural").
    No topo, o que os pacientes veem e o que ela não vê. Formulário "Novo aviso" com contador perto
    dos 2000 caracteres. A lista "Publicados" mostra a data, "editado em…" e os botões **Editar**
    (janela) e **Apagar** (confirmação: "Ele some para todos os seus pacientes"). Depois de salvar,
    o aviso de status e o foco vão para a lista. O limite por hora aparece como "Você publicou vários
    avisos seguidos. Tente de novo daqui a pouco.";
  - **paciente:** cartão **"Avisos de <nome>"** em Meus registros, abaixo do aviso de novo vínculo,
    **só quando há aviso**. Mostra o mais recente em até 3 linhas, com o selo "Novo", e o botão "Ver
    avisos". Página **`/avisos`** com todos, do mais novo para o mais antigo;
  - o selo é **"Novo", sem número**, para não virar cobrança. Ao abrir `/avisos`, os não vistos são
    marcados na API, mas a lista em memória não muda: o selo **continua durante a visita** e some na
    próxima vez que a lista carregar;
  - os textos usam **o nome de quem acompanha**, e não "sua psicóloga" (#101). Sem vínculo, o texto é
    neutro;
  - o aviso de privacidade cita o mural em "O que guardamos" e em "Quem vê", **sem versão nova**
    (DEC-079);
  - card de Novidades `2026-10-mural`, para todos;
  - no menu de quem tem os dois perfis, "Meus registros" fica marcado em `/avisos` e "Meus pacientes"
    no `/mural`.
- **Motivo:** a página própria não polui a lista de pacientes e dá espaço para ler e editar. O
  cartão só com aviso não ocupa a tela de quem não tem vínculo. O selo que fica durante a visita
  deixa a pessoa saber qual aviso é o novo; se sumisse ao abrir, ela não veria.
- **Limite conhecido:** sem notificação até a #32. Quem não abre o app não fica sabendo do aviso.

## DEC-081 — "Sobre mim" do paciente (API)
- **Decisão:**
  - tabela `PatientAbout`, **uma por paciente**, com três campos opcionais de texto livre:
    `aboutMe` ("Sobre mim"), `goals` ("O que eu gostaria de trabalhar") e `habits` ("Hábitos que
    quero deixar, ou já deixei"). Até **2000 caracteres** cada, no Zod e num CHECK no banco, que
    também exige ao menos um campo preenchido. **Salvar tudo vazio apaga** o registro, em vez de
    guardar uma linha vazia;
  - rotas do paciente `GET`/`PUT /about-me`, sempre da própria conta (o PUT manda os três campos, sem
    campo a mais); leitura da terapeuta em `GET /therapist/patients/:patientId/about-me`, dentro da
    cadeia de vínculo ativo, **só leitura** (regra 1 sem exceção nova);
  - entra no **"Para ler"** (DEC-057): a marca de leitura ganha `aboutId` (o CHECK de "um registro
    por marca" passa a contar quatro colunas) e o tipo `ABOUT_ME`; mudou depois de lido, volta como
    atualizado; o paciente apagar tudo apaga a marca junto. A resposta do "Para ler" ganha
    `aboutMe` e `counts.aboutMe`, nulos sem o aceite;
  - **área nova no aviso de privacidade** (`aboutMe`, versão `2026-11`), com aceite próprio, para
    paciente e terapeuta. A API **conhece** a versão; a atual continua a `2026-10.7` até o PR das
    telas trazer o texto do aviso (como na DEC-064/065);
  - os três campos entram no `redact` dos logs (regra 7): é texto de saúde;
  - as sugestões de "O que eu gostaria de trabalhar" ficam no front e **inserem texto editável**: a
    API guarda só o texto, nunca um rótulo;
  - sem IA nesta etapa: o "Fio do histórico" com IA é a etapa B (#108), depois da conversa com a
    psicóloga.
- **Motivo:** o pedido do usuário (31/10/2026): o paciente contar mais sobre si e sobre o que quer
  trabalhar, para a psicóloga ter esse contexto ao ler os registros. Sem diagnóstico nem rótulo
  clínico, por escolha do usuário.
- **Limite conhecido:** o "Sobre mim" não tem histórico de versões: a terapeuta vê só o texto atual.

## DEC-082 — "Sobre mim" (telas) e aviso de privacidade versão 8
- **Decisão:**
  - em **Conta**, só para quem é paciente, a seção **"Sobre mim"**: *"Se quiser, conte um pouco sobre
    você. Tudo é opcional, e a sua psicóloga lê o que você escrever aqui."*, com os três campos
    (contador perto de 2000 caracteres) e o botão "Salvar". Nada de barra de "perfil completo";
  - em "O que eu gostaria de trabalhar", **sugestões de tocar** (Ansiedade, Tristeza ou desânimo,
    Autoestima, Relacionamentos, Socializar, Trabalho ou estudos, Sono, Rotina e organização, Lidar
    com a raiva, Luto). Tocar insere o texto no campo, que continua editável; a sugestão já escrita
    some da lista;
  - na **página do paciente**, para a terapeuta, o cartão **"Sobre a Paula"**: só os campos
    preenchidos, "Atualizado em dd/mm" e o "Marcar como lido" dela. Sem o aceite, uma linha curta e
    o botão "Ler e aceitar", que abre o pedido numa janela (a página pode já ter o pedido grande
    numa aba). O "Sobre mim" também entra na visão **"Para ler"**, pelo dia em que mudou;
  - o **aviso de privacidade** passa à **versão 8** (`2026-11` vira a atual): cita o "Sobre mim" em
    "O que guardamos" e em "Quem vê", com os pedidos de aceite próprios para paciente e terapeuta;
  - **card de Novidades** `2026-11-sobre-mim`, **só para pacientes**: as novidades ganham o público
    `PACIENTE`, e uma novidade só de paciente não esconde da terapeuta a anterior que ela não viu.
- **Motivo:** fechar a etapa A do "Sobre mim" com a API já no ar (DEC-081, DEC-056), trocando a
  versão do aviso no mesmo PR que mostra o texto. Textos aprovados pelo usuário.
- **Limite conhecido:** os textos dizem "a sua psicóloga"; a revisão do feminino em todo o app é a #101.

## DEC-083 — Total "para ler" em Meus pacientes
- **Decisão:**
  - no topo de **Meus pacientes**, um card com o total de todos os pacientes: **"12 registros para
    ler"** e, embaixo, **"de 2 pacientes"** (no singular, "1 registro" e "1 paciente"). Só aparece
    quando há algo para ler; tudo lido, some, sem "parabéns" nem cor de alerta (DEC-058). Sem link:
    os números de cada um ficam na lista logo abaixo;
  - na lista, quem tem algo para ler **sobe**, do maior para o menor número; empates e quem não tem
    nada seguem a ordem de antes;
  - só no front: soma o `unreadCount` que a lista já traz (DEC-057), sem rota nova.
- **Motivo:** um registro importante de um ciclo passado só era visto ao abrir o paciente certo.
  Enquanto não há notificação para a terapeuta (os resumos do dia da consulta e semanal, na #82,
  dependem da #32), o total na tela inicial dela mostra que há algo pendente. Pedido do usuário.
- **Limite conhecido:** o total só conta as áreas com aceite (como o `unreadCount`), e só aparece
  quando ela abre o app.

## DEC-084 — Revisor de segurança obrigatório nos PRs sensíveis
- **Decisão:** o `revisor-seguranca` (DEC-071), no modo diff, passa a ser **exigido pelo
  CLAUDE.md** antes de abrir PR que toque em login, sessão, senha, verificação em duas etapas,
  passkey, vínculo, envio de arquivo, cabeçalhos de segurança (CSP, CORS, cookies), criptografia ou
  dependências, como já são o `revisor-regras` e o `revisor-telas`. O veredito vai no relatório
  e no PR. Achado sério se corrige antes do PR; o resto vira issue, combinado com o usuário. A
  skill `finalizar-mudanca` segue a mesma lista.
- **Motivo:** os registros são dado de saúde e identificam a pessoa, e as próximas etapas de
  segurança (#134 a #138) mexem justamente em login, sessão e criptografia. Antes, o revisor era
  só uma recomendação da skill, e podia ficar de fora. Pedido do usuário.
- **Limite conhecido:** continua sendo leitura do código, sem atacar o app em execução (o ZAP no CI
  é a #116), e depende de o agente seguir o CLAUDE.md; não há check no CI que o exija.

## DEC-085 — "Sair de todos os aparelhos" e "Trocar senha" (API)
- **Decisão:**
  - `POST /auth/logout-all`, com sessão: confere a **senha** (escolha do usuário) e sobe o
    `sessionVersion` da própria conta (DEC-025), o que derruba **todas** as sessões abertas,
    inclusive a de quem pediu; apaga o cookie e responde 204. O corpo só aceita `password`: um id
    a mais é 400, e a conta é sempre a da sessão. Senha errada é 400 `INVALID_PASSWORD` e não
    derruba nada;
  - os limites de erros de senha passam a valer para "Excluir conta", "Sair de todos" e "Trocar
    senha" **juntos** (trocar de rota não dá tentativas novas para adivinhar a senha com uma
    sessão aberta): **10 a cada 15 min por sessão** e um teto de **30 por conta**. Por sessão, e não só por conta, para
    quem roubou uma sessão não travar, errando de propósito, o "Sair de todos" da dona (achado do
    `revisor-seguranca`);
  - para isso, o JWT ganha um **id de sessão** (`sid`, aleatório), criado no login e mantido nas
    renovações diárias: um cookie roubado, com todas as renovações dele, conta como uma sessão só, e
    dois logins no mesmo segundo não dividem o contador. Tokens de antes desta decisão, sem `sid`,
    usam o `iat` original no lugar, que também segue nas renovações: ninguém sai da conta no deploy;
  - `POST /auth/change-password`, com sessão: `{ currentPassword, newPassword }`, a nova com a
    política do cadastro (8 caracteres a 72 bytes). Atual errada é 400 `INVALID_PASSWORD`; nova
    igual à atual, 400 `SAME_PASSWORD`. Grava a nova e sobe o `sessionVersion`: os **outros**
    aparelhos saem, e **este continua** (escolha do usuário), com um cookie novo da mesma sessão.
    Manda um **e-mail neutro, sem link** ("se não foi você, use Esqueci a senha"), para quem teve a
    senha trocada por outra pessoa ficar sabendo, sem um link que sirva de isca. Os links de
    "Esqueci a senha" ainda abertos deixam de valer na troca, e, se o `requireAuth` renovou o
    cookie no mesmo pedido, só o cookie novo vai na resposta (achados do `revisor-seguranca`);
  - log só com o id da conta (regra 7); `currentPassword` e `newPassword` entram na lista de
    campos ocultos do logger. Sem migration: o `sessionVersion` já existia.
- **Motivo:** fecha o limite conhecido da DEC-025 (um JWT copiado, ou outro aparelho logado,
  continuava valendo por até 30 dias depois do "Sair"). Pedir a senha impede que alguém com o
  celular desbloqueado expulse a dona da conta dos outros aparelhos sem saber a senha. API antes
  das telas (DEC-056). Antes, trocar a senha só era possível pelo "Esqueci a senha", por e-mail.
- **Limite conhecido:** não há lista de aparelhos conectados (o JWT não fica guardado no banco);
  quando a #32 (push) existir, "Sair de todos" também deve apagar as inscrições de push dos outros
  aparelhos. Um pedido do outro aparelho que já passou pelo `requireAuth` antes da troca termina
  com a sessão antiga (janela de milissegundos, própria do JWT com versão). Tokens sem `sid`
  emitidos antes do deploy seguem com um contador por renovação até vencerem (até 30 dias); o
  usuário preferiu não obrigar todos a entrar de novo.

## DEC-086 — Seção "Segurança" em Conta (telas)
- **Decisão:**
  - em **Conta**, para todos os perfis, a seção **"Segurança"**, antes de "Excluir conta". É nela
    que entram depois a verificação em duas etapas (#134) e a trava do app (#137);
  - **"Trocar senha"**: "Senha atual" e "Senha nova" (pelo menos 8 caracteres), com o aviso "Ao
    trocar, os outros aparelhos saem da conta. Este continua conectado." Senha atual errada e senha
    nova igual à atual aparecem no campo certo; deu certo, os campos se limpam e aparece "Pronto,
    senha trocada.";
  - **"Sair de todos os aparelhos"**: um texto curto e o botão, que abre uma janela pedindo a
    senha: "Todos os aparelhos, inclusive este, vão pedir o e-mail e a senha de novo. Seus
    registros continuam guardados." Depois, a tela de entrar mostra "Pronto, você saiu de todos os
    aparelhos. Entre de novo para continuar.", como o aviso de conta excluída;
  - o **"Sair" do topo** continua só para este aparelho (escolha do usuário): perguntar a cada saída
    atrapalharia o uso de todo dia.
- **Motivo:** telas da DEC-085, com a API já no ar (DEC-056). Textos aprovados pelo usuário. A
  janela de "Sair de todos" sugeria o "Esqueci a senha" para quem acha que alguém sabe a senha;
  com a "Trocar senha" na mesma seção, ela aponta para a "Trocar senha".
- **Limite conhecido:** sem lista dos aparelhos conectados (DEC-085).

## DEC-087 — Seção "Acessibilidade" em Conta e efeito dos 5 ajustes nas telas
- **Decisão:**
  - em **Conta**, abaixo de "Seu perfil" e para todos os perfis (paciente e terapeuta), a seção
    **"Acessibilidade"** (issue #87, com a API da DEC-076 já no ar): cinco caixas de seleção
    independentes, desligadas por padrão, e o botão **"Salvar acessibilidade"** (`PATCH /profile` com
    `{ accessibility }`);
  - **Leitura confortável** (`comfortableReading`) e **Menos movimento** (`reducedMotion`) têm
    **prévia na hora** em Conta (como a paleta na DEC-068) e só ficam gravados no aparelho e na conta
    ao salvar; sair de Conta sem salvar volta aos ajustes da conta. Os dois ficam em
    `data-comfortable-reading="true"` e `data-reduced-motion="true"` no `<html>` e no `localStorage`
    (`faisca:comfortable-reading` e `faisca:reduced-motion`), lidos pelo `theme-init.js` antes do
    React para o app abrir já com a fonte e sem animação;
  - efeito de cada ajuste nas telas (`useAccessibility()`):
    - **Linguagem direta (`directLanguage`):** troca expressões figuradas por textos literais e
      objetivos ("Conta como foi?" → "Avaliar atividade" / "Avaliar ação"; "Tudo bem, quer contar o
      que aconteceu?" e "Tudo bem, não deu desta vez" → "Registrar que não realizou"; "Não deu desta
      vez" → "Não realizada"; "O que passou pela sua cabeça na hora?" → "O que você pensou naquele
      momento?"; "quanto pesa cada emoção agora?" → "qual é a intensidade de cada emoção agora?";
      "Quando algo mexer com você…" → "Quando uma situação causar emoção ou pensamento forte…"). A
      regra de tom no `frontend/CLAUDE.md` e no `revisor-telas` passa a cobrir os dois modos;
    - **Uma coisa por vez (`oneThingAtATime`):** divide em passos curtos, com "Passo X de N",
      "‹ Anterior" e "Próximo ›" (validando o passo atual antes de avançar), os três formulários em
      página própria: **Pensamentos** (5 passos: dia e situação; pensamento e crença; emoções;
      comportamento e consequência; explicação alternativa e salvar), **Tensão** (3 passos: dia, hora
      e situação; tensão e vontade de vocalizar; o que fez, o que aconteceu depois e salvar) e
      **Ação** (2 passos em "Vou fazer", ou 3 em "Já fiz": modo e tipo; ação, dia e expectativa; e,
      em "Já fiz", prazer, realização e observação). As janelas curtas (`Dialog`) continuam numa tela
      só;
    - **Leitura confortável (`comfortableReading`):** aumenta a fonte base (`112.5%` no `:root`) e o
      espaçamento entre linhas (`1.75`), letras (`0.02em`) e palavras (`0.08em`);
    - **Sem pressão de tempo (`noTimePressure`):** esconde a contagem de dias para a consulta no
      cabeçalho do ciclo ("Sua consulta é daqui a N dias"), a distância em dias nas consultas ("em N
      dias" / "há N dias", para paciente e terapeuta) e o texto de prazo para adicionar explicação
      alternativa e fotos da Ação ("até…");
    - **Menos movimento (`reducedMotion`):** desliga animações e transições no CSS e nos gráficos
      (`ScoreChart` e `TensionChart`), mesmo sem `prefers-reduced-motion` ligado no aparelho;
  - o aviso de privacidade passa a citar os ajustes de acessibilidade na conta e no aparelho, **sem
    versão nova** (DEC-076).
- **Motivo:** fechar a Parte 1b da #87 com a API já no ar (DEC-076, DEC-056). Aplicar leitura
  confortável e menos movimento no `theme-init.js` evita um salto de fonte ou animação no primeiro
  quadro. Validar cada passo antes de avançar em "Uma coisa por vez" evita que a pessoa chegue ao fim
  e descubra um erro num passo que já saiu da tela.
- **Limite conhecido:** "Linguagem direta" cobre os botões, títulos de janela, dicas e estados vazios
  com linguagem figurada nas áreas principais; textos que já eram diretos continuam iguais nos dois
  modos. As condições de saúde, remédios e contatos de emergência ficam para a Parte 2 da #87.

## DEC-088 — Sessão terminada em outro aparelho: o app percebe e avisa
- **Decisão:**
  - enquanto alguém está logado, o app (`SessionWatcher`, dentro do `RequireAuth`), a cada **401 da
    API**, confirma a sessão em `GET /auth/me`. Se ela acabou mesmo, apaga da memória os dados da
    conta (consultas e envios em andamento) e leva para entrar, guardando a tela de volta
    (`?next=`), com o aviso **"Sua sessão terminou. Entre de novo para continuar."**, que recebe o
    foco (a pessoa não pediu para sair). A confirmação evita que um pedido que saiu com o cookie de
    antes de uma troca de senha neste aparelho derrube a sessão nova;
  - o app também **confere a sessão** (`GET /auth/me`) ao **voltar para a tela** (aba ou PWA de novo
    visível) e ao **trocar de tela**, no máximo uma vez a cada 15 s: a tela nova pode vir da memória,
    sem nenhuma ida à API;
  - o aviso vai no state da navegação, como os de conta excluída e de "Sair de todos"; a marca é
    apagada ao mostrar o aviso e ao entrar de novo. Uma resposta atrasada da conferência não põe de
    volta uma conta que já saiu (achados do `revisor-seguranca`).
- **Motivo:** no teste do usuário, depois de "Sair de todos" no computador, o celular continuou
  mostrando a tela e só pedia para entrar ao tentar uma ação, sem explicar por quê. O servidor já
  barrava tudo (DEC-085); faltava o aparelho perceber e limpar a tela. Pedido do usuário.
- **Limite conhecido:** com o app fechado ou parado na mesma tela, o aparelho só percebe na próxima
  ida à API, na volta para o app ou na troca de tela; aviso instantâneo dependeria de push (#32) ou
  de uma conexão aberta.

## DEC-089 — Lembretes do paciente: canal único, horário de silêncio, pausa e Web Push nativo (API)
- **Decisão:**
  - implementa a API e o agendador da etapa de lembretes do paciente (issue #32, com as decisões de
    canal único, queda automática para e-mail e horário de silêncio da #82), substituindo o desenho
    inicial de canal por tipo da DEC-004 e o pacote `node-cron` da DEC-006;
  - **`ReminderSettings`** (uma por conta, `onDelete: Cascade`): `channel` (`EMAIL | PUSH`, padrão
    `EMAIL`), `morningEnabled` (`false`, padrão `08:00`), `eveningEnabled` (`false`, padrão `20:00`),
    `quietHoursEnabled` (`true`, padrão `22:00` às `07:00`), `pausedUntil` (`DATE` opcional, de hoje
    até 365 dias à frente) e `lastFallbackAt` (`TIMESTAMP`). CHECK no banco garante todos os horários
    em múltiplos de 15 minutos, sem segundos, e `quietStart <> quietEnd`;
  - **o que dispara:** **Manhã** sai quando há **Atividade `PLANEJADA`** ou **Ação `PLANEJADA`** com
    data hoje; **Noite** sai quando há **Atividade `PLANEJADA` ou `PENDENTE`** ou **Ação `PLANEJADA`**
    com data até hoje. **Horário de silêncio:** nada sai dentro de `[quietStart, quietEnd)`; lembrete
    da madrugada (`< quietEnd`) aguarda `quietEnd` do mesmo dia, e lembrete noturno (`>= quietStart`
    em janela que atravessa a meia-noite) sai em `quietEnd` da manhã seguinte, com `referenceDate` de
    ontem;
  - **`PushSubscription`** (até 10 aparelhos por conta, `onDelete: Cascade`): guarda `endpoint`
    (único), `p256dh`, `auth` e `sessionId` (o `sid` do JWT da DEC-085). Para impedir SSRF, a API só
    aceita `https://` sem porta nem credenciais nos domínios oficiais de Web Push dos navegadores
    (`fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com`),
    confere que `p256dh` é um ponto válido na curva P-256 e envia com `redirect: 'error'`. **Sem
    dependências novas no `package.json`:** VAPID (RFC 8292, ES256) e `aes128gcm` (RFC 8291) usam
    `node:crypto` + `fetch` do Node 24, e o agendador a cada 5 minutos usa `setInterval` com
    `unref()` (como na DEC-077);
  - **queda automática para e-mail:** quando `channel = PUSH`, envia para todas as inscrições da
    conta; respostas `404`/`410` apagam a inscrição expirada. Se não houver inscrição ou nenhuma
    entregar, o lembrete sai por **E-mail** (com aviso de que a notificação no aparelho falhou) e
    grava `lastFallbackAt`;
  - **idempotência (`NotificationLog`, DEC-006):** chave única `(userId, type, referenceDate)` criada
    antes do envio e removida só se push e e-mail falharem juntos;
  - **integração com sessão (fecha o limite da DEC-085):** `POST /auth/logout` apaga a inscrição de
    push da sessão atual; `POST /auth/change-password` apaga as inscrições das outras sessões e
    mantém a do aparelho atual; `POST /auth/logout-all` e `POST /auth/reset-password` apagam todas;
  - **rotas do paciente (`/reminders`):** `GET /reminders`, `PUT /reminders`, `POST /reminders/pause`,
    `DELETE /reminders/pause`, `POST /reminders/push-subscriptions` e
    `DELETE /reminders/push-subscriptions`, atrás de `requireAuth` + `requirePatient`. Tentar alterar
    ou remover o `endpoint` de outra pessoa retorna `403 FORBIDDEN`;
  - **regras 3 e 7:** templates fixos e neutros (`reminders.emails.ts`), com par para **Linguagem
    direta** (DEC-087), sem nunca interpolar nome de atividade, ação, nota ou observação; `endpoint`,
    `p256dh` e `auth` entram no `SENSITIVE_KEYS` do logger. `VAPID_*` opcionais quando todas estão em
    placeholder, e obrigatórias juntas quando configuradas.
- **Motivo:** a Ação passou a fazer parte da rotina planejada (DEC-051), então o lembrete precisa
  olhar Atividades e Ações. O canal único com queda para e-mail evita perder lembretes quando o
  aparelho revoga a permissão ou desinstala o PWA, sem mandar mensagens duplicadas nos dois canais.
  Usar `node:crypto` do Node 24 e `setInterval` evita trazer pacotes antigos (`web-push` e
  `node-cron`) para a árvore de produção. Subir a API antes das telas segue a DEC-056.
- **Limite conhecido:** o resumo da terapeuta e o WhatsApp ficam na #82.

## DEC-090 — Telas de lembretes em Conta, Service Worker de Web Push e card de Novidades
- **Decisão:**
  - em **Conta**, só para quem é paciente, a seção **"Lembretes"** (com atalho `#lembretes` que rola e
    leva o foco ao título):
    - **Por onde receber:** escolha de canal único (**E-mail** ou **Notificação neste aparelho**). Ao
      salvar com **Notificação neste aparelho**, o navegador pede permissão (`Notification.requestPermission`),
      inscreve o aparelho no `PushManager` com a chave VAPID pública da API e grava em
      `POST /reminders/push-subscriptions` antes do `PUT /reminders`. Se a permissão estiver negada ou o
      navegador não suportar Web Push, mostra orientação clara sem falhar em silêncio;
    - **Quando lembrar:** caixas de seleção **De manhã** (padrão `08:00`) e **À noite** (padrão
      `20:00`), cada uma com seletor de horário em intervalos de 15 minutos;
    - **Horário de silêncio:** caixa **Respeitar horário de silêncio** (padrão `22:00` às `07:00`) com
      seletores de início e fim, validando que os dois horários são diferentes;
    - **Pausar lembretes:** cartão no topo da seção com botão **"Pausar lembretes"** (abre janela para
      escolher a data, de hoje até 1 ano à frente) e, durante a pausa, **"Retomar agora"**, mantendo o
      foco no botão que substitui o anterior;
    - **aviso de queda para e-mail:** quando `lastFallbackAt` vem preenchido, um alerta explica que a
      última notificação no aparelho não pôde ser entregue e saiu por e-mail;
    - respeita **Linguagem direta** e **Sem pressão de tempo** (esconde a contagem relativa de dias da
      pausa, DEC-087);
  - no **Service Worker** (`frontend/src/sw.ts`): listener de `push` que mostra a notificação neutra
    com ícone do PWA e valida o destino interno (`safePushUrl`), e listener de `notificationclick` que
    foca a janela aberta ou abre o caminho interno;
  - no **aviso de privacidade** (`/privacidade`): cita as preferências de lembretes e o endereço
    técnico da notificação em "O que guardamos" e "Para quê", sem versão nova nem bloqueio de área
    (preferência da própria conta, sem dado de saúde, como nas DEC-061, DEC-076 e DEC-080);
  - **card de Novidades** `2026-11-lembretes`, só para pacientes (`PACIENTE`), com atalho para
    `/conta#lembretes`.
- **Motivo:** fechar a etapa #32 com a API já publicada na `main` (DEC-089, DEC-056), mantendo os
  lembretes neutros, opcionais e sem cobrança.
- **Limite conhecido:** o resumo da terapeuta, o aviso de comunicado novo no mural e o canal de
  WhatsApp ficam na #82.

## DEC-091 — Aviso de login novo por e-mail e push (API)
- **Decisão:**
  - a cada **login com a senha certa**, depois da resposta (o login não espera o envio, e uma falha
    no envio não derruba o login), o Faísca manda:
    - um **e-mail neutro e sem link**: "Alguém entrou na sua conta do Faísca em 09/11/2026, às
      21:40 (horário de Brasília), pelo Chrome no Android. Se foi você, está tudo certo... Se não
      foi você, crie uma senha nova: abra o Faísca e toque em 'Esqueci minha senha'... A senha
      nova tira da sua conta todos os aparelhos conectados." (o nome exato do botão da tela de
      entrada; o e-mail de senha trocada, da DEC-085, passa a usar o mesmo nome);
    - um **push neutro** ("Alguém entrou na sua conta...") para as inscrições de push da conta
      (DEC-089). Como a sessão nova ainda não tem inscrição, todas são de outros aparelhos;
      inscrição vencida (404/410) é apagada;
  - **em todo login**, e não só em "aparelho novo": um cookie de aparelho conhecido guardaria mais
    um dado e deixaria passar quem roubou a senha e entrou num aparelho já usado. Na prática, login
    é raro, porque a sessão dura 30 dias e se renova sozinha (DEC-025);
  - **exceção:** só o **primeiro login de todos** não gera aviso (`User.hasLoggedIn`, migration
    `20261109130000_login_alert_first_login`), para a pessoa não receber "alguém entrou" logo
    depois de criar a conta. Quem já tinha conta confirmada entra na migration como "já entrou".
    A primeira versão ignorava todos os logins da primeira hora depois de confirmar, e um acesso
    de outra pessoa nessa hora passaria sem aviso (achado do `revisor-regras` e do
    `revisor-seguranca`);
  - **limites contra abuso** (achados do `revisor-seguranca`), em memória, como os limites de
    tentativa (DEC-025):
    - **um aviso pendente por conta** na fila de tarefas depois da resposta: logins em série numa
      conta não enchem a fila (50 por tipo) nem tiram a vez do aviso de outra pessoa. Um login que
      chega enquanto o aviso anterior está pendente fica marcado e **é avisado logo depois**, com o
      navegador e a hora dele: dois acessos quase juntos geram dois avisos, e o da pessoa não
      esconde o de quem roubou a senha. A reserva vence em 2 minutos, caso a fila tenha descartado
      a tarefa;
    - **no máximo 5 e-mails por conta a cada 24 h**, somando o aviso de acesso e o de "aviso
      desligado", para logins (ou liga/desliga) em série numa conta própria não gastarem a cota do
      Resend nem atrasarem a confirmação e o "esqueci minha senha" de outras pessoas. O **push
      sai em todo login**, porque não tem cota;
    - o "primeiro login de todos" é decidido pelo banco (`updateMany` com `hasLoggedIn: false`), e
      o aviso relê a conta na hora de enviar: dois logins juntos não pulam o aviso os dois, e quem
      acabou de desligar o aviso ou excluir a conta não recebe;
  - **"Chrome no Android"** vem de uma leitura simples do `User-Agent` na hora (`lib/device.ts`,
    sem dependência nova): só o navegador e o sistema, **sem IP e sem localização**, sem guardar
    nem logar nada (regra 7). Desconhecido, a frase é omitida;
  - **sem link**, como o e-mail de senha trocada (DEC-085): um "Não fui eu" seria a isca ideal para
    golpe;
  - **ligado por padrão**, com opção de desligar: `User.loginAlertEnabled` (migration
    `20261109120000_login_alert`, padrão `true`), `PUT /auth/login-alert` com `{ enabled }`
    (`requireAuth`, só a própria conta; campo a mais é 400), e `loginAlert` no `/auth/me`.
    Desligado, nem e-mail nem push. **Desligar manda um e-mail neutro e sem link** ("O aviso de
    novos acessos da sua conta no Faísca foi desligado. Se não foi você, crie uma senha nova em
    'Esqueci minha senha', na tela de entrada."), para quem roubou uma sessão não desligar o aviso
    em silêncio (texto aprovado pelo usuário).
- **Motivo:** se a senha vazar, a pessoa hoje só descobre se perceber algo estranho no app
  (#135). Textos e escolhas aprovados pelo usuário, que pediu também o push. API antes da tela
  (DEC-056).
- **Limite conhecido:** quem tiver acesso à caixa de e-mail e à senha pode apagar o aviso. O push
  ajuda nesse caso, se houver outro aparelho com notificação. Os limites em memória zeram a cada
  deploy e valem para uma instância só. Dois logins da mesma conta ao mesmo tempo geram um aviso
  só (o do primeiro). Entre o deploy da API e o da tela, o e-mail cita "Conta → Segurança" antes
  de a caixa existir.

## DEC-092 — Verificação em duas etapas, etapa 1: código por e-mail e app autenticador (API)
- **Decisão:**
  - **opcional para todos** por enquanto, inclusive terapeutas (#134). Dois métodos nesta etapa,
    que podem ser ligados juntos: **código por e-mail** e **app autenticador** (TOTP do RFC 6238,
    HMAC-SHA1, 6 dígitos, passos de 30 s, um passo de tolerância de cada lado, feito com o
    `node:crypto`, sem dependência nova). Face ID ou digital (passkey) é a etapa 2; a trava do
    app, a #137;
  - **ativar** (`POST /auth/2fa/setup` com a senha e o método; `POST /auth/2fa/setup/confirm` com um
    código): o e-mail manda um código; o app recebe um segredo **pendente**, cifrado, até a pessoa
    provar que funciona. No **primeiro** método ligado: **10 códigos de recuperação** (8
    caracteres sem os ambíguos, uso único, mostrados uma vez), o `sessionVersion` sobe (os outros
    aparelhos saem; este ganha um cookie novo da mesma sessão, decisão do usuário) e chega um
    e-mail neutro, sem link, "foi ligada". Ligar o **segundo** método pede, além da senha, um
    código do que já está ligado (ou de recuperação), e avisa por e-mail ("um novo jeito… foi
    ligado"): só a senha não basta para alguém pôr o próprio app na conta. O segredo pendente do
    app vence em 10 min e é apagado ao ligar o e-mail, ao trocar ou redefinir a senha e em "sair de
    todos os aparelhos"; pedir de novo um jeito já ligado responde 409 antes de gastar um código;
  - **login:** com 2FA, a senha certa **não abre a sessão**. A API responde `{ twoFactor: {
    methods, preferred, emailHint } }` e grava um cookie curto (`faisca_mfa`, JWT de 10 min com a
    conta e o desafio), que o `requireAuth` recusa, e vice-versa. O código vem por
    `POST /auth/2fa/login/email` (envia) e `POST /auth/2fa/login/verify` (`via`: EMAIL, TOTP ou
    RECOVERY). Só com o código certo a sessão abre, o cookie curto é apagado e sai o aviso de login
    novo (DEC-091). `preferred` é o último método usado. A sessão sai com o `sessionVersion` lido
    antes de consumir o desafio: se a senha mudar no meio, a sessão nova cai;
  - **desafios no banco** (`TwoFactorChallenge`, `LOGIN` ou `ACTION`): um aberto por conta e tipo,
    10 min, **5 tentativas**; o código por e-mail tem 6 dígitos, vale 10 min e uma vez, no máximo
    3 envios por desafio, com 30 s entre eles, e **6 e-mails de código por conta por hora** (em
    memória), além de limites por IP e por conta nas rotas. **10 códigos errados em 15 min**, somando
    todos os logins e IPs, travam a entrada da conta por 15 min (429) e mandam um e-mail neutro
    ("alguém acertou a senha, mas errou o código"): sem isso, abrir um login novo a cada 5
    tentativas daria chutes sem fim. Cada tentativa ocupa a vaga antes de ir ao banco (pedidos
    juntos não passam do teto), e logins juntos passam um de cada vez (trava na linha da conta), com
    um desafio aberto só. A senha nova (troca ou "Esqueci minha senha") acaba com a trava. Erros: `INVALID_CODE` (400),
    `CODE_EXPIRED` (400), `TOO_MANY_REQUESTS` (429), `TWO_FACTOR_EXPIRED` (401);
  - **segredos:** `TWO_FACTOR_SECRET` (variável nova, opcional; sem ela, o 2FA responde 503
    `TWO_FACTOR_UNAVAILABLE` e o resto funciona; quem já tem 2FA fica sem entrar até a chave voltar,
    em vez de entrar sem o código) gera, por HKDF, a chave do **AES-256-GCM** do
    segredo do app e a do **HMAC** dos códigos (por e-mail e de recuperação), que têm pouca
    entropia. O AES-GCM usa o id da conta como dado associado (um segredo copiado para outra conta
    não abre) e só aceita a tag de 16 bytes. **A chave nunca deve ser trocada** (os segredos dos
    apps e os códigos deixariam de abrir) e precisa ser diferente do `JWT_SECRET` e do
    `LINK_CODE_SECRET`. O mesmo código do app não vale duas vezes (`totpLastStep`, gravado de forma
    atômica). O campo do código nas requisições é `otp`, escondido no logger junto do segredo, do
    link do QR e dos hashes (regra 7);
  - **desligar** (`POST /auth/2fa/disable`): a senha e um código de qualquer jeito ligado (o do
    e-mail vem de `POST /auth/2fa/email-code`) ou de recuperação; apaga os dois métodos, os
    códigos e os desafios, e manda um e-mail neutro "foi desligada". **Gerar códigos novos**
    (`POST /auth/2fa/recovery-codes`) pede a senha e um código, invalida os antigos e avisa por
    e-mail;
  - **senha nova** (troca ou "Esqueci minha senha") e "sair de todos os aparelhos" fecham os
    desafios de login abertos: quem estava no meio do passo do código precisa começar de novo;
  - **"Esqueci minha senha" não desliga o 2FA**;
  - **perdeu tudo:** códigos de recuperação → o outro método → recuperação com espera de 7 dias
    (próximo PR) → processo manual com o responsável, que confere a identidade por fora do app e
    roda `npm run 2fa:disable -- <e-mail>` (DEPLOY). **Perguntas de segurança foram descartadas:**
    as respostas são fáceis de descobrir, sobretudo por quem é próximo, que num app de saúde mental
    costuma ser o maior risco; viram porta dos fundos do 2FA, guardam mais dado pessoal e o NIST
    desaconselha (decisão do usuário, depois do debate).
- **Motivo:** se a senha vazar em outro site, só ela deixa de bastar para entrar (#134). Pedido do
  usuário, que quer a aplicação "super segura" e vê a segurança também como sinal de confiança. O
  código por e-mail entrou porque o app autenticador é o método em que mais gente trava. API antes
  das telas (DEC-056).
- **Limite conhecido:** o código por e-mail vale tanto quanto a segurança da caixa de e-mail. Os
  limites em memória zeram a cada deploy. O aviso de privacidade ainda não cita os dados de
  segurança guardados (o segredo cifrado e os hashes dos códigos), que não são dado de saúde: entra
  na próxima versão do aviso. A recuperação com espera fica para o PR seguinte.

## DEC-093 — Telas da verificação em duas etapas (Conta e login)
- **Decisão:**
  - **um PR só para Conta e login:** as duas telas só funcionam juntas. Com a de Conta sozinha no
    ar, quem ligasse o 2FA ficaria sem entrar, porque o login antigo não entende `{ twoFactor }`;
  - **Conta → Segurança:** um cartão com o estado ("Desligada" ou "Ligada: código por e-mail · app
    autenticador") e quantos códigos de recuperação restam, com aviso a partir de 3. Botões:
    Ativar; com um jeito ligado, Adicionar outro jeito, Códigos de recuperação e Desligar. Sem a
    chave no servidor, o cartão avisa que está indisponível e não oferece ativar;
  - **configuração guiada** numa janela, um passo por vez: senha → escolher (e-mail recomendado
    para começar, com "Precisa de ajuda?") → código → códigos de recuperação (copiar, baixar um
    `.txt` gerado no próprio aparelho, "Já guardei") → pronto. Adicionar o segundo jeito, gerar
    códigos novos e desligar pedem a senha e um código de um jeito ligado; o código por e-mail só
    sai quando a pessoa pede;
  - **QR code** desenhado no próprio aparelho pela biblioteca `qrcode` (1.5.4, versão fixa): o
    segredo não passa por nenhum outro serviço. A chave aparece também em grupos de 4, com Copiar;
  - **login:** depois da senha, "Confirme que é você" com o último jeito usado; pelo e-mail, o
    código sai sozinho uma vez. "Usar outro jeito" mostra só os jeitos ligados e o código de
    recuperação. "Não consigo entrar" explica os códigos de recuperação e dá o contato
    `suporte@minhafaisca.com.br` (escolha do usuário) para quem perdeu tudo. Passo vencido volta
    para o e-mail e a senha, com o aviso;
  - campo do código com `autocomplete="one-time-code"` e teclado numérico (letras no código de
    recuperação); com Linguagem direta, os textos do e-mail ficam literais.
- **Motivo:** textos e desenho aprovados pelo usuário (#134). O e-mail em primeiro lugar e a
  ajuda sobre o app autenticador servem para quem nunca usou 2FA, como a psicóloga.
- **Limite conhecido:** a imagem do QR é um `data:` URL, e a CSP (#33) vai precisar permitir
  `img-src data:`. Os códigos de recuperação ficam na memória da tela até a janela fechar. A caixa
  do suporte fica no Zoho Mail (plano grátis, centro de dados nos EUA; MX, SPF e DKIM na raiz do
  domínio, sem mexer nos registros do Resend); o aviso de privacidade ainda não cita esse serviço
  e entra na próxima versão.

## DEC-094 — Meus Planos, 1ª entrega: planos de ação do paciente (API)
- **Decisão (#179):**
  - **o que é:** o plano de ação que a psicóloga combina com o paciente ("Quando surgir vontade de
    ___, registrar: …"), com perguntas que mudam de plano para plano e um registro **toda vez** que a
    situação acontece. Nenhuma área existente cobria isso: a Ação planeja atividades, a Tensão tem
    campos fixos, as Tarefas (#150) têm uma resposta só;
  - **entrega dividida:** nesta, só o paciente cria e registra, e a terapeuta com vínculo ativo só
    lê. A psicóloga criar planos fica para a 2ª entrega, porque pede uma exceção nova na regra 1
    (a mesma de que a #150 precisa). Assim o paciente já usa o plano que recebeu;
  - **tabelas `Plan` e `PlanEntry`:** o plano tem nome (1 a 120) e de 1 a 10 perguntas (1 a 200
    cada), numa lista de textos; `archivedAt` marca o plano **encerrado**, que sai da lista
    principal, não recebe registro novo e pode ser reaberto. Até 30 planos por conta, contra abuso;
  - **o registro guarda uma cópia das perguntas** e as respostas na mesma ordem (até 5000 cada,
    vazia = não respondida, pelo menos uma com texto). Mudar o plano depois não muda o sentido de
    um registro antigo. Dia (até hoje) e hora opcional, como na Tensão;
  - **apagar plano só sem registros** (409 `PLAN_HAS_ENTRIES`, com a sugestão de encerrar);
  - **travas contra pedidos simultâneos** (achados do `revisor-seguranca`): criar plano trava a conta
    (`FOR NO KEY UPDATE`, como nas fotos da Ação) antes de contar o teto; registrar segura o plano
    (`FOR SHARE`) até gravar; apagar trava o plano (`FOR UPDATE`) e só então conta os registros.
    Assim, um registro que entra enquanto o plano é apagado fica, e a exclusão dá 409, em vez de o
    registro sair em cascata; e um plano encerrado no meio do caminho não recebe o registro;
  - **registro:** editar e excluir só no dia em que foi feito (409
    `PLAN_ENTRY_LOCKED`), com escrita condicional, como na Tensão (DEC-028, DEC-042);
  - **rotas do paciente** (`/plans`, `/plans/:id`, `/plans/:id/entries`, `/plan-entries/:id`) e
    **da terapeuta** (`GET /therapist/patients/:patientId/plans` e
    `.../plans/:planId/entries`), dentro do prefixo só leitura. Plano de outro paciente pelo
    caminho do vinculado é 403, pelo mesmo `findOwnedPlan` do paciente;
  - **"Para ler":** só os **registros** entram (tipo `PLAN_ENTRY` nas marcas de leitura, coluna
    `planEntryId`), com o nome atual do plano para a visão que junta as áreas. Criar ou mudar um
    plano não entra (escolha do usuário);
  - **aviso de privacidade 2026-11.2**, com a área `plans`: conhecida na API, vira a atual no PR das
    telas, junto com o texto (como na DEC-064/065);
  - **logs:** `title`, `questions`, `answers` e `planTitle` entram no `redact` (regra 7). Nada do
    plano vai para notificação (regra 3);
  - **CHECKs** com uma função imutável (`texts_length_between`, com `search_path` vazio) para
    conferir o tamanho de cada texto das listas, porque CHECK não aceita subconsulta.
- **Motivo:** a psicóloga do usuário passou um plano de ação, e ele precisa registrar no Faísca o
  quanto antes (prioridade dele em 11/11/2026). As perguntas próprias servem para qualquer tema, e
  a cópia das perguntas protege o histórico que a psicóloga já leu.
- **Limite conhecido:** os planos podem tratar de temas íntimos (a LGPD chama alguns de dados
  sensíveis); o nome do plano aparece só dentro do app. Não há teto de registros por conta nem
  página no "Para ler" (vale para todas as áreas; vira issue). O registro mostra o nome **atual**
  do plano (só as perguntas são copiadas): renomear muda o título que aparece nos registros
  antigos, sem marcá-los como atualizados. Os CHECKs dependem do EXECUTE padrão de `PUBLIC` na
  função `texts_length_between`; um `REVOKE` futuro nas funções precisa de um `GRANT` explícito ao
  `faisca_app`. A chave `title` no redact vale para o logger inteiro. A aba condicional e a grade de 3
  colunas no celular ficam para o PR das telas, com DEC própria revendo a DEC-052.

## DEC-095 — Telas do Meus Planos e grade de abas de 3 colunas
- **Decisão (#179, sobre a API da DEC-094):**
  - **aba condicional:** "Meus Planos" (o mesmo nome na psicóloga) só aparece quando existe algum
    plano, ou enquanto a pessoa está nela. Sem plano, um link discreto abaixo das abas: "Combinou um
    plano de ação com sua psicóloga? Criar um plano" ("Criar um plano de ação" com Linguagem
    direta). Na terapeuta, a aba também aparece enquanto ela não aceitou a versão 2026-11.2: sem o
    aceite, não dá para saber se o paciente tem planos, e é na aba que ela aceita;
  - **grade de abas (revê a DEC-052):** no celular, 2×2 com quatro abas e **3 colunas** com cinco ou
    seis (o sexto espaço fica para as Tarefas, #150); no computador, uma linha só. Conferido em 375
    px: as cinco cabem sem cortar nem rolar para o lado;
  - **telas do paciente:** `/planos` (lista com o último registro, Registrar, Ver registros, Editar,
    Encerrar e Apagar só sem registros; os encerrados recolhidos, com Reabrir), `/planos/novo` e
    `/planos/:id/editar` (nome e perguntas; o **modelo de 6 perguntas por botão**, com confirmação
    se já houver perguntas escritas; aviso de que as perguntas novas valem para os próximos
    registros), `/planos/:id` (registros por ciclo ou semana, com "Sem resposta" nas vazias) e o
    registro em página própria, com "Uma coisa por vez" dividindo o dia e cada pergunta em passos;
  - **psicóloga:** a aba só de leitura, com a escolha do plano (`?plano=`), as perguntas, os
    registros com o "Lido" e o número para ler; no "Para ler", o cartão traz "Plano: {nome}";
  - **o plano devolve `lastEntryDate`** para o cartão mostrar "Último registro: dd/mm";
  - **aviso de privacidade versão 9 (2026-11.2) passa a ser a atual**, só com o Meus Planos (os dados
    do 2FA e o e-mail do suporte entram numa versão própria, escolha do usuário), e a novidade
    `2026-11-meus-planos` para os dois perfis.
- **Motivo:** textos aprovados pelo usuário, que pediu a funcionalidade o quanto antes para usar o
  plano de ação que a psicóloga passou. A aba condicional deixa a tela simples para quem não usa, e a
  grade de 3 colunas comporta as próximas áreas sem esconder nenhuma.
- **Limite conhecido:** os textos ainda não passaram pela psicóloga; o que ela mudar entra depois.
  Com cinco abas, a segunda linha da grade fica com um espaço vazio até as Tarefas.

## DEC-096 — Aviso de privacidade versão 10: 2FA, suporte no Zoho e contato
- **Decisão:** a versão **2026-11.3** (versão 10) do aviso, numa só vez (API e texto no mesmo PR):
  - **"O que guardamos"** ganha a **segurança da conta** (os jeitos da verificação em duas etapas, a
    chave do app autenticador criptografada e os códigos de recuperação em hash, DEC-092) e as
    **mensagens para o suporte** (a mensagem e o e-mail, sem precisar de dado de saúde);
  - **"Onde ficam"** cita o **Zoho Mail, nos Estados Unidos**, onde fica a caixa do suporte (DEC-093);
  - o **contato** do aviso passa a ser `suporte@minhafaisca.com.br`, e não mais o e-mail pessoal do
    responsável;
  - **sem área nova:** nada fica bloqueado. O aceite fica na faixa "O aviso de privacidade mudou",
    como na 2026-10.7 (DEC-078), com o texto desta versão.
- **Motivo:** pendências registradas na DEC-092 (dados do 2FA) e na DEC-093 (o Zoho), numa versão
  própria, separada da do Meus Planos (escolha do usuário). O contato pelo domínio tira o e-mail
  pessoal de quem usa o app (sugestão aceita pelo usuário, #176).
- **Limite conhecido:** a faixa tem um texto só, o da versão mais nova sem área nova. Quem ficou
  numa versão sem área nova antiga vê o texto desta, o que basta, porque o aviso completo fica no
  link "Ver o que mudou".

## DEC-097 — Várias profissionais e áreas liberadas por vínculo (API)
- **Decisão (#170):**
  - **tipo de profissional:** `User.professionalKind` (`PSICOLOGIA` ou `PSIQUIATRIA`), obrigatório com o
    perfil de terapeuta (CHECK). Quem já era terapeuta virou psicóloga. Vem no cadastro, ao ativar o
    perfil ou no aceite do convite (`professionalKind`, sem ele psicóloga) e muda em
    `PATCH /profile` (`professional.kind`), só **sem vínculo ativo** (409 `PROFESSIONAL_KIND_LOCKED`).
    O conselho (CRP ou CRM, 1 a 30 caracteres) é opcional, só para mostrar;
  - **uma de cada tipo por paciente:** o índice "uma terapeuta ativa por paciente" virou "uma ativa
    por paciente e tipo" e "uma vez cada profissional" (índices únicos parciais, valem com dois
    aceites ao mesmo tempo). O vínculo guarda o tipo (`kind`) do momento do vínculo. A segunda do
    mesmo tipo recebe 409 `PATIENT_ALREADY_LINKED` ("Esta pessoa já tem uma psicóloga vinculada");
  - **áreas liberadas por vínculo:** `TherapistLink.sharedAreas` (enum `SharedArea`: Atividades,
    Pensamentos, Tensão, Ação, fotos da Ação, "Sobre mim", agenda e Meus Planos). **Vínculo novo começa
    sem área nenhuma** (escolha do usuário: mais seguro para dado de saúde). Os que já existiam
    ganharam todas na migration, para nada mudar para quem já usava;
  - **autorização:** o `requireActiveLink` guarda o vínculo com as áreas, e cada rota de área pede
    `requireSharedArea(...)` (403, o mesmo de sem vínculo). As fotos da Ação pedem a Ação e as fotos.
    O "Para ler", as marcas de leitura e o número de não lidos de `/links/patients` só contam as
    áreas liberadas; marcar registro de área fechada é 403. O resumo devolve `access` (tipo e áreas)
    e só traz a agenda com ela liberada;
  - **paciente:** `GET /link` devolve `links` (todos, a psicóloga primeiro) e mantém `link` (o
    primeiro) para as telas de antes. `PUT /link/:linkId/areas` muda o que cada uma vê (vale na hora).
    `POST /link/revoke` aceita `linkId`; sem ele e com um só vínculo, desfaz esse (telas de antes); com
    dois, 400 `LINK_ID_REQUIRED`. Com uma de cada tipo vinculadas, gerar código ou convite dá 409. A
    foto de cada uma em `/link/:linkId/avatar`;
  - **mural:** o paciente vê os avisos de todas as profissionais com vínculo ativo;
  - **campos que vêm de outra área** (achados do `revisor-regras` e do `revisor-seguranca`): na visão
    da profissional, sem a agenda liberada saem o prazo da explicação alternativa e o das fotos
    (`alternativeDeadline`, `photosDeadline`), que mostrariam o dia e a hora das consultas; sem as
    fotos liberadas, a lista de fotos da Ação vem vazia. Vale nas listas e no "Para ler";
  - **corridas:** criar o vínculo trava a conta da profissional antes de ler o tipo, e trocar o tipo
    trava a mesma linha antes de conferir "sem vínculo ativo". Quem liga o perfil de terapeuta (ou
    refaz o cadastro ainda não confirmado) fica com o tipo que pediu agora;
  - **regra nº 1 reescrita** no AGENTS.md, na SPEC, no backend/CLAUDE.md e na skill `nova-rota-api`.
- **Motivo:** o usuário também se trata com uma psiquiatra e quer que ela acompanhe os registros,
  escolhendo o que cada profissional vê. Consentimento por área é o mínimo para dado de saúde.
- **Limite conhecido:** até as telas do paciente (PR seguinte), um vínculo novo fica sem área e não
  há tela para liberar: vincular a psiquiatra (ou refazer o vínculo da psicóloga) só depois delas. O
  período "semana ou 30 dias" da psiquiatra e as telas dela ficam para o PR das telas da
  profissional, depois da conversa do usuário com ela. O aviso de privacidade ganha versão nova no PR
  das telas do paciente. O tipo é declarado pela própria profissional (o conselho não é conferido):
  quem libera o acesso é o código ou o convite do paciente, e a tela dele precisa mostrar quem é cada
  uma. A migration deu todas as áreas também aos vínculos já desfeitos, o que não tem efeito, porque
  um vínculo desfeito nunca é reativado (o novo nasce sem área).

## DEC-098 — Telas do paciente para várias profissionais
- **Decisão (#170, sobre a API da DEC-097):**
  - **Conta → "Quem me acompanha"** (no lugar de "Minha terapeuta"): um cartão por profissional, com
    foto, nome, "Psicóloga" ou "Psiquiatra", o conselho se ela informou, e-mail e desde quando;
  - **"O que [nome] pode ver":** uma caixa por área. As **fotos da Ação** só aparecem com a Ação
    marcada, e desmarcar a Ação leva as fotos junto (escolha do usuário). Sem nenhuma marcada: "[nome]
    ainda não vê nenhum registro seu. Marque o que quiser compartilhar." O botão "Salvar o que [nome]
    vê" grava na ordem das telas. Antes de salvar, "Vale assim que você salvar." e, com caixas
    mudadas, "Ainda não salvo."; depois, "Salvo. Já vale."; se falhar, as caixas voltam ao que está
    gravado. O formulário acompanha o que está gravado (outra aba ou aparelho não reabre uma área
    fechada). Os botões repetidos por cartão levam o tipo no nome lido pelo leitor de tela, e o cartão
    diz que "o tipo e o conselho são informados pela própria profissional" (achados dos revisores);
  - **desfazer por profissional** ("Desfazer o vínculo com [nome]"), com a confirmação dizendo que,
    num vínculo novo, ela começa sem ver nada;
  - **"Vincular outra profissional"** (código ou convite) enquanto houver vaga: uma psicóloga e uma
    psiquiatra. O código gerado fica na tela até virar vínculo;
  - **aviso de novo vínculo** com o tipo e, quando ela ainda não vê nada, "[nome] ainda não vê nada:
    escolha em Conta o que pode ver". Usa o nome, e não pronome, e lista **todas** as não vistas, porque
    "Entendi" marca todas;
  - depois de desfazer um vínculo, o foco vai para o título "Quem me acompanha";
  - **aviso de privacidade 2026-11.4 (versão 11)**, sem área nova: até duas profissionais, cada uma vendo
    só o que o paciente escolhe; quem já acompanha continua vendo o que via, e a nova começa sem ver
    nada. O aceite fica na faixa.
- **Motivo:** textos aprovados pelo usuário. Liberar por área, com a nova começando vazia, deixa o
  paciente no controle do que cada profissional vê.
- **Limite conhecido:** as telas da profissional (tipo em Conta, só as abas liberadas, o período da
  psiquiatra) ficam para o PR seguinte, depois da conversa do usuário com a psiquiatra. Até lá, a
  psiquiatra com área fechada recebe 403 nas abas que a tela atual ainda mostra.

## DEC-099 — Telas da profissional para várias profissionais
- **Decisão (#170, com as respostas da psiquiatra do usuário):**
  - **profissão no cadastro e no convite:** com "Acompanhar pacientes" marcado, o cadastro pergunta
    "Sou psicóloga" ou "Sou psiquiatra"; quem abre o convite sem ser profissional também escolhe.
    **Nada vem marcado** e a escolha é obrigatória, e o botão diz "Aceitar como psiquiatra": escolher
    errado ocuparia a vaga da outra profissional até o paciente desfazer o vínculo (achado do
    `revisor-seguranca`);
  - **Conta → "Meu perfil profissional":** a profissão e o número do conselho (opcional), que os
    pacientes veem. A profissão só muda sem vínculo ativo, e a tela explica o motivo do 409;
  - **página do paciente:** só as **abas liberadas** pelo paciente; uma aba fechada pedida na URL abre
    a primeira liberada. Sem nenhuma: "[nome] ainda não liberou nenhuma área para você. Quando liberar,
    os registros aparecem aqui." O cartão de consultas e o "Sobre mim" só com a área deles;
  - **período da psiquiatra em meses:** 1, 2 ou 3 meses até hoje, com setas para voltar no tempo,
    começando em 3 (consultas de 1 em 1 a 3 em 3 meses) e lembrando a última escolha no aparelho (só
    preferência de tela). Na psiquiatra, a lista de atividades mostra só os dias com registro. A
    psicóloga segue com o ciclo e a semana; sem a agenda liberada, a semana;
  - **"Marcar tudo"** nas caixas do paciente (ainda é preciso salvar);
  - **acessibilidade** (achados do `revisor-telas`): "Marcar tudo" e "Próximo período" ficam desligados
    em vez de sumir (o foco não se perde), as setas têm 44 px, o intervalo do período é anunciado e a
    explicação da troca de profissão fica ligada ao grupo;
  - **o resumo do paciente é buscado de novo ao abrir a página** (sem os 30 s de folga do cache): ele
    traz as áreas liberadas, que o paciente muda a qualquer momento, e o da lista "Meus pacientes" não
    serve de base (achado pelo teste de ponta a ponta do vínculo);
  - o mural já funciona para qualquer profissional.
- **Motivo:** respostas do usuário depois da consulta com a psiquiatra: ela vê tudo o que ele liberar,
  as consultas psiquiátricas são espaçadas e os dois jeitos de vincular (código e convite) servem.
- **Limite conhecido:** ampliar para 6 meses pede subir o limite de 92 dias das listas da
  profissional. Sono e humor ficam na #188; medicação, na #171.

## DEC-100 — Resumo do período em números (API)
- **Decisão (#172, desenho e textos aprovados pelo usuário):**
  - **duas rotas só de leitura:** `GET /period-summary?from&to` ("Meu resumo", do próprio paciente, pela
    sessão) e `GET /therapist/patients/:patientId/period-summary?from&to` (a profissional, com vínculo
    ativo). Até 92 dias, o mesmo limite das listas da profissional, que cobre os 3 meses da psiquiatra;
  - **só números, calculados na hora** dos registros que já existem: nada novo é guardado, e nenhum texto
    do paciente sai na resposta ("Outra" emoção entra sem o nome escrito por ele);
  - **comparação com o período anterior do mesmo tamanho**, que termina na véspera do atual (pedido do
    usuário). Por isso uma chamada de 92 dias olha até 184 dias para trás, de propósito: a profissional já
    pode pedir qualquer intervalo de 92 dias nas listas. Médias com uma casa decimal, `null` sem valores;
  - **o que entra:** dias com registro; Atividades (feitas, não realizadas, abertas e, nas feitas, as
    médias de vontade antes, prazer e realização); Pensamentos (quantos, as 3 emoções mais presentes com a
    intensidade média, a crença média, quantos têm explicação alternativa e, nas emoções reavaliadas, a
    intensidade antes e depois); Tensão (quantos, média, a maior e a vontade de vocalizar média); Ação
    (avaliadas por tipo, não realizadas, planejadas e, nas avaliadas, a expectativa ao lado do prazer e da
    realização); Meus Planos (registros e em quantos planos);
  - **cada área só com acesso:** na profissional, liberada pelo paciente (DEC-097) e coberta pelo aceite
    dela; no paciente, coberta pelo aceite dele. Área sem acesso vem como `null`, em vez de 403, como os não
    lidos (DEC-057), e os **dias com registro não a contam**, para não revelar uma área fechada;
  - **sem versão nova do aviso de privacidade:** o resumo só reorganiza o que a pessoa (ou a profissional
    com a área liberada) já vê, e nada novo é guardado nem sai do Faísca.
- **Motivo:** a psiquiatra tem consultas espaçadas e pediu, pelo usuário, tudo resumido e com comparação.
  Números do banco são exatos, de graça e não saem do app; o resumo em texto com IA (#108) vem depois e se
  apoia neles.
- **Limite conhecido:** sem pensamentos repetidos (#166) nem sono e humor (#188), que entram quando
  existirem. As telas ficam para o PR seguinte.

## DEC-101 — Telas do resumo do período
- **Decisão (#172, desenho e textos aprovados pelo usuário):** as telas da DEC-100.
  - **Na profissional:** o cartão "Resumo do período" fica **no topo da página do paciente**, acima das
    abas, e segue o período da tela: os meses na psiquiatra, o ciclo ou a semana na psicóloga. Os registros
    detalhados continuam embaixo, como antes, e nada sai. Sem nenhuma área com acesso, o cartão não aparece.
  - **No paciente:** "Meu resumo", o mesmo cartão em Meus registros, logo abaixo do período. Começa
    **fechado** ("Ver o resumo") para não empurrar as atividades do dia para baixo, e só pergunta à API
    depois de aberto.
  - **Os textos:** os aprovados, com a comparação neutra "(antes: X)", sem seta, cor ou "piorou", e a nota
    "Números calculados dos registros do período, sem interpretação." Uma área sem registro no período não
    aparece. Na Ação só com planejadas, sai "1 planejada", sem "0 avaliadas e 0 não realizadas" na frente.
  - **"Ver registros"** em cada bloco: na profissional, abre a aba da área; no paciente, a página da área no
    mesmo período (as atividades já estão na tela, sem link).
- **Motivo:** a psiquiatra achou a página detalhada demais para consultas a cada 3 meses e pediu métricas;
  o resumo vem primeiro, e quem quiser os detalhes desce ou abre a aba. O paciente vê o que elas veem.
- **Limite conhecido:** o sono, o humor e o remédio (#188) entram no cartão quando existirem, com um gráfico
  do período.

## DEC-102 — Psicóloga cria plano de ação para o paciente
- **Decisão:**
  - exceção à regra 1 (DEC-011): POST /therapist/patients/:patientId/plans é a única rota de escrita
    de dado do paciente dentro do prefixo da terapeuta;
  - só a **psicóloga** pode usar a rota, com vínculo ativo, área PLANS liberada para ela e aceite
    do Meus Planos pela psicóloga e pelo paciente. Psiquiatra e psicóloga continuam sem permissão
    para editar ou apagar planos existentes, encerrar/reabrir planos ou criar registros;
  - o plano é criado sob a conta do paciente e compartilha o limite de 30 planos. O service atual
    mantém a trava da conta antes de contar, sem nova tabela ou migration. O paciente o vê e continua
    dono das operações de gestão;
  - a psicóloga vê a aba Meus Planos mesmo quando o paciente ainda não tem plano, se a área foi
    liberada, para iniciar a criação. A psiquiatra vê a aba apenas quando há plano (ou para aceitar o
    aviso de privacidade pendente);
  - a exceção não cria nova categoria de dado: reaproveita o conteúdo e o aceite da área Meus Planos
    (DEC-094/095). O middleware libera somente POST /plans dentro do prefixo; as outras escritas
    continuam 403.
- **Motivo:** a psicóloga combina planos de ação com o paciente. Criá-los no app durante o
  acompanhamento reduz o trabalho de transcrever e deixa o paciente com a gestão e os registros.
- **Limite conhecido:** o modelo continua guardando o paciente como dono, sem identificar na tela
  quem iniciou cada plano. O formulário não permite à profissional criar registros do paciente.

## DEC-103 — Fotos nas atividades (API)
- **Decisão (#197, com as respostas do usuário):**
  - **as mesmas regras das fotos da Ação (DEC-064):** até 10 por atividade, tratadas em `lib/images.ts`
    (sem metadados, 2560 px e miniatura de 400 px, até 20 MB e 50 MP, tipo conferido pelos bytes),
    numa tabela à parte (`ActivityPhoto`, em cascata com a atividade), servidas sem cache (DEC-066) e
    com 60 envios por hora por conta. O que as duas áreas usam ficou em `lib/photos.ts`;
  - **quando:** com a atividade **aberta** (planejada ou pendente), sem prazo; na **concluída**, até a
    **próxima consulta** depois da conclusão, como na Ação (prazo congelado em `photosDeadlineAt` na
    primeira leitura do paciente com uma consulta pela frente). A **não realizada** não recebe fotos
    (409 `PHOTOS_NOT_ALLOWED`), mas as postas com ela aberta **saem a qualquer hora** (escolha do
    usuário: é dado de saúde, e o paciente não pode ficar sem como tirar); depois do prazo, 409
    `PHOTOS_CLOSED`. Mexer nas fotos não
    muda nenhum campo da atividade: a concluída segue imutável (regra 2), como a Ação avaliada;
  - a atividade passa a guardar **quando foi concluída** (`completedAt`), na transição e no registro
    já concluído. As já concluídas recebem o `updatedAt` na migration; um CHECK garante que só a
    concluída tem essa data;
  - **teto de 300 fotos por conta somando a Ação e as atividades** (DEC-074), com a conta e depois o
    registro travados na transação, nas duas áreas: envios juntos nas duas não passam do teto. A
    mensagem do limite passa a falar em "ação ou atividade";
  - **área própria no vínculo** (`ACTIVITY_PHOTOS`, "fotos das atividades"), como a das fotos da Ação:
    a imagem pede Atividades e as fotos liberadas; sem a caixa, a lista da profissional vem com
    `photos: []`, e sem a agenda, sem o prazo. Os vínculos que já existiam começam sem ela;
  - **área nova no aviso de privacidade** (versão `2026-11.5`, `activityPhotos`): as fotos fazem parte
    do registro de saúde e podem mostrar outras pessoas. A API **conhece** a versão, mas a atual
    segue a `2026-11.4` até o PR das telas, que traz o texto (como na DEC-064 e na DEC-065). Sem o
    aceite, as atividades funcionam e só as fotos pedem o aceite (paciente e profissional);
  - a lista de atividades traz `photos` (id e data), `photosDeadline` e `photosOpen`; as atividades
    não têm "Lido", então foto nova não marca "atualizado";
  - **achados do `revisor-seguranca`, valendo também para a Ação e a foto de perfil:** a fila de
    imagens (`lib/images.ts`) passa a ter teto de **4** (a que está sendo tratada e as que esperam),
    porque cada envio esperando guarda o arquivo inteiro na memória; acima disso, 503
    `IMAGE_QUEUE_FULL` na hora. E o prazo das fotos é conferido de novo na transação, com o registro
    travado, porque o tratamento pode terminar depois de a consulta começar.
- **Motivo:** pedido do usuário (#197): guardar como foi a atividade, como já dá na Ação. Seguir as
  regras da Ação mantém o app coerente e reaproveita o que já passou pela revisão de segurança.
- **Limite conhecido:** a lista da profissional mostra quantas fotos existem e quando entraram já com
  a caixa liberada, antes do aceite da versão nova; a imagem pede o aceite (igual à Ação, escolha do
  usuário). Cada área tem o próprio contador de 60 envios por hora (até 120 somando as
  duas). As telas e o texto do aviso ficam para o PR seguinte. O gatilho para sair do Postgres
  (1 GB de fotos, DEC-064) passa a contar as duas áreas.

## DEC-104 — Fotos nas atividades (telas) e aviso de privacidade versão 12
- **Decisão (#197, sobre a API da DEC-103, com os textos aprovados pelo usuário):**
  - **no cartão da atividade**, o mesmo visual das fotos da Ação (DEC-065): miniaturas, a foto grande
    numa janela com Anterior e Próxima, "Adicionar fotos" (várias de uma vez, enviadas uma por vez) e
    "Remover foto" com confirmação. **Só no cartão**, e não na janela "Conta como foi?": logo depois
    de salvar, o cartão já oferece as fotos, e a janela continua curta (escolha do usuário);
  - **por estado:** aberta, "Adicionar fotos" sem prazo; concluída, com o prazo da próxima consulta,
    e depois do prazo só para ver; não realizada com fotos, o aviso "Esta atividade não aconteceu,
    então não recebe fotos novas. Se quiser, pode tirar as que estão aqui." e "Remover foto"; sem
    fotos e sem como pôr, o cartão não fala de fotos. O lembrete diz que as fotos aparecem só para
    quem o paciente liberar em Conta;
  - **a profissional** vê as miniaturas e a foto grande pelo endereço do vínculo, sem botões de
    mudança; a página passa o paciente até o cartão;
  - **o componente comum `RecordPhotos`** (`features/photos/`) serve a Ação e as atividades: cada
    área diz o que pode (adicionar, remover, mostrar). A Ação segue com as mesmas regras e textos;
    sem o aceite, o botão diz "Ver as fotos" quando não há como adicionar (antes, o paciente fora do
    prazo via "Adicionar fotos");
  - **Conta → "O que [nome] pode ver":** a caixa "Fotos das atividades" só aparece com Atividades
    marcada, e desmarcar Atividades leva as fotos junto, como na Ação;
  - **aviso de privacidade versão 12** (`2026-11.5` vira a atual): cita as fotos das atividades em "O
    que guardamos", em "Quem vê" e em "Por quanto tempo" (remover também apaga, e na atividade que não
    aconteceu dá para remover a qualquer hora). É área nova: o aceite é pedido ao usar as fotos;
  - **novidade `2026-11-fotos-atividades`**, para pacientes e profissionais, sem citar o prazo: ele fica
    no cartão, que respeita o "sem pressão de tempo" (sugestão do `revisor-telas`, aceita pelo usuário).
- **Motivo:** fechar a #197 com a API da DEC-103 e trocar a versão do aviso no mesmo PR que mostra o
  texto, para ninguém aceitar o que ainda não leu (como na DEC-065).
- **Limite conhecido:** o envio da foto HEIC depende da conversão do próprio iPhone, como na Ação. O
  lembrete das fotos da Ação ainda fala em "sua psicóloga" (texto da DEC-065); ajustar para "quem você
  liberar" fica para quando a Ação for revista com as várias profissionais.

## DEC-105 — O aceite do aviso grava a versão que o app mostrou
- **Decisão (achado médio do `revisor-seguranca` no PR das telas da DEC-104, escolhas do usuário):**
  - o app manda, no aceite (`POST /auth/accept-privacy`) e no cadastro, a **versão do aviso que ele
    mostra** (`privacyVersion`, em `features/auth/privacy-version.ts`); o servidor grava essa versão,
    e não "a atual";
  - **versão diferente da atual:** 409 `PRIVACY_VERSION_OUTDATED`, "O aviso de privacidade mudou.
    Atualize o app para ler a versão nova antes de aceitar." Nada é gravado, nem a conta nova;
  - **sem versão** (app de antes desta regra, instalado e ainda não atualizado, ou nos minutos em que
    a API nova já está no ar e o front ainda não, DEC-056): grava a **última versão que esses apps
    mostram** (`LEGACY_SHOWN_VERSION`, hoje a `2026-11.4`). Ninguém fica travado, e a área nova só
    libera com o app novo; a faixa continua aparecendo até atualizar;
  - **nunca rebaixa:** o aceite (ou o cadastro refeito) de um app antigo não troca uma versão mais nova
    já gravada, nem a data do aceite: quem aceitou a atual noutro aparelho continua com ela (achado do
    `revisor-seguranca`);
  - a faixa do aviso calcula o que falta liberar pelas áreas que **a API** manda, e não pela lista do
    app. Com uma área que o app não conhece, ela pede para atualizar o app em vez de oferecer o aceite
    de uma versão sem área nova, com um texto antigo.
- **Motivo:** o service worker só troca o app quando a pessoa toca em "Atualizar" (DEC-041). Um app
  antigo mostrava o texto da versão anterior e o servidor gravava a nova: a pessoa liberava uma área
  (aqui, as fotos das atividades) sem ter lido o texto dela, o que a DEC-064, a DEC-065 e a DEC-104
  queriam evitar. A brecha já existia nas trocas de versão anteriores.
- **Limite conhecido:** no deploy deste PR, o front só deve ir ao ar depois de a API estar no ar
  (`/health` com o commit, DEC-056): nos minutos entre os dois, a API antiga recusa (400) o aceite que
  o app novo manda com a versão. A cada versão nova, `LEGACY_SHOWN_VERSION` fica onde está (é a versão dos apps
  de antes desta regra); os apps novos mandam a versão. O texto da faixa de versão sem área nova
  (`PrivacyVersionConsent`) ainda é escrito à mão a cada versão.

## DEC-106 — Tarefas criadas e respondidas pelo paciente
- **Decisão (#150, comentários de 12/11/2026 e textos aprovados pelo usuário):** implementar a
  primeira entrega descrita na SPEC, seção Tarefas: tarefa única do paciente, descrição preservada
  após a resposta, três formas de responder, aba sempre disponível e compartilhamento TASKS
  independente. A profissional só lê; criar tarefas pela psicóloga fica para outra etapa.
  Título de até 120, descrição de até 5000 e resposta de até 10000 caracteres; teto de 500 tarefas
  por conta. Alterações e respostas usam trava da tarefa para impedir exclusão ou edição concorrente.
  A primeira resposta fixa a base do prazo, sem reiniciá-lo em edições. O prazo segue a próxima
  sessão da agenda do paciente e é congelado, como na DEC-054; antecipações podem encurtá-lo.
  Sem consulta, não há prazo; sem horário, vale o início do dia, como na alternativa do RPD.
  Só respostas entram no Para ler. ReadMark ganha taskId e mantém exatamente um alvo por marca.
  Aviso 2026-11.6, com área tasks e texto no front, que a tela ativa; novidade
  `2026-11-tarefas`.
- **Motivo:** guardar uma reflexão combinada na consulta com resposta livre, sem impor os campos
  de outras áreas nem acrescentar trabalho à profissional. As três saídas preservam a autonomia.
- **Limite conhecido:** a agenda atual é única por paciente (não por profissional). Combinada com
  não altera o prazo nem concede acesso; essa indicação não é exibida às profissionais. A lista
  traz até 500 tarefas e não filtra por ciclo. Sem resposta, a tarefa continua aberta mesmo depois
  de uma consulta. A descrição não pode ser alterada depois da primeira resposta. Fotos, áudios,
  tipos ligados a registros e criação pela psicóloga ficam para etapas futuras.

## DEC-107 — Sono, humor e remédio (API)
- **Decisão (#188 e parte da #171, desenho e textos aprovados pelo usuário em 17/11/2026):**
  - **um registro por dia, todo opcional** (`DailyCheckIn`): a hora em que deitou e a hora em que
    acordou (vêm juntas; as horas de sono são calculadas na leitura), a nota do sono e a do humor, de 0
    a 10, uma palavra para o dia (até 40 caracteres) e o remédio do dia. Precisa de ao menos uma
    resposta. **A noite pertence ao dia em que a pessoa acordou** (23:30 → 07:00 = 7h30 nesse dia);
  - **o remédio é só "tomou como combinado?"**: `TOMOU`, `ESQUECEU_ALGUM` ou `NAO_TOMOU`. O Faísca não
    guarda nome, dose nem efeito de remédio; a lista de remédios e as mudanças continuam na #171, para
    depois. A pergunta só aparece para quem liga "Registrar se tomei o remédio" (`tracksMedication` na
    conta, desligado por padrão), guardado e trocado pelas rotas do próprio módulo;
  - **o paciente registra e edita só os últimos 7 dias** (hoje e os 6 anteriores): dia futuro é 400
    `CHECK_IN_FUTURE` e dia mais antigo, 409 `CHECK_IN_CLOSED`. É mais simples que o prazo da próxima
    consulta e não depende da agenda (escolha do usuário);
  - **rotas do paciente**: `GET /daily-check-ins?from&to` (até 92 dias, para o gráfico), `PUT` e
    `DELETE /daily-check-ins/:date` e `PUT /daily-check-ins/settings`, sempre com o id da sessão;
  - **duas caixas no vínculo** (`SLEEP_MOOD` e `MEDICATION`), fechadas para todas as profissionais,
    inclusive nos vínculos que já existiam: assim o paciente pode liberar o remédio só para a
    psiquiatra. A profissional lê em `GET /therapist/patients/:patientId/daily-check-ins`, que pede uma
    das duas caixas (`requireAnySharedArea`) e tira o que a outra mostraria; um dia que fica vazio para
    ela sai da lista. Sem "Lido" e fora do "Para ler": é um registro diário e encheria a lista dela;
  - **área nova no aviso de privacidade** (`2026-11.7`, `sleepMood` e `medication`), conhecida na API e
    atual só no PR das telas, que traz o texto (como na DEC-103 e na DEC-106);
  - **no resumo do período (DEC-100)**: Sono e humor (noites, média das horas e da nota do sono, dias
    com humor, média, a menor e a maior nota e a série do período para o gráfico) e Remédio (dias
    registrados, tomou, esqueceu algum, não tomou), cada um só com a própria caixa. A palavra do dia
    fica fora do resumo, que não leva texto do paciente;
  - a palavra do dia entra no `SENSITIVE_KEYS` do logger (regra 7), e um CHECK no banco repete os
    limites do Zod.
- **Motivo:** a psiquiatra achou o app detalhado demais e precisa de métricas como o sono para consultas
  espaçadas; sono, humor e a adesão ao remédio são o que a psiquiatria costuma acompanhar entre as
  consultas. O usuário pediu para decidir pela prática comum, sem consultar a profissional.
- **Limite conhecido:** sem lembrete diário nesta entrega, para não virar cobrança. Os textos, o gráfico
  e a pergunta do remédio em Conta ficam para o PR das telas (DEC-108).

## DEC-108 — Sono, humor e remédio (telas) e aviso de privacidade versão 14
- **Decisão (#188 e parte da #171, sobre a API da DEC-107, desenho e textos aprovados pelo usuário):**
  - **cartão "Sono e humor de hoje" em Meus registros**, o caminho rápido do dia a dia: sem registro,
    "Quer registrar como dormiu e como está o dia? Leva menos de um minuto."; com registro, a linha curta
    ("Dormiu 7h30 · sono 6 · humor 7 · remédio: como combinado") e "Editar". Sem cobrança, sem sequência
    e sem "você não registrou ontem";
  - **a janela do dia**: os dois horários (com "Dá 7h30 de sono." enquanto preenche), as notas do sono e
    do humor (cada uma pode voltar a ficar em branco), a palavra do dia e, para quem ligou em Conta, "Tomou
    o remédio como combinado?" (Sim, Esqueci algum, Hoje não), com "Mudanças no remédio, só com quem
    receitou." e "Tudo bem preencher só uma parte.". Apagar o registro do dia pede confirmação;
  - **aba "Sono e humor"**, depois de Tarefas: o mesmo período das outras abas, o gráfico e os dias, do
    mais recente ao mais antigo. Aparecem os dias com registro e os que ainda aceitam registro (os
    últimos 7); um dia antigo fica só para ver;
  - **o gráfico**: horas de sono (eixo da esquerda) e humor de 0 a 10 (eixo da direita), na cor sálvia em
    dois tons, com linha contínua e tracejada e a tabela "Ver os números", como o gráfico da tensão;
  - **Conta → "Sono e humor"**: a caixa "Registrar se tomei o remédio". O texto diz que desligar só
    esconde a pergunta, que o que já foi respondido continua guardado e que quem vê o remédio é decidido
    na área Remédio de cada profissional (dúvida do `revisor-seguranca`, confirmada pelo usuário);
  - **a profissional**: aba "Sono e humor" quando o paciente libera pelo menos uma das duas caixas, só
    leitura, com o gráfico e o remédio em terceira pessoa ("remédio: esqueceu algum"). No "Resumo do
    período" (DEC-101) entram os blocos Sono e humor (com o gráfico) e Remédio, nos textos aprovados;
  - **Conta → "O que [nome] pode ver"**: as caixas "Sono e humor" e "Remédio (se tomou como combinado)";
  - **aviso de privacidade versão 14** (`2026-11.7` vira a atual): cita o Sono e humor e o Remédio em "O
    que guardamos", em "Para quê" e em "Quem vê", com "O Faísca não guarda o nome nem a dose de nenhum
    remédio.";
  - **novidade `2026-11-sono-humor`**, para pacientes e profissionais.
- **Motivo:** fechar o pedido da psiquiatra (métricas entre consultas espaçadas) com a API da DEC-107, e
  trocar a versão do aviso no mesmo PR que mostra o texto, para ninguém aceitar o que ainda não leu.
- **Limite conhecido:** sem lembrete diário (para não virar cobrança). A lista de remédios, as mudanças de
  dose e os efeitos colaterais continuam na #171, para depois.

## DEC-109 — Virada do ciclo na hora da consulta
- **Decisão (#185, opção B):** revê a regra da DEC-049 e o cabeçalho da DEC-050:
  - cada sessão fecha um ciclo e inicia o seguinte no mesmo dia; esse dia aparece nos dois períodos;
  - o ciclo atual vira no horário da sessão, pelo relógio de São Paulo. Antes do horário, a sessão de
    hoje fecha o ciclo; no horário e depois, o ciclo atual começa nela e termina na próxima sessão;
  - sessão sem horário só deixa de fechar o ciclo no dia seguinte. Desmarcada continua sem fechar;
    avulsa e remarcada fecham no dia e horário em que acontecem;
  - primeira sessão mantém o período de 7 dias (14 na agenda quinzenal), contando a própria sessão.
    Sem próxima sessão, o período aberto começa no dia da última sessão. O limite de 42 dias conta
    datas inclusivas;
  - `?ciclo=AAAA-MM-DD` numa data de sessão continua selecionando o ciclo que termina nela. As setas
    passam pelo dia seguinte para selecionar o ciclo que começa nela;
  - a API informa se o período pedido é o atual e o instante UTC da próxima virada (`nextChangeAt`),
    calculado no fuso de São Paulo. A interface agenda um refetch para esse instante, sem precisar
    sair da tela. Quando uma sessão com hora acabou de ocorrer hoje, a API envia o horário para mostrar
    “Sua consulta foi hoje, às HH:MM” (ou “A consulta foi” para a psicóloga).
- **Motivo:** depois da sessão, registros daquele dia devem entrar também no período que começa nela;
  antes do horário, paciente e psicóloga precisam continuar vendo o material que será discutido.
- **Limite conhecido:** registros do dia compartilhado aparecem nos dois ciclos, inclusive no resumo
  e na meta de Ação. A agenda tem resolução de minuto, então a virada ocorre no minuto marcado.

## DEC-110 — Um banco de testes e um par de portas por agente
- **Decisão (pedido do usuário, 17/11/2026):** o nome do banco de testes vem de `FAISCA_TEST_DB`
  (padrão `faisca_test`, o de sempre e o do CI), e as portas do Playwright de `E2E_API_PORT` e
  `E2E_WEB_PORT` (já existiam, padrão 3334 e 5174). Cada agente tem os seus (tabela no AGENTS.md:
  Claude `faisca_test_claude`, Codex `faisca_test_codex`, Antigravity `faisca_test_antigravity`); o
  Claude já os define no `env` do `.claude/settings.json`. O nome só é aceito se começar com
  `faisca_test` e tiver só `[a-z0-9_]`, para nunca apontar para o banco de dev ou de produção e entrar
  no `CREATE DATABASE` sem risco. O banco é criado sozinho na primeira vez, como o `faisca_test`.
- **Motivo:** o usuário trabalha com mais de um agente ao mesmo tempo. Com um banco só, a suíte de um
  apagava os dados do outro no meio dos testes (em 17/11, a suíte do backend e o Playwright falharam em
  áreas que o PR nem tocava). A regra "não rode ao mesmo tempo" dependia de um agente saber o que o
  outro fazia. Uma trava em arquivo resolveria, mas deixaria um agente parado esperando.
- **Limite conhecido:** dentro do mesmo agente, a suíte do backend e o Playwright continuam sem rodar
  juntos (mesmo banco). Duas sessões do Claude ao mesmo tempo dividem o `faisca_test_claude`; se
  acontecer, uma delas troca a variável no `.claude/settings.local.json`. Os bancos de teste antigos
  podem ficar no Postgres de dev; apagar é seguro, porque são recriados.

## DEC-111 — Ligações entre registros e repetição (18/11/2026)
- **Decisão:** ligações bidirecionais pertencem ao paciente e podem conectar registros das áreas
  Atividades, Pensamentos, Tensão, Ação, Meus Planos, Tarefas, Sono e humor e Remédio do dia. O
  paciente cria e remove; a profissional só lê. O backend confirma dono, vínculo, áreas e aceite
  de privacidade para as duas pontas; se uma ponta não estiver visível, não revela a associação.
- **Repetição:** RPD e Tensão usam o mesmo modelo de ligação (`REPETITION`) das associações manuais.
  No RPD, a nova ocorrência copia pensamento, crença, emoções, comportamento e consequência,
  deixa situação em branco e mostra a alternativa anterior só como lembrete. Na Tensão, copia só a
  situação. Novos registros são independentes e não alteram a origem.
- **Família:** a repetição aponta da raiz para cada nova ocorrência. Se a raiz for apagada, a
  ocorrência sobrevivente mais antiga vira a raiz. Apagar uma ocorrência remove apenas sua aresta;
  apagar registros remove suas associações. Ligações podem envolver registros finais.
- **Motivo:** relacionar eventos sem expor áreas privadas e observar a recorrência sem sobrescrever
  o histórico nem transformar a relação em interpretação clínica.
- **Limite conhecido:** o vínculo guarda IDs polimórficos, então toda rota de exclusão precisa
  remover as associações na mesma transação. A API e a interface devem manter os tipos de registro
  sincronizados com as áreas liberadas.

## DEC-112 — Busca privada nos registros (19/11/2026)
- **Decisão (#152):** paciente pesquisa os próprios registros; a terapeuta pesquisa somente os de
  paciente vinculado, conforme áreas compartilhadas e aceites de privacidade dos dois. Termo no
  corpo do `POST`, nunca na URL; nenhuma busca fica salva no banco, no armazenamento do navegador ou
  em histórico recente. A busca filtra em memória, depois de carregar apenas dados autorizados, para
  seguir compatível com a criptografia planejada. Traz tipo, período de até 367 dias, emoção,
  intensidade mínima, paginação de até 50 resultados e “só para ler” na visão profissional. A
  comparação ignora caixa e acentos e aproxima flexões de gênero “a/o”, sem IA.
- **Exceção limitada de método:** como o termo pode revelar dado de saúde, a rota da terapeuta usa
  `POST` para transportar o corpo, embora seja estritamente de leitura. A mesma cadeia de sessão,
  perfil, vínculo, áreas e aceites continua obrigatória; nenhum registro ou marca de leitura é
  alterado.
- **Motivo:** localizar registros antigos sem percorrer ciclos e semanas, reduzindo exposição do
  termo na URL e preservando as regras de privacidade de cada área.
- **Limite conhecido:** a busca textual roda em memória da API, com intervalo limitado a 367 dias;
  flexões aproximadas se restringem a gênero final “a/o” e não cobrem sinônimos ou derivações gerais.
  O filtro de não lidos só considera tipos com marca de leitura, e Tarefas respondidas.

## DEC-113 — Comunidade opcional de apoio (19/11/2026)
- **Decisão:** reabrimos a ideia de comunidade entre pacientes, antes recusada na DEC-079, com limites explícitos. Cada psicóloga pode ter uma comunidade opcional; pacientes com vínculo ativo de psicologia podem solicitar entrada, e a psicóloga aprova ou recusa. Só maiores de 18 anos participam na primeira versão, por autoconfirmação; não coletamos data de nascimento. Cada pessoa escolhe um apelido, aceita regras e pode optar por aparecer num evento neutro de boas-vindas.
- Membros ativos podem ler o histórico completo aprovado antes de entrarem. Sair bloqueia o acesso, mas a pessoa pode solicitar entrada de novo e, se voltar a ser aprovada, recupera o acesso ao histórico. O fim do vínculo de psicologia bloqueia o acesso imediatamente. A comunidade não integra nem concede acesso aos registros clínicos. A psicóloga pode criar, convidar, aprovar, publicar e comentar somente dentro da comunidade.
- **Moderação:** toda publicação e comentário começa pendente e precisa de revisão humana antes de aparecer. Participantes podem denunciar; a autora ou o autor pode editar (reiniciando a revisão) ou apagar o próprio conteúdo. Rejeição e ocultação registram mensagem privada de motivo. Uma pessoa moderadora da plataforma é explicitamente autorizada por e-mail e precisa ter 2FA ativo; suas rotas só expõem conteúdo da comunidade e nunca perfil clínico ou registros. A psicóloga responsável também pode ler esse conteúdo para moderar seu grupo.
- **Dados e exclusão:** nomes e e-mails da conta não aparecem aos outros pacientes. A exclusão da conta do paciente remove seu conteúdo. A exclusão da conta da psicóloga remove a comunidade e todo o conteúdo em cascata. O banco guarda a confirmação de maioridade e o aceite das regras, sem data de nascimento.
- **Privacidade:** nova área `community`, com aceite da versão `2026-11.8`; aviso de privacidade explica conteúdo, apelido, visibilidade e revisão humana. O card de novidade é `2026-11-comunidade`.
- **Regra de autorização:** nova exceção isolada para conteúdo comunitário, fora de `/therapist/patients`; não altera a proibição de escritas em dados clínicos. A moderação não é um perfil administrativo geral.
- **Motivo:** oferecer apoio entre pessoas acompanhadas pela mesma profissional, preservando pseudonimato entre pacientes, entrada consentida, mediação antes da publicação e limites claros de acesso.
- **Limite conhecido:** maiores de 18 anos é uma escolha conservadora para a primeira versão, não uma conclusão de que a lei proíbe a participação de adolescentes. A maioridade é autodeclarada, não verificada por documento. O evento de entrada aparece apenas no feed, sem push/e-mail; o funcionamento exige revisão humana ativa. O histórico completo é carregado sem paginação e pode ficar pesado se a comunidade crescer. Sem painel de gestão de denúncias fora da fila dedicada e sem moderação automatizada nesta etapa.

## DEC-114 — Remédios, mudanças e o que o paciente sente (API)
- **Decisão (#171, desenho aprovado pelo usuário em 19/11/2026, pela prática comum da psiquiatria):**
  - **anotações do paciente, sem catálogo** (`Medication`, `MedicationChange`, `Symptom` e
    `SymptomCheck`): o remédio tem nome e horário; a dose e o "em uso" saem da **linha do tempo** de
    mudanças com data (`COMECOU`, `MUDOU_DOSE` com a dose nova, `PAROU` sem dose), que começa com um
    `COMECOU` criado junto com o remédio e precisa fazer sentido (409 `MEDICATION_TIMELINE_INVALID`);
  - **o que o paciente sente**: descrição curta, começo, "já passou" e observação, com a ligação
    opcional a um remédio, que não afirma que o sintoma é dele. **"Como está agora"** guarda a
    intensidade de 0 a 10 num dia (uma por dia, dentro do período do sintoma), para a evolução do começo
    para o uso contínuo. O "começo ou uso contínuo" é só a conta dos dias desde a última mudança do
    remédio ligado (`sinceChange`), feita na leitura, sem corte clínico;
  - nada no futuro (400 `DATE_IN_FUTURE`) nem antes de 1950; tetos por conta (50 remédios, 100
    mudanças por remédio, 300 sintomas, 400 dias por sintoma), com a conta travada na escrita; o
    paciente edita e apaga tudo, porque não são registros finais;
  - **caixa nova no vínculo** (`MEDICATIONS`), fechada para todas as profissionais, inclusive nos
    vínculos que já existiam. A caixa `MEDICATION` continua só com o "tomou como combinado?": ampliá-la
    mostraria o nome dos remédios a quem só liberou a adesão. A profissional (psiquiatra, ou psicóloga se
    o paciente liberar para ela) só lê, em
    `GET /therapist/patients/:patientId/medications`, com a caixa e o aceite dela;
  - **resumo do período (DEC-100)**: o bloco Remédios só com números e datas (remédios em uso, mudanças
    com data e tipo, sintomas novos e que passaram, a maior intensidade), sem texto do paciente;
  - a opção "Anotar meus remédios e o que sinto" (`listsMedications`, desligada) só esconde a seção;
  - área nova no aviso de privacidade (`2026-11.9`, `medications`), conhecida na API e atual só no PR
    das telas (DEC-115); dose, horário, notas, datas e a ligação entram no `SENSITIVE_KEYS` (regra 7).
- **Motivo:** quem faz tratamento psiquiátrico precisa contar o que toma, o que mudou e o que sente
  entre consultas espaçadas, e separar o efeito do começo do efeito do uso contínuo. Guardar só o que o
  paciente conta, sem avaliar nada, mantém o Faísca longe de conduta médica.
- **Limite conhecido:** sem alerta para a profissional, de propósito. Os sintomas novos e as mudanças
  no "Para ler" (aprovados) ficam para depois da paginação do "Para ler" (#216), que mexe nos mesmos
  arquivos; as telas, o texto do aviso e a novidade `2026-11-remedios` vêm na DEC-115. As escritas
  ainda não têm o limite por minuto do #216.

## DEC-115 — Remédios, mudanças e o que o paciente sente (telas) e aviso de privacidade versão 16
- **Decisão (#171, sobre a API da DEC-114, desenho e textos aprovados pelo usuário em 19/11/2026):**
  - **na aba Sono e humor**, sem aba nova (as abas do paciente já estão no limite): as seções **"Meus
    remédios"** e **"O que tenho sentido"**, só para quem liga "Anotar meus remédios e o que sinto" em
    Conta → Sono e humor (desligado; desligar só esconde). Os remédios que pararam ficam recolhidos em
    "Remédios que já tomei";
  - **as janelas**: anotar e editar remédio (a dose muda só por "Registrar mudança", para a data ficar
    anotada), registrar e editar mudança ("Mudou a dose" e "Parei"; num remédio parado, só "Voltei a
    tomar"), anotar e editar o que sente (com "Começou depois de algum remédio ou mudança?", com "Não
    sei, ou nenhum"), "Como está agora?" (a intensidade num dia) e "Já passou". Todas lembram
    "Mudanças no remédio, só com quem receitou." e as do que se sente trazem o texto de cuidado ("não
    avalia remédios nem sintomas", "Em emergência, ligue 192 (SAMU)");
  - **no cartão**: "Desde 10/11 · 5 dias depois de mudar a dose de X" e a evolução "7 → 5 → 3", com as
    datas. Nada de "efeito colateral", alerta ou cobrança;
  - **no gráfico de sono e humor**: uma linha pontilhada no dia de cada mudança do período, com o texto
    ao tocar e na tabela "Ver os números"; na profissional, só com as duas caixas;
  - **o cartão "Sono e humor de hoje"** ganha "Anotar o que estou sentindo", para quem ligou a opção;
  - **a profissional**: a aba Sono e humor aparece com qualquer uma das três caixas; com "Remédios e o
    que sinto", a seção "Remédios e o que sente", só leitura, em terceira pessoa ("Anotações de [nome],
    sem avaliação do Faísca."). No Resumo do período, o bloco "Remédios e o que sinto" só com números e
    datas;
  - **Conta → "O que [nome] pode ver"**: a caixa "Remédios e o que sinto (nome, dose, mudanças e o que
    sente)";
  - **aviso de privacidade versão 16** (`2026-11.9` vira a atual): cita os remédios, as mudanças e o que
    a pessoa sente em "O que guardamos", em "Para quê" e em "Quem vê"; sai "O Faísca não guarda o nome
    nem a dose de nenhum remédio.";
  - **novidade `2026-11-remedios`**, para pacientes e profissionais.
- **Motivo:** fechar a #171 sobre a API da DEC-114 e trocar a versão do aviso no mesmo PR que mostra o
  texto, para ninguém aceitar o que ainda não leu.
- **Limite conhecido:** os sintomas novos e as mudanças no "Para ler" continuam esperando a paginação
  do "Para ler" (#216). Nos minutos em que o front novo já está no ar e a API ainda não, o aceite da
  versão 16 responde que o aviso mudou, até a API subir (como nas versões anteriores, DEC-056).

## DEC-116 — Override da `effect` na CLI do Prisma (19/11/2026)
- **Decisão:** `overrides` no `backend/package.json` também para `effect` (^3.22.5), no mesmo padrão da
  DEC-038. O alerta GHSA-7589-6fvf-x4pw (ReDoS em `Schema.TemplateLiteral`, `effect` até 3.22.0) chega
  pelo `@prisma/config` do Prisma 7.10, que fixa a 3.20.0 (inclusive na 7.10.1, a mais nova), e fazia
  o CI `audit (backend)` falhar em todo PR. O conserto sugerido pelo npm era voltar para o Prisma 6.
- **Motivo:** destravar o CI sem trocar o Prisma. O alerta não era alcançável pelo app: a `effect` só
  serve para a CLI ler o `prisma.config.ts` (no build, no `postinstall` e no pre-deploy), o runtime
  não a carrega e o `@prisma/config` não usa `TemplateLiteral`. Validar, gerar o client e aplicar as
  migrations continuam funcionando (revisor-seguranca).
- **Limite conhecido:** a versão forçada não é a que o Prisma testou. Remover o override quando o
  `@prisma/config` pedir `effect` 3.22.1 ou mais nova (conferir com `npm ls effect` a cada
  atualização do Prisma), e olhar o primeiro pre-deploy no Railway depois do merge.

## DEC-117 — Paciente vê quando a profissional leu (API)
- **Decisão (#130):**
  - o "Lido" continua sendo da profissional (DEC-057), mas ela pode **mostrar ao paciente** quando os
    dois ligam, cada um no seu lado. A escolha é **por vínculo**: a psicóloga e a psiquiatra
    respondem cada uma ao pedido que é para ela;
  - três colunas novas em `TherapistLink`: `readReceiptsRequestedAt` (o paciente pediu),
    `readReceiptsSharedAt` (ela ativou) e `readReceiptsNotNowAt` (ela respondeu "Agora não"). Um
    CHECK garante que ela só responde a um pedido e nunca ativa e recusa ao mesmo tempo. Vínculo novo
    começa desligado; desfeito, tudo para de valer;
  - **paciente** (`requireAuth`, `requirePatient`, aceite da área `readReceipts`):
    `PUT /link/:linkId/read-receipts` com `{ requested }` liga ou desliga o pedido (vínculo de outra
    pessoa ou desfeito → 404). Desligar zera os três campos, então um pedido novo volta a esperar a
    resposta dela. `GET /read-receipts` devolve `{ receipts: [{ type, id, readAt, kind }] }`;
  - **profissional**: `PUT /therapist/read-receipts/:patientId` com `{ shared }`, num prefixo próprio
    como as marcas (sessão → perfil → vínculo ativo → aceite da área). `true` ativa; `false` é o
    "Agora não" ou o desligar. Sem pedido do paciente → 409 `READ_RECEIPTS_NOT_REQUESTED`. É **mais
    uma exceção estreita da regra 1**: grava só a preferência dela no vínculo, nunca dado do
    paciente; `/therapist/patients/...` continua com o `onlyReads` antes de tudo;
  - o paciente só recebe a leitura quando: os dois lados estão ligados; o aceite dela cobre o recurso
    e a área; ele libera hoje a área para ela; e a marca está **em dia** (LIDO). Um registro que mudou
    depois da leitura (ATUALIZADO) não mostra nada até ela ler de novo, para "Lido em 12/11" não
    parecer que ela leu a versão nova. A resposta traz o tipo da profissional (`kind`), nunca quem é,
    e nunca o que falta ler. Desmarcar como lido tira a data da tela do paciente na hora. Só contam as
    leituras do vínculo atual (`readAt` a partir do `createdAt` do vínculo): desfeito e refeito com a
    mesma profissional, começa sem leituras visíveis;
  - o paciente **nunca vê a recusa**: `GET /link` traz `readReceipts` como `OFF`, `REQUESTED` ou `ON`,
    e "Agora não" continua `REQUESTED`. `GET /links/patients` traz para ela `OFF`, `PENDING`,
    `NOT_NOW` ou `ON`, para o aviso do pedido e o botão na página do paciente, e `OFF` enquanto o
    aceite dela não cobre o recurso (revisor-regras e revisor-seguranca);
  - nova versão `2026-11.10` do aviso de privacidade, com a área `readReceipts`: conhecida na API e
    atual só no PR das telas (DEC-118), como nas DEC-064/065. Sem a área, as rotas respondem 403
    `PRIVACY_CONSENT_REQUIRED`;
  - sem notificação do pedido por e-mail ou push: o pedido aparece só no app, até a #82/#32;
  - o módulo `read-receipts` só importa `READ_TYPES` e `readStatusOf` do `read-marks`, com o mapa das
    áreas repetido, para não colidir com o #216, que reescreve o `read-marks.service`.
- **Motivo:** o paciente pediu para saber se a psicóloga viu o que ele escreveu, mas o "visto" pode
  pesar dos dois lados: a ansiedade do "ainda não leu" na semana difícil e a pressão sobre quem lê na
  véspera da consulta. Por isso as duas pessoas precisam querer, o paciente só vê o que já foi lido,
  sem contagem do que falta, e a resposta dela fica invisível para ele. A marca é um dado de trabalho
  dela (DEC-057); mostrá-la é uma escolha dela, por paciente.
- **Limite conhecido:** `GET /read-receipts` lê todas as marcas de cada profissional ativa e filtra na
  memória, como o contador da DEC-057; com poucos registros por paciente, é suficiente por ora. O
  mapa das áreas está repetido em `read-receipts.service.ts`: depois do #216, juntar com o do
  `read-marks.service`. O paciente pode desligar e ligar o pedido sem limite, e cada pedido novo volta
  a aparecer para ela: sem notificação é só o aviso no app, mas, se o pedido um dia gerar e-mail ou
  push (#82, #32), precisa de limite de tentativas.

## DEC-118 — Paciente vê quando a profissional leu (telas) e aviso de privacidade versão 17
- **Decisão (#130):**
  - **paciente, em Conta**, no cartão de cada profissional, abaixo do que ela pode ver: a caixa
    **"Quero ver quando [nome] ler os meus registros"**, com o estado logo abaixo, numa região viva:
    desligado ("Se [nome] também ativar, você vê nos seus registros a data em que cada um foi lido.
    Nunca aparece o que falta ler."), **"Pedido enviado. Quando [nome] ativar, você passa a ver."** e
    **"Ativo. Nos seus registros, aparece a data em que [nome] leu cada um."**. A dica fica fora do
    `<label>`, para não entrar no nome da caixa. Sem o aceite da versão nova, o cartão pede "Ler e
    aceitar", com o aceite da área;
  - **paciente, nos registros**: uma linha discreta no fim do cartão de Pensamentos, Tensão, Ação,
    registros de Meus Planos, Tarefas respondidas e no "Sobre mim": **"Lido pela sua psicóloga em
    12/11"**, ou "Lido pela sua psicóloga em 12/11 e pela sua psiquiatra em 13/11". Texto muted, sem
    ícone nem cor. Sem leitura, o cartão não diz nada: nunca "não lido". Um só pedido
    (`GET /read-receipts`) para a tela inteira, e nem isso sem o aceite. Desfazer o vínculo, mudar as
    áreas ou o pedido recarregam as leituras na hora (revisor-seguranca);
  - **profissional, em "Meus pacientes"**: um cartão por pedido esperando resposta, **"[nome] gostaria
    de ver quando você lê os registros"**, com o que acontece se ativar, a garantia de que o paciente
    não fica sabendo do "Agora não", e os botões **"Ativar para [nome]"** e **"Agora não"**. Some
    depois da resposta, e o foco vai para uma confirmação sempre montada (região viva), e não para o
    começo da página. Sem o aceite da versão nova, "Ler e aceitar" no lugar dos botões. O texto usa o
    nome, e não "dele" ou "dela": o gênero do paciente não é informado;
  - **profissional, na página do paciente**, abaixo do cabeçalho: o mesmo pedido enquanto espera; ativo,
    "[nome] vê a data em que você marca um registro como lido." e **"Parar de mostrar para [nome]"**;
    depois do "Agora não", a lembrança do pedido e "Ativar para [nome]";
  - **aviso de privacidade versão 17** (`2026-11.10`), agora a atual: em "O que guardamos", o pedido e a
    resposta; em "Quem vê", a marca deixa de ser "só dela" e passa a "dela: a outra profissional nunca
    a vê", com quando o paciente vê a data e que qualquer um desliga. Novo aceite, com a área
    `readReceipts` ("a opção de ver quando a profissional lê os registros");
  - **novidade `2026-11-lido-paciente`, só para paciente**: é ele quem pede, e a profissional fica
    sabendo pelo cartão do pedido. Atalho para Conta;
  - `db:seed-dev`: a paciente dev pede, e o pedido espera a resposta da terapeuta dev.
- **Motivo:** o paciente decide em Conta, onde já escolhe o que cada profissional vê; a profissional
  responde onde já trabalha. A linha nos cartões é pequena de propósito: informa sem virar cobrança, e
  some quando o registro muda, até ela ler de novo (DEC-117).
- **Limite conhecido:** sem notificação do pedido (#82, #32): a profissional só vê o pedido ao abrir o
  app. O nome vem do primeiro nome da conta, então duas pessoas com o mesmo primeiro nome aparecem
  iguais no cartão do pedido; o cartão de cada paciente na lista logo abaixo desfaz a dúvida.

## DEC-120 — Datas com o ano quando são de outro ano (20/11/2026)
- **Decisão:** as datas curtas do app (dd/mm, o dia por extenso, o dia curto, a semana e a data e
  hora do vínculo) ganham o ano quando a data é de outro ano que não o atual, no fuso do app, para o
  passado e para o futuro. Os rótulos dos eixos dos gráficos ficam sem o ano. A regra fica nas
  funções de `features/activities/week.ts` e `features/links/link-format.ts`, e não em cada tela. Os
  remédios e o que a pessoa sente continuam com o ano sempre (#241). Duas peças acompanham: na busca
  nos registros, um título com o ano separa os resultados quando são de mais de um ano; no cabeçalho
  do período, ao voltar 1 ano ou mais, uma linha "há 1 ano"/"há N anos".
- **Motivo:** o Faísca guarda os registros até a pessoa apagar, então o histórico atravessa anos e
  "15/09" passa a ser ambíguo. O gatilho é o ano diferente, e não "completar um ano", para a virada
  já ficar clara (um registro de 20/12 visto em janeiro). Os eixos mostram uma semana e já têm o
  período no título; o ano neles só apertaria o gráfico no celular. O "há N anos" é só orientação:
  num app de saúde mental, não trazemos registros antigos de volta sem a pessoa pedir.
  Por ser orientação sobre um período passado, e não distância até uma consulta, ele aparece também
  com **Sem pressão de tempo** ligado, de propósito.
- **Limite conhecido:** o "Para ler" da profissional segue com a regra das datas, mas sem título por
  ano, para não colidir com a paginação do PR #216. O resumo do período segue dd/mm, com a regra.

## DEC-121 — Aumenta o limite da palavra do dia (21/11/2026)
- **Decisão:** `moodWord` passa de 40 para até 120 caracteres. O campo continua opcional e com texto
  livre; pode guardar uma palavra ou uma frase curta. O limite fica alinhado na interface, API e
  restrição do banco. A migration altera a constraint com uma migration nova, sem editar a DEC-107
  nem a migration já aplicada.
- **Motivo:** 40 caracteres não comportavam frases curtas que descrevem melhor o humor do dia, como
  a que o usuário tentou registrar.
- **Limite conhecido:** segue sendo um campo breve, não um espaço para relato longo; o resumo do
  período continua sem exibir a palavra ou frase.

## DEC-119 — Avisos por e-mail de novidades importantes (20/11/2026)
- **Decisão (#231):**
  - reutilizar os mesmos IDs e públicos do card e do histórico (DEC-054, DEC-058, DEC-060). A
    campanha entra no código da API, mas só é liberada por `ANNOUNCEMENT_EMAIL_RELEASES` depois de
    o front estar no ar. A API grava a data real da liberação uma vez, e o agendador verifica os
    envios a cada cinco minutos;
  - somente novidades importantes cadastradas com texto próprio de e-mail são enviadas. Correções
    pequenas, conteúdo técnico e novidades antigas continuam apenas dentro do app. A mensagem sai
    individualmente, em até cinco minutos da publicação; não há digest, cópia para outros
    destinatários nem rastreamento de abertura;
  - só recebe quem tinha conta antes da publicação, confirmou o e-mail, tem perfil dentro do público
    da novidade e estava com a preferência ativa na data da publicação. Contas criadas depois não
    recebem mensagens anteriores. Novidades antigas não são convertidas em campanhas quando o
    recurso é ligado;
  - `User.announcementEmailsEnabled` começa `true`, conforme a decisão do usuário de começar todos
    os avisos ligados, e `Conta → Novidades por e-mail` permite desligar ou reativar. A preferência
    é separada de lembretes, alertas de acesso e mensagens transacionais de conta; desligá-la nunca
    bloqueia esses e-mails necessários;
  - `AnnouncementRelease` registra a publicação e `AnnouncementEmailDelivery` registra o estado por
    pessoa e novidade, com chave única, tentativas e reserva de envio. O Resend recebe a mesma chave
    de idempotência em cada repetição. Há até 10 tentativas, espaçadas em cinco minutos, antes de
    23 horas da primeira tentativa; depois disso o envio fica `FAILED`, sem risco de repetir uma
    mensagem após a expiração da chave do provedor;
  - assunto e texto são fixos no código e neutros; não interpolam nome, e-mail, papel, vínculo ou
    conteúdo do paciente. A mensagem leva à preferência em Conta. Falha deixa o card e o histórico
    dentro do app disponíveis;
  - **sem nova versão do aviso de privacidade:** a preferência usa o endereço já cadastrado e o
    texto de produto não trata de dados de saúde. A tela explica o conteúdo, a finalidade e como
    desligar antes da escolha.
- **Motivo:** alcançar quem não abre o app, mantendo as novidades no mesmo cadastro e separando os
  avisos de produto dos e-mails necessários à conta. O passo explícito de liberação evita que uma
  publicação antecipada da API dispare e-mails antes de a novidade aparecer no front.
- **Limite conhecido:** a campanha só começa quando alguém libera seu ID no Railway após confirmar
  que o front está no ar. Se a API ficar fora por mais de 23 horas após uma tentativa, o e-mail não
  é repetido automaticamente; a novidade continua disponível dentro do app. Como o envio ao
  provedor é externo ao banco, um opt-out feito depois da última checagem e durante a chamada pode
  deixar uma mensagem já em trânsito.

## DEC-122 — Revisão opcional da própria comunidade pela psicóloga (22/11/2026)
- **Decisão (#251):**
  - a revisão da psicóloga começa desligada e só pode ser ativada por ela para a própria comunidade, com verificação em duas etapas ativa. Ela pode desligar a opção quando quiser;
  - ativada, a psicóloga pode aprovar, recusar ou ocultar publicações e comentários de pacientes do grupo. Não revisa conteúdo escrito por ela nem denúncias relacionadas ao próprio conteúdo; esses casos ficam com a plataforma;
  - a moderação da plataforma continua disponível para todas as comunidades e assume quando a opção está desligada ou quando o 2FA da psicóloga não está ativo. Reativar o 2FA restaura a escolha da psicóloga, se ela não tiver desligado a opção;
  - antes de pedir entrada, o paciente vê quem revisa e aceita essa regra. Cada mudança efetiva de revisor gera um evento no feed dos membros ativos; se a mudança vier do estado do 2FA, o evento é reconciliado quando um membro abre a comunidade. A fila e as respostas privadas não dão à psicóloga acesso a registros clínicos;
  - não há nova área nem versão de aviso de privacidade: a revisão continua tratando somente do conteúdo que a pessoa escolheu publicar na comunidade, já coberto pela área `community` e pelas regras aceitas na entrada.
- **Motivo:** permitir que a psicóloga acompanhe o espaço opcional do próprio grupo, sem obrigá-la a moderar nem retirar da plataforma a função de retaguarda. A exigência de 2FA e a revisão pela plataforma de conteúdo da própria psicóloga reduzem riscos de acesso indevido e conflito de interesse.
- **Limite conhecido:** se o 2FA mudar, a transição é avisada no feed quando um membro ativo abre a comunidade; não há push nem e-mail. A opção não cria prazo de resposta, alerta de fila ou obrigação de moderação para a psicóloga.

## DEC-123 — Teto de registros por conta, limite de escritas por minuto e paginação no "Para ler" (API)
- **Decisão (#181, achado do `revisor-seguranca` na DEC-094, com escolhas aprovadas pelo usuário):**
  - **teto de 5000 registros por conta em cada área** que ainda não tinha limite: Atividades
    (`ACTIVITIES_MAX`, 409 `ACTIVITIES_LIMIT`), Pensamentos (`THOUGHT_RECORDS_MAX`, 409
    `THOUGHT_RECORDS_LIMIT`), Episódios de tensão (`TENSION_EPISODES_MAX`, 409
    `TENSION_EPISODES_LIMIT`), Ação (`ACTIONS_MAX`, 409 `ACTIONS_LIMIT`) e registros em Meus Planos
    somando todos os planos da conta (`PLAN_ENTRIES_MAX`, 409 `PLAN_ENTRIES_LIMIT`). Tarefas já tem
    500 (DEC-106), Planos tem 30 (DEC-094) e fotos somadas têm 300 (DEC-074, DEC-103);
  - cada teto é conferido dentro de transação depois de travar a conta (`SELECT id FROM "User" WHERE
    id = ... FOR NO KEY UPDATE`), como nas fotos e nos planos: pedidos concorrentes não passam juntos
    do limite, e no registro de plano a trava da conta vem sempre antes da trava do plano (`FOR SHARE`);
  - **limite de 30 escritas por minuto por conta** (`createRecordWriteLimit`, `key: 'user'`) nas rotas
    de escrita de registros de cada área (Atividades, Pensamentos, Tensão, Ação, Meus Planos, Tarefas,
    Sono e humor, Sobre mim e marcas de leitura da profissional);
  - **paginação com cursor no "Para ler"** (`GET /therapist/patients/:patientId/unread`): a API lê
    primeiro apenas os metadados leves (`id`, datas de referência e `updatedAt`) das áreas que a
    profissional pode ver, calcula os contadores totais (`counts` continua trazendo o total geral de
    cada área liberada), ordena todos os registros pendentes do mais antigo ao mais novo (`(date,
    sortAt, type, id)`) e carrega o texto completo de no máximo **50 registros por vez**
    (`UNREAD_PAGE_SIZE = 50`), devolvendo `nextCursor: string | null` (base64url validado no Zod;
    cursor malformado retorna 400). Como o filtro compara a posição `(date, sortAt, type, id)` em vez
    de buscar o índice do registro no banco, marcar itens da página anterior como lidos antes de pedir
    a página seguinte não pula nem repete registros.
- **Motivo:** sem teto por conta nem página no "Para ler", uma sessão roubada ou um script conseguia
  gravar milhares de registros de até ~100 kB, fazendo o banco crescer sem controle e levando a
  resposta do `GET .../unread` a dezenas de MB de uma vez na memória da API e no navegador da
  profissional. 5000 registros por área equivalem a anos de uso diário intenso, e 50 itens por página
  mantêm a resposta leve sem mudar o formato dos campos que o front já consome (DEC-056).
- **Limite conhecido:** o botão "Carregar mais" na visão "Para ler" do front entra no PR seguinte
  (`feat/paginacao-para-ler-telas`); até lá, a tela mostra os 50 registros mais antigos para ler e os
  contadores continuam mostrando o total geral. As listas por período das abas da profissional continuam
  limitadas pela janela de até 92 dias (DEC-033), sem cursor próprio.


## DEC-124 — Guia público “Como funciona” (#140) (22/11/2026)
- **Decisão:**
  - publicar uma página acessível sem login em `/como-funciona`, com links em Entrar, Cadastro,
    Conta e no rodapé, mais um link “Ajuda” no cabeçalho das telas autenticadas para encontrá-la
    durante o uso do app. As seções têm âncoras navegáveis e o foco acompanha a seção aberta;
  - explicar o vínculo e as permissões, as áreas do paciente, as ferramentas para profissionais,
    a instalação do PWA, segurança e privacidade, o ditado do teclado e dúvidas frequentes, sem
    oferecer orientação clínica;
  - incluir capturas de telas com dados fictícios e a data da captura. O passo a passo em texto é
    a referência quando a interface mudar;
  - cada seção clínica termina com “Na dúvida, converse com a sua psicóloga”. Uma psicóloga deve
    revisar essas descrições antes da página entrar em produção;
  - publicar `suporte@minhafaisca.com.br` como contato e manter o mesmo endereço em
    `/.well-known/security.txt` para comunicação de possíveis falhas de segurança;
  - revisar esta página no mesmo PR sempre que uma mudança alterar áreas, vínculo, permissões,
    compartilhamento, privacidade, segurança, instalação, telas ou dúvidas frequentes descritas.
- **Motivo:** explicar o produto e o compartilhamento de forma acessível antes do cadastro, reduzir
  dúvidas sobre o vínculo e tornar visíveis as práticas de privacidade e segurança sem substituir o
  aviso de privacidade formal nem o acompanhamento profissional.
- **Limite conhecido:** as capturas podem ficar desatualizadas e os nomes ou a posição das opções de
  instalação variam por aparelho e navegador. O texto não é orientação clínica; a página só deve
  entrar em produção depois da revisão profissional das descrições clínicas.

## DEC-125 — Mensagens privadas com a profissional (#219)

- **Decisão:** usar uma conversa de texto por vínculo ativo entre paciente e psicóloga ou psiquiatra.
  As duas pessoas precisam aceitar o aviso `2026-11.11`. Cada mensagem tem assunto (logística ou
  dúvida breve), texto de até 2.000 caracteres, autoria e data, sem confirmação de leitura.
  As rotas próprias de mensagens permitem enviar conteúdo da conversa, sem acesso extra nem
  alterações em registros clínicos. Encerrar o vínculo bloqueia envio, leitura e exportação para
  ambos. Um novo vínculo começa outra conversa. Excluir uma das contas apaga a conversa do banco
  ativo, com o prazo de expiração das cópias de segurança vigente.
- **Avisos:** e-mail e push de mensagens começam ligados, com controles separados na própria
  conta. Push requer permissão do navegador. O aviso externo contém só texto neutro e endereço
  para abrir Mensagens. Novos perfis de paciente também começam com os lembretes de manhã e noite
  ligados. As escolhas de lembrete dos perfis existentes são preservadas.
- **Motivo:** facilitar a comunicação entre consultas e manter o conteúdo no espaço de acesso
  restrito de cada vínculo.
- **Limite conhecido:** conversa assíncrona, sem anexos, prazo fixo de resposta ou atendimento de
  urgência. A falha de um aviso externo não afeta a mensagem salva. O download em JSON cobre a
  conversa acessível. A exportação geral da conta continua na #88.

## DEC-126 — Seletor das ligações por ciclos, com filtros e busca (#260)

- **Decisão:** ao ligar registros, o seletor passa a mostrar uma janela de **4 ciclos da consulta**
  (ou, sem agenda, 4 semanas de segunda a domingo), começando no ciclo do registro aberto, com setas
  para os 4 anteriores ou seguintes, até o ciclo de hoje. Os registros aparecem numa **lista de
  cartões** agrupada por ciclo (tipo, data e até 2 linhas do texto), no lugar do menu suspenso, como
  um grupo de opções acessível. Filtros por tipo ("Plano" junta o plano e os registros dele), "Ir
  para uma data" e os registros já ligados escondidos. A **busca no texto** reaproveita a busca da
  #152 (termo no corpo do POST, fora dos logs) e olha os últimos 12 meses, por data, com "Ver mais";
  enquanto ela está ativa, as setas somem.
- **Motivo:** com meses de uso, a lista de 14 dias para cada lado num menu suspenso cresce demais e
  corta o texto. O ciclo é a unidade da terapia (DEC-049/050), e a busca da #152 já resolve o termo
  sensível e a paginação. Sem mudança na API.
- **Limite conhecido:** na busca, "Plano" encontra os registros do plano (que incluem o título), não
  o plano sozinho; "Sobre mim" não entra, porque não é ligável. Se os textos forem criptografados no
  banco (#138), a busca precisa ser revista.

## DEC-127 — Mensagens: aviso de mensagem nova e prévia na lista (#263)

- **Decisão:** cada pessoa do vínculo tem o próprio "visto" da conversa (`patientMessagesSeenAt` ou
  `therapistMessagesSeenAt`): a hora da mensagem mais recente que ela abriu, gravada pelo app ao
  abrir a conversa (`PUT /messages/:linkId/seen`), só avançando. Com ele, o app mostra um selo no
  menu ("Mensagens •", `GET /messages/unread`) e "Nova" na conversa, mais uma prévia de até 80
  caracteres e a data da última mensagem na lista, só dentro do app e só para quem participa. O aviso
  de urgência passa a citar o CVV (188) e o SAMU (192). O aviso de privacidade ganha a versão
  `2026-11.12`, sem área nova, que cita o "visto". O registro apontado (DEC-128) entra numa versão
  própria, junto com a #264, para o aviso nunca descrever algo que ainda não está no ar.
- **Motivo:** quem desliga e-mail e push não sabia que tinha mensagem. Selo não é recibo de leitura:
  a API nunca devolve o "visto" de uma pessoa para a outra (DEC-125 continua valendo), e os testes
  conferem isso. A profissional grava só a própria coluna no vínculo, como as marcas de "Lido"
  (exceção registrada na regra 1).
- **Limite conhecido:** o selo se atualiza quando o app consulta (ao abrir e a cada poucos segundos
  nas Mensagens), não em tempo real. Push e e-mail continuam neutros (regra 3).

## DEC-128 — Mensagens: assunto "Sobre um registro" (#264)

- **Decisão:** um terceiro assunto, "Sobre um registro", em que o paciente aponta um registro dele
  (escolhido pelo seletor da DEC-126) só das áreas liberadas para aquela profissional e cobertas
  pelos aceites dos dois. A mensagem guarda só a referência (tipo e id), nunca uma cópia do texto; a
  API confere o acesso a cada leitura e, sem ele, mostra "Registro indisponível". A profissional
  escolhe em Conta se recebe esse assunto ("Receber mensagens sobre registros", ligado por padrão).
  Push e e-mail continuam neutros. O aviso de privacidade ganha uma versão própria (a próxima livre,
  reservada no PR da #264) citando o registro apontado.
- **Motivo:** apontar o registro evita explicar "aquele pensamento da quinta". A opção da
  profissional e uma dica na tela ajudam a manter o conteúdo clínico na consulta (motivo da DEC-125).
- **Como:** `PrivateMessage` ganha `recordType` e `recordId` (CHECK: só e sempre no assunto
  `REGISTRO`) e `User.messageRecordTopicsEnabled`. O paciente só aponta registro próprio, de tipo
  liberado para aquela profissional; ela só responde sobre um registro que ele já apontou na
  conversa. A lista de conversas diz ao paciente se a profissional aceita o assunto e quais tipos
  ele pode apontar. As regras de acesso dos registros ficam num módulo comum com as ligações
  (`record-links/record-access.ts`).
- **Detalhes das revisões:** Sono e humor e Remédio do dia ficam na mesma linha do dia, e o dia só
  conta como registro da caixa que tem dado dela (com só "Sono e humor" liberada, um dia só com o
  remédio não aparece). Se a profissional desligar a opção, ela ainda responde sobre um registro
  apontado antes, para não cortar a conversa no meio; o paciente é que deixa de poder apontar novos.
  A API conhece a versão `2026-11.13` antes das telas (o front é publicado minutos antes), como na
  `2026-11.12`; o que a profissional vê pela mensagem ela já veria na área liberada.
- **Limite conhecido:** o cartão mostra só o começo do título; o conteúdo completo continua na área
  do registro, com as permissões de sempre. Apagar o registro deixa a mensagem com "Registro
  indisponível".
## DEC-129 — Corrigir uma Ação no dia da avaliação (#233)

- **Decisão:** a pessoa pode corrigir a própria Ação avaliada até a meia-noite do dia de
  `evaluatedAt`, no fuso America/Sao_Paulo. A data da Ação pode ser mantida ou corrigida dentro
  da janela usada para registrar uma ação já feita. A nova rota `PATCH /actions/:id/evaluation`
  preserva estado, data da avaliação e prazo das fotos. Exclusão continua bloqueada, assim como
  a edição de uma Ação não realizada. A profissional só lê. Exceção de edição à DEC-051.
- **Motivo:** permitir corrigir um toque acidental ou um detalhe percebido depois de avaliar.
- **Limite conhecido:** a correção atualiza `updatedAt` e segue a indicação de registro atualizado
  da DEC-057. A janela curta é suficiente nesta etapa e não há cópia do conteúdo anterior.

## DEC-130 — Atalhos nos Meus registros (#274)

- **Decisão:** em Conta → Personalizar início, o paciente pode fixar até três atalhos
  nos Meus registros e restaurar o início sem atalhos. As escolhas ficam no navegador,
  separadas por conta, com apenas identificadores fixos de navegação.
- **Motivo:** facilitar o acesso às ações frequentes sem ocupar espaço para quem prefere
  manter a tela inicial como está.
- **Limite conhecido:** a preferência não sincroniza entre aparelhos. Os atalhos usam as
  telas existentes e seus controles de acesso.

## DEC-131 — Organização dos cartões do início (#273)

- **Decisão:** o paciente pode mostrar, esconder e ordenar Avisos, Consultas e Sono e humor de hoje
  em Conta. Também pode iniciar Meus registros com o gráfico de atividades recolhido e restaurar
  a organização padrão. Avisos de vínculo, atalhos e a lista de registros ficam em seus próprios lugares.
- **Motivo:** deixar o início mais fácil de consultar conforme a rotina de cada pessoa.
- **Limite conhecido:** a preferência é local ao navegador e separada por conta, como na DEC-130.

## DEC-132 — Cor de destaque com prévia (#271)

- **Decisão:** em Conta, a pessoa pode escolher Azul oceano, Roxo lavanda, Terracota ou a cor da
  paleta. A prévia afeta os botões e links e é descartada ao sair sem salvar. A escolha salva fica
  neste navegador, separada por conta.
- **Motivo:** ampliar a personalização com opções de contraste conferido em claro e escuro.
- **Limite conhecido:** a paleta Alto contraste mantém suas cores. A escolha não altera as cores
  dos alertas e a escala de notas.

## DEC-133 — Preferências em páginas próprias na Conta (#278)

- **Decisão:** Conta dá acesso a Personalização, Acessibilidade e Notificações, cada uma com página
  própria. Perfil, vínculos e segurança continuam na página principal. Os links antigos de
  lembretes e novidades por e-mail levam à seção correspondente de Notificações.
- **Motivo:** facilitar a localização dos ajustes e reduzir a rolagem na página Conta.
- **Limite conhecido:** os ajustes usam as preferências e permissões existentes. As opções de
  organizar o início e configurar lembretes continuam disponíveis para quem tem perfil de paciente.

## DEC-134 — Convite para conhecer o Faísca pela Conta (#227)

- **Decisão:** em Conta, qualquer pessoa autenticada pode abrir o menu de compartilhamento do aparelho
  ou copiar um convite para conhecer o Faísca. O convite usa texto fixo e o endereço público
  `https://minhafaisca.com.br/como-funciona`, sem dados da conta ou rastreamento individual. O app
  não registra nem envia o compartilhamento ao servidor. O aviso de privacidade mantém a versão atual.
- **Motivo:** facilitar a divulgação do app e explicar como ele pode apoiar conversas na terapia
  entre consultas, sem expor quem fez o convite.
- **Limite conhecido:** cada aparelho oferece seus próprios destinos. Onde a cópia automática não
  estiver disponível, a mensagem pode ser selecionada e copiada manualmente.

## DEC-135 — Som e vibração ao salvar, desligados e guardados no aparelho (#93, #272) (23/11/2026)

- **Decisão:** em `Conta › Acessibilidade`, a seção **Sons e vibração** oferece um som curto ao salvar,
  com três opções para o registro (Gota, Sino suave e Madeira), volume Baixo, Médio ou Alto e um
  "Ouvir" para cada som antes de ligar. Ao concluir uma atividade, o som é sempre o das duas notas
  subindo (mi e si, #93). A vibração leve é uma escolha separada, só oferecida no aparelho que vibra
  pelo navegador. Tudo começa **desligado** (revê a escolha "ligado por padrão" da #93) e fica
  guardado **só neste aparelho**, por conta, sem passar pela API. Na primeira vez que o ✓ aparece,
  um convite discreto embaixo do cartão pergunta "Quer ouvir um som suave ao salvar?", com Ouvir,
  Ligar som e Agora não. Ele volta nos próximos registros até a pessoa responder, uma vez por
  aparelho, e não rouba o foco. Os sons são gerados pelo
  navegador (Web Audio), sem arquivo de áudio, têm menos de 1 s e tocam nos mesmos momentos do ✓
  (concluir uma atividade e avaliar uma Ação). O **Menos movimento** não desliga o som: são escolhas
  diferentes.
- **Motivo:** o Faísca é um app de saúde mental, e um som inesperado no trabalho ou numa sala de espera
  chama atenção para o celular da pessoa. Guardar no aparelho permite som no celular e silêncio no
  computador, e a escolha não é dado de saúde, por isso o aviso de privacidade mantém a versão atual.
  As opções seguem o pedido da #272 (escolher e ouvir antes).
- **Limite conhecido:** o iPhone não vibra pelo navegador e respeita o modo silencioso. O navegador só
  toca som depois de um gesto na página, então o áudio é preparado nos toques da página até rodar. Os outros
  registros (Pensamentos, Tensão, "Não aconteceu") ganham o som quando ganharem o ✓ (#93). Em outro
  aparelho a pessoa escolhe de novo.

## DEC-136 — Proteções do repositório no GitHub e atualizações do Dependabot (23/11/2026)

- **Decisão:**
  - A `main` exige PR e os 5 testes do CI (backend, frontend, playwright, migrations e números),
    **também para administradores**. Força e exclusão da `main` ficam bloqueadas.
  - Ficam ligados:
    - a varredura de segredos com proteção no push;
    - o CodeQL (configuração padrão: JavaScript/TypeScript e Actions);
    - os PRs de correção do Dependabot.
  - O `.github/dependabot.yml` atualiza `backend/`, `frontend/`, `tests/`, as ações dos workflows e
    a imagem do `backup/` toda terça. Versões menores e de correção vêm agrupadas num PR por pasta.
  - As ações dos workflows são fixadas pelo SHA do commit, com a versão num comentário, e o checkout
    não guarda o token (`persist-credentials: false`).
  - Cada versão nova espera 7 dias antes de virar PR (`cooldown`). Versão maior vem em PR próprio,
    também nas ações.
  - PR do Dependabot passa pelo CI e pelo `revisor-seguranca`, como os outros, e nunca entra
    sozinho.
- **Motivo:**
  - Três agentes trabalham com o login do dono do repositório. Sem a regra para administradores,
    qualquer um podia mandar código para a `main` sem CI.
  - Fixar as ações pelo SHA impede que uma ação comprometida rode no nosso CI.
  - Atualizar em lotes semanais evita que as dependências envelheçam e acumulem falhas.
- **Limite conhecido:**
  - Risco aceito, acompanhado na #283: o `workbox-build` (só no build) ainda traz um `minimatch`
    antigo.
  - Mudar essas configurações no GitHub é só com o usuário.

## DEC-137 — Quadro da fila no GitHub Projects (24/11/2026)

- **Decisão:**
  - A fila de trabalho fica no quadro
    [Faísca — fila](https://github.com/users/LucasDevRJ/projects/1), ligado ao repositório.
  - **Campos:**
    - **Status:** Ideia, Na fila, Fazendo, Em revisão e No ar;
    - **Agente:** Claude, Codex, Antigravity e Usuário (o que só ele pode fazer);
    - **Prioridade:** Alta, Média e Baixa;
    - **Área:** Paciente, Profissional, Segurança, Infra e Comunidade.
  - **Automação do GitHub:** issue nova entra em Ideia; fechada ou com PR mesclado, vai para No ar.
  - **O que cada agente faz:** move o próprio cartão para Fazendo ao começar e para Em revisão ao
    abrir o PR (AGENTS.md).
  - **O que o usuário decide:** o que vai para Na fila e a prioridade.
  - As etiquetas `agente:*` continuam valendo nas issues.
- **Motivo:**
  - A ordem da fila ficava espalhada em conversas e na memória de cada agente.
  - Com três agentes ao mesmo tempo, o quadro mostra a todos o que está em andamento e a ordem
    decidida pelo usuário.
- **Limite conhecido:**
  - As visões e as automações do quadro se configuram só pela página do GitHub; o `gh` cuida dos
    cartões.
  - Sem o escopo `project` no `gh`, o agente não mexe no quadro e avisa o usuário.

## DEC-138 — Discussions do GitHub para ideias, perguntas, avisos e exploração (24/11/2026)

- **Decisão:**
  - As Discussions do repositório ficam com **quatro categorias**, configuradas pelo usuário na
    página de categorias:
    - **Ideias** (formato aberto): qualquer pessoa escreve;
    - **Perguntas** (formato pergunta e resposta): a resposta certa fica marcada;
    - **Avisos** (formato anúncio): só os mantenedores abrem; todos comentam;
    - **Exploração** (formato anúncio): o relatório mensal da skill `explorar-app`.
  - As categorias padrão General, Polls e Show and tell saem.
  - **Caminho de uma ideia:**
    - ideia nova, que o usuário ainda não escolheu, vai para **Ideias**, e não vira issue;
    - aprovada pelo usuário, vira issue com o link da discussão, e a discussão é fechada como
      resolvida, com o link da issue;
    - recusada, a discussão é fechada como desatualizada, com um comentário que começa com
      "Recusada:" e diz o motivo. Antes de sugerir algo, o agente procura nas discussões fechadas
      para não sugerir de novo.
  - A **exploração semanal** sai da issue do mês e passa para uma discussão por mês na categoria
    Exploração. Achado aprovado pelo usuário vira issue, com o link do comentário.
  - **Limites de interação** (interaction limits) ficam desligados. O usuário liga pela
    configuração do repositório só se aparecer spam.
- **Motivo:**
  - Com ideias, relatórios e trabalho misturados nas issues, a fila (DEC-137) enchia de coisas que
    ninguém tinha escolhido fazer. A issue passa a ser só trabalho decidido.
  - A ideia recusada com o motivo registrado evita que um agente a sugira de novo.
  - Na exploração, cada semana vira um comentário e o mês inteiro fica numa página só, sem ocupar
    a fila.
- **Limite conhecido:**
  - O repositório é público, então as Discussions também são: nunca dado real, de paciente ou de
    profissional (regra 5), nem e-mail pessoal, segredo ou detalhe de falha de segurança ainda
    aberta.
  - A API do GitHub não cria, renomeia nem apaga categorias: isso é só pela página do repositório,
    com o usuário.
  - O `gh` não tem comandos de Discussions: os agentes usam `gh api graphql` (a skill
    `explorar-app` traz os comandos).

## DEC-139 — Botão "Carregar mais" na visão "Para ler" da profissional (#181)
- **Decisão (#181, sobre a API da DEC-123):**
  - `usePatientUnread` passa a usar `useInfiniteQuery` enviando `cursor` (`nextCursor` da página
    anterior) para `GET /therapist/patients/:patientId/unread` e juntando os registros das páginas já
    carregadas sem duplicar ids, enquanto `counts` continua refletindo o total geral de cada área;
  - na visão **Para ler** (`ToReadView`, em `pages/patient-page.tsx`), quando `hasNextPage` é
    verdadeiro, aparece no fim da lista o botão **"Carregar mais"** (`"Carregando mais…"` enquanto
    busca). Ao chegar a página nova, o foco vai para o primeiro item recém-carregado (evitando que o
    foco caia no início da página quando o botão some na última página). Se a busca da página seguinte
    falhar, os registros já abertos continuam na tela e um alerta no fim da lista oferece **"Tentar de
    novo"**;
  - **"Marcar todos como lidos"** continua marcando os registros abertos na lista e, ao invalidar a
    consulta, recarrega automaticamente os próximos pendentes.
- **Motivo:** fechar a #181 com a paginação da API da DEC-123 já no ar (DEC-056), permitindo que a
  profissional carregue páginas adicionais sob demanda sem baixar dezenas de MB de uma vez.
- **Limite conhecido:** ao marcar um registro individual ou recarregar a página, o TanStack Query
  revalida as páginas abertas na ordem do cursor.

## DEC-140 — Vídeo curto na Ação e escolha de áudio (#143)

- **Decisão:** ao anexar um vídeo a uma Ação, a opção de manter o áudio começa ligada. A pessoa
  pode desligá-la antes de enviar. Nesse caso, o arquivo convertido não contém faixa de áudio.
  A fila persiste no Postgres e o worker converte um vídeo por vez. Os objetos ficam em bucket R2
  privado. Cada tentativa tem uma chave de saída distinta, e a API serve somente a versão pronta.
  A reprodução passa pela API em vez de entregar um endereço que continua válido após revogar o
  vínculo. A profissional só lê com a nova permissão **Vídeos da Ação**, **Ação** liberada,
  vínculo ativo e aceite de ambas as contas na versão `2026-11.14`.
- **Motivo:** preservar o som quando ele faz parte do que a pessoa quer mostrar e permitir que ela
  envie o vídeo sem as vozes ou sons gravados.
- **Limite conhecido:** a ativação em produção depende de validar o worker isolado, a remoção de
  mídias e a política de cópias e restauração do bucket. As fotos continuam usando o fluxo atual.

## DEC-141 — Alertas de segurança por e-mail e prontidão com o banco (#117, #329)

- **Decisão:** a API conta, numa janela de 10 minutos e só em memória, quatro sinais: logins com
  senha ou código do 2FA errados (30, somando todas as contas), 403 de uma mesma conta logada
  (15), 429 (20) e respostas 500 ou mais (10). Ao chegar no limite, manda um e-mail para
  `SECURITY_ALERT_EMAIL` (o dono do Faísca), com no máximo um e-mail por tipo a cada hora. O
  e-mail diz só o tipo e o número: sem nome, e-mail, IP ou conteúdo. Para investigar, o log do
  Railway guarda o tipo, o número e, no 403, o id da conta (sem IP, que é dado pessoal); o log sai
  para cada conta que passa do limite, mesmo na hora de silêncio do e-mail. A contagem é feita por
  um middleware no `finish` da resposta, que vê também os 403 dos middlewares e os 429 do rate
  limit; as rotas de login se marcam (`markLoginAttempt`), em vez de comparar o endereço. Cada
  contador guarda só os últimos N instantes. 403 sem sessão não conta, para não esconder o de
  quem está logado. A nova rota `GET /health/ready` responde 200 se o banco responde em até 3 s, e
  503 (`unavailable`, sem o erro) se não; o resultado vale por 10 s, para a rota pública não
  ocupar o banco. Ela é a rota do monitor de queda. O `/health` continua sem consultar o banco,
  porque é o healthcheck do deploy no Railway.
- **Motivo:** até aqui, ninguém ficaria sabendo de um ataque em andamento nem do banco fora do ar,
  a não ser quem usa o app. Contar em memória não precisa de tabela nem guarda dado de ninguém.
- **Limite conhecido:** reiniciar a API zera a contagem, e com mais de uma instância cada uma
  contaria sozinha (como o rate limit). Um ataque lento, abaixo dos limites, não avisa. Os limites
  podem mudar com o uso real.

## DEC-142 — "Fale com a equipe": formulário de contato da profissional por e-mail (#183, #332) (26/11/2026)

- **Decisão:**
  - em **Conta** (`/conta`), para quem tem o perfil de profissional (`therapist`), a seção
    **Fale com a equipe** abre uma janela com formulário para enviar mensagem à equipe do Faísca;
  - **aviso fixo em destaque no topo do formulário:** *"Não escreva nomes nem dados dos seus
    pacientes. Para falar de um registro, descreva a tela, sem o conteúdo."*, e indicação de que a
    resposta chega por e-mail no endereço da conta;
  - **assuntos (`topic`):** `SUGESTAO` (*Sugestão*), `PROBLEMA` (*Problema*), `DUVIDA` (*Dúvida*) e
    `REVISAO_TEXTOS` (*Revisão de textos*);
  - **mensagem (`message`):** texto obrigatório de 10 a 2000 caracteres (com contador perto do
    limite);
  - **API:** `POST /profile/team-contact` exige `requireAuth` e `requireTherapist` (conta só de
    paciente recebe `403 THERAPIST_PROFILE_REQUIRED`), com rate limit de **5 envios por hora por
    conta** (`key: 'user'`);
  - **sem gravar no banco:** a API envia o e-mail pelo Resend (`Mailer`) para `SUPPORT_EMAIL`
    (padrão `suporte@minhafaisca.com.br`, Zoho Mail, DEC-093) com `replyTo` do e-mail da
    profissional, nome e tipo (`Psicóloga` ou `Psiquiatra`), escapando HTML e removendo quebras de
    linha do assunto;
  - **logs e privacidade:** `message`, `topic`, `subject` e `replyTo` entram em `SENSITIVE_KEYS` do
    pino (regra 7). O aviso de privacidade mantém a versão atual porque a `2026-11.3` (DEC-096) já
    cobre as mensagens enviadas ao suporte e a caixa no Zoho Mail.
- **Motivo:** organizar o retorno das psicólogas e psiquiatras (sugestões, problemas, dúvidas e
  revisão de textos clínicos do app) num canal oficial dentro do Faísca, evitando que dados de
  pacientes sejam enviados por engano (1ª etapa da #183).
- **Limite conhecido:** a conversa segue por e-mail (não há histórico da troca dentro do app); o
  mural da equipe para as profissionais (etapa B) e a conversa dentro do app (etapa C) ficam para as
  próximas entregas da #183.

## DEC-143 — Vídeo e GIF nas Atividades (#331)

- **Decisão:** Atividades é a primeira área da expansão. Aceita um MP4, MOV ou GIF opcional por
  registro, até 60 segundos e 100 MB, no mesmo prazo dos anexos de fotos. A profissional tem
  permissão própria e precisa, assim como o paciente, aceitar a versão `2026-11.15`. O GIF é
  convertido para MP4 sem áudio, com reprodução manual. O vídeo mantém a escolha de áudio da Ação.
  A fila, o armazenamento e a cópia criptografada são compartilhados com a Ação.
- **Motivo:** guardar como foi uma atividade com o mesmo fluxo de anexos que a pessoa já conhece.
- **Limite conhecido:** a etapa cobre Atividades. A ativação exige atualizar a API, o worker e o
  serviço de cópia antes de publicar a tela, com as opções novas inicialmente desligadas.

## DEC-144 — Modelo e nível da IA em cada commit e PR

- **Decisão:** todo commit, de qualquer agente, termina com duas linhas no bloco final (os trailers
  do Git), antes do `Co-Authored-By`:
  ```
  Modelo: Opus 5.5
  Nivel: alto
  ```
  - **Modelo:** o nome e a versão da IA que escreveu a mudança (ex.: `Opus 5.5`, `Sonnet 5.5`, o
    modelo do Codex ou do Antigravity).
  - **Nivel:** o nível de raciocínio escolhido no seletor (`baixo`, `médio`, `alto`, `muito alto`,
    `máximo`). Quando o agente não sabe o próprio nível com certeza, escreve `não informado`, e não
    chuta. Se o usuário disser o nível no começo da sessão, o agente usa esse.
  - Commit feito só pelo usuário, sem IA: `Modelo: nenhum` e `Nivel: não se aplica`.
  - A chave é `Nivel`, **sem acento**: o Git não reconhece trailer com letra acentuada na chave
    (o valor pode ter acento).
- **Recomendado × usado:** a recomendação vale para a tarefa, e não para cada commit, então fica
  na issue e no PR, e não no commit.
  - **Issue:** os formulários têm o campo opcional "Modelo e nível recomendados", preenchido
    quando a issue entra na fila.
  - **PR:** a descrição leva uma linha com os dois lados, junto com o modelo dos revisores:
    `**IA:** usado Opus 5.5, nível não informado · recomendado Opus 5.5, nível alto`.
  - **Tabela de recomendação** (no `AGENTS.md`; a coluna do modelo vale para o Claude, a do nível
    para todos):

    | Tipo de mudança | Modelo | Nível |
    |---|---|---|
    | Texto, documentação, ajuste pequeno | Sonnet | médio |
    | Código comum (tela, rota, teste) | Opus | alto |
    | Regra inviolável, migration, autorização | Opus | muito alto |
    | Segurança crítica (2FA, criptografia) | Fable | máximo |

  - No começo de cada etapa, o Claude recomenda o modelo **e o nível**, para o usuário escolher
    os dois no seletor antes de começar.
- **Aviso no CI:** o workflow "Modelo e nível nos commits" (`scripts/check-commit-trailers.mjs`)
  avisa quando um commit do PR vem sem as duas linhas e quando a descrição do PR vem sem a linha
  `**IA:**` com "usado" e "recomendado". Só avisa: não falha nem barra o merge. Commits de robô
  (Dependabot) e de merge ficam de fora, e PR de robô não é conferido.
- **Motivo:** saber, quando aparecer um defeito ou ao comparar o trabalho dos agentes, qual IA fez
  cada parte e com que nível, e se foi abaixo do recomendado (sinal para revisar com mais cuidado e
  para calibrar a tabela). O `Co-Authored-By` mostrava o modelo só nos commits do Claude, e sem o
  nível.
- **Limite conhecido:** o nível é declarado pelo próprio agente e nem sempre é conhecido; vale como
  registro honesto, não como prova. Commits antigos não são reescritos.


## DEC-145 — Ajuda de uso do aplicativo com IA (#346)

- **Decisão:** o assistente opcional fica em Como funciona para contas autenticadas, com a API da OpenAI e dez tentativas por conta/dia de São Paulo. O aceite é explícito por pergunta, com versão própria. A chamada inclui somente a pergunta e o guia público selecionado, com seleção estruturada de seções conhecidas. O servidor exibe somente os trechos aprovados do guia, descartando texto livre do modelo. A integração começa desligada, exige modelo configurado e confirmação das condições de retenção antes da ativação.
- **CSRF:** por escolha do usuário, o envio também exige token assinado vinculado à sessão, obtido em GET /help/csrf e enviado em X-CSRF-Token. O cookie de conferência é httpOnly, SameSite=Strict e Secure em produção.
- **Dados:** perguntas e respostas ficam na memória da tela. O banco armazena apenas a contagem e o comprovante do aceite, apagados com a conta. Contagens com mais de 30 dias são removidas na próxima utilização. A reserva atômica antecede a chamada, inclusive quando ela falhar. A opção de armazenamento de respostas do provedor fica desligada. As condições de monitoramento e processamento são explicadas no aviso 2026-11.16.
- **Motivo:** o usuário aprovou começar por ajuda baseada na documentação e escolheu OpenAI com dez perguntas por dia. O guia deve permanecer acessível quando a integração falhar. A funcionalidade pode ser usada por pacientes e profissionais porque responde dúvidas da própria conta a partir de documentação pública.
- **Limite conhecido:** o modelo pode responder incorretamente e os links precisam ser conferidos. A revisão da documentação inclui a seleção e versão do guia usada pela IA. A cota por conta não limita o gasto agregado de novas contas, que depende também dos controles financeiros do provedor. A ativação com dados reais exige confirmar contrato, retenção e orçamento.

## DEC-146 — Animações em três níveis: Calmas, Vivas e Desligadas

- **Decisão:** em **Conta → Acessibilidade**, as animações passam a ter três níveis, escolhidos por
  cada pessoa (paciente ou profissional):
  - **Calmas** (padrão, como era): movimentos curtos e discretos;
  - **Vivas**: movimentos mais presentes, como cartões entrando em cascata, notas de 0 a 10 que se
    enchem com mola, gráficos que se desenham, reação ao toque nos botões e estados vazios com leve
    flutuação;
  - **Desligadas**: o mesmo **Menos movimento** de antes (DEC-076), sem animação nem transição.
- **Na conta:** `reducedMotion` continua sendo "Desligadas", e a coluna nova `livelyMotion` (padrão
  `false`) é "Vivas". As duas nunca ficam ligadas juntas: ligar uma desliga a outra; se um pedido
  trouxer as duas ligadas (um app antigo no cache manda o objeto inteiro), vence o "Menos movimento",
  que é o ajuste de acessibilidade; e um CHECK no banco é a segunda linha de defesa. A migration é só
  aditiva.
- **No aparelho:** como o "Menos movimento", o nível fica também no `localStorage`, para o
  `theme-init.js` aplicar `data-motion="lively"` no `<html>` antes da primeira pintura.
- **A regra "animações sutis"** do `frontend/CLAUDE.md` passa a valer para o nível Calmas. Em
  qualquer nível continua proibido: placar, sequência de dias, pontos, confete ou "parabéns" por
  produtividade (a #107 trata de mensagens positivas à parte); movimento que pisque ou se repita sem
  parar perto de texto que a pessoa está lendo; e animação que não seja de `transform` ou `opacity`,
  para não pesar num Android simples.
- **Os efeitos entram aos poucos**, em lotes pequenos, cada um com prévia aprovada pelo usuário.
- **Motivo:** o usuário quer o app mais vivo e gosta de personalização. Quem está num dia difícil
  pode preferir tudo calmo ou parado. Três níveis atendem os dois sem impor movimento a ninguém.
- **Limite conhecido:** o sistema do aparelho com "reduzir movimento" continua mandando: nesse caso
  nada se move, mesmo com "Vivas". O nível não muda os e-mails nem as notificações. Se a API voltar
  para uma versão anterior a esta, quem está em "Vivas" e ligar "Menos movimento" bate no CHECK (o
  código antigo não desliga a outra): numa volta de versão, rode antes
  `UPDATE "User" SET "livelyMotion" = false`.

## DEC-147 — Atividades: o paciente pede para a profissional ler (#196)

- **Decisão:** o paciente escolhe quais atividades quer que as profissionais leiam. A DEC-057 tinha
  deixado as atividades fora do "Lido"; agora elas entram, mas **só as que o paciente pede**:
  - **o destaque:** "Destacar para a profissional" no cartão da atividade, em **qualquer estado**
    (planejada, pendente, concluída ou não realizada), e desfazer a qualquer momento. Para ela, a
    etiqueta "Destacada pelo paciente". O nome é de destaque, e não de pedido, porque as outras
    atividades continuam visíveis na aba Atividades: o destaque só põe esta também no "Para ler"
    (escolha do usuário). Na API, o pedido de leitura:
    `PUT /activities/:id/read-request` com `{ requested }`, só na própria atividade (de outra pessoa,
    403; inexistente, 404). As listas do paciente trazem `readRequestedAt`;
  - **fora do registro:** o pedido fica na tabela `ActivityReadRequest` (uma linha por atividade,
    apagada ao desfazer e em cascata com a atividade). Pedir numa concluída ou não realizada não muda
    a atividade, nem o `updatedAt` dela: a regra 2 continua valendo;
  - **para quem:** todas as profissionais com **Atividades** liberadas no vínculo (DEC-097). Sem a
    área, o "Para ler" traz `activities: null` e marcar é 403;
  - **o "Lido":** `ReadMark` ganha a coluna `activityId` (o CHECK de "exatamente um registro" passa
    a contá-la). A atividade pedida entra no "Para ler" (`activities` e `counts.activities`), no
    número de não lidos de `/links/patients`, no filtro "só não lidos" da busca e na lista de
    atividades da profissional, com `readStatus`, `readAt` e `readRequestedAt`; sem pedido, esses
    campos vêm `null`. Marcar uma atividade sem pedido é 403, como a de outra pessoa;
  - **pedir de novo:** renova a data do pedido. A última mudança da atividade, para o "Lido", é a
    mais recente entre o `updatedAt` e o pedido: a profissional que já tinha lido vê a atividade de
    novo no "Para ler", como **atualizada**. Desfazer o pedido tira a atividade do "Para ler";
  - **regra 1:** nenhuma escrita nova da profissional. Ela continua gravando só as próprias marcas
    (DEC-057), e `/therapist/patients/...` continua só leitura;
  - **"Lido" para o paciente (DEC-117):** vale também nas atividades pedidas, só enquanto o pedido
    existe e só se a leitura é depois do último pedido;
  - **aviso de privacidade:** uma frase nova, **sem versão nova** (como na DEC-058): o pedido é a
    escolha do paciente sobre um dado que a profissional já vê, e não um tipo novo de dado de saúde.
    As atividades não pedem área do aviso, como antes;
  - sem e-mail nem push do pedido: aparece só no app, até a #82/#32;
  - `db:seed-dev` grava duas atividades pedidas, uma já lida pela terapeuta dev.
- **Motivo:** colocar todas as atividades no "Para ler" viraria ruído, porque a maioria não tem
  anotação. Deixar o paciente escolher mantém o controle com ele: algumas observações são só para
  ele, e as que importam chegam a quem acompanha. A alternativa de entrar sozinha toda atividade com
  observação foi descartada por tirar esse controle.
- **Limite conhecido:** a profissional não é avisada fora do app. O pedido vale para todas as
  profissionais com a área liberada; não dá para pedir só para uma delas.

## DEC-148 — Ajuda com IA disponível em todo o Faísca

- **Decisão:** oferecer a Faísquinha, assistente de IA da DEC-145, em um botão flutuante **Ajuda com IA** para pacientes e profissionais com sessão ativa. O botão abre um painel lateral no computador e inferior no celular. O guia **Como funciona** continua público e o formulário que estava embutido nele passa para o painel compartilhado.
- **Motivo:** a pessoa pode tirar dúvidas no lugar em que surgem, como ao ligar registros ou ajustar permissões. No celular, o botão fica à esquerda para deixar espaço para as ações de novo registro à direita.
- **Limite conhecido:** cada pergunta continua independente. O painel não envia a página aberta nem registros ao provedor e descarta a pergunta e a resposta ao fechar. Os links de fonte levam ao guia. Continuam valendo a confirmação a cada envio e a cota da DEC-145.

## DEC-149 — Chat com atalhos da Faísquinha

- **Decisão:** mostrar cada pergunta e resposta em balões. O campo e o botão **Autorizar e enviar** ficam abaixo da conversa. Os atalhos preenchem uma pergunta editável, e só o envio explícito autoriza a chamada à OpenAI. As fontes ficam junto da resposta correspondente.
- **Motivo:** o usuário escolheu o Chat com atalhos para fazer perguntas sem rolar até o formulário e para encontrar exemplos de dúvidas que pode enviar.
- **Limite conhecido:** a conversa existe na memória do painel. Limpar a conversa, fechar o painel ou trocar de conta descarta as mensagens. Cada envio processa só a pergunta atual e mantém a confirmação, as cotas e as restrições da DEC-145.

## DEC-150 — Tom acolhedor da Faísquinha e motivo da resposta sem fonte (#362)

- **Decisão:** a Faísquinha fala num tom acolhedor e breve, em primeira pessoa. O servidor abre cada resposta com a frase fixa "Achei isto no guia:" antes dos trechos aprovados. Além das seções, a IA devolve um **motivo** escolhido numa lista fixa (`guia`, `sem-guia`, `clinico`, `fora-do-app`). Sem fonte, o motivo só escolhe uma frase aprovada: dúvida do app sem resposta no guia leva ao suporte e à profissional, pergunta clínica leva à profissional, e assunto fora do app explica que a ajuda é só sobre o Faísca. Com fonte, o motivo é ignorado. Boas-vindas, "Procurando no guia…" e os erros de limite e de indisponibilidade também ganham o tom novo.
- **Motivo:** o usuário achou a resposta sem fonte fria e burocrática e escolheu, entre três prévias com os mesmos exemplos, o tom acolhedor e breve com o motivo. Escrever a resposta com a IA foi descartado por mudar a garantia da DEC-145.
- **Limite conhecido:** o texto exibido continua vindo só do servidor, e nenhuma palavra do modelo aparece na tela. A IA pode errar o motivo (por exemplo, tratar uma dúvida clínica como fora do app), mas cada frase possível já foi aprovada e nenhuma dá orientação clínica. Os textos não mudam com a Linguagem direta, porque a pergunta não leva essa preferência; por isso as frases evitam expressões figuradas.

## DEC-151 — Faísquinha responde a cumprimentos e agradecimentos; limite diário fora do aviso (#362)

- **Decisão:** a lista fixa de motivos da DEC-150 ganha `saudacao` (cumprimentos e perguntas sobre a própria Faísquinha, como o nome dela ou se é uma pessoa) e `agradecimento`. Cada motivo tem uma frase aprovada; a de saudação diz que ela é a assistente de IA do Faísca. Se a mensagem tiver um cumprimento e uma dúvida de uso, a IA responde à dúvida. O texto "Até 10 perguntas por dia. Tentativas com falha também contam." sai do rodapé do painel; o limite de 10 tentativas da DEC-145 continua no servidor, e a mensagem de quando ele é atingido continua.
- **Motivo:** o usuário perguntou o nome da Faísquinha e recebeu "Essa eu não sei responder", logo depois de ela se apresentar. Ele aprovou os dois motivos com as frases e pediu para tirar o limite do aviso, mantendo a regra no código por enquanto.
- **Limite conhecido:** um cumprimento continua contando como uma das 10 tentativas, porque reconhecer um "oi" sem a IA erraria fácil. Sem o limite visível, a pessoa só descobre a cota ao atingi-la. O aviso de privacidade continua citando o limite, porque a contagem diária ainda é guardada.

## DEC-152 — Síntese do período com IA para a psicóloga (#384)

- **Decisão:** a psicóloga passa a ter, para preparar a consulta, uma **"Síntese do período"** escrita
  por IA a partir dos registros do paciente. É a Fase 1 da #108:
  - **o que é:** descreve o que aparece nos registros e levanta **hipóteses marcadas como hipóteses**,
    em seis seções: o que mais aparece, o que mudou, o que parece ajudar, hipóteses para a psicóloga
    avaliar, perguntas para a sessão e o que não dá para concluir. Toda afirmação cita os registros de
    origem, com link. **Nunca** traz diagnóstico, CID ou DSM, rótulo clínico, tratamento, medicação
    nem avaliação de crise;
  - **quando:** um job do servidor gera a síntese na **véspera de cada consulta da agenda do
    paciente**, com as **8 semanas** anteriores. A agenda é do paciente, e não de uma profissional
    (DEC-030): vale para cada psicóloga vinculada, **só se a agenda estiver liberada para ela**
    (DEC-097); sem isso, gera toda segunda, para a data da síntese não revelar quando há consulta. Sem
    consulta futura na agenda, gera **toda segunda de madrugada** (horário de São Paulo). Uma síntese por vínculo e período, com reserva atômica no
    banco: o job pode rodar de novo sem duplicar. No máximo uma síntese nova a cada 6 dias por
    vínculo, para uma agenda cheia de avulsas não gastar o teto de todos. A psicóloga **não pede**
    "gerar agora";
  - **quem vê:** só a **psicóloga** do vínculo. A psiquiatra e o paciente ficam para a Fase 2;
  - **condições**, conferidas ao gerar e a cada leitura: vínculo ativo; o **consentimento do paciente**
    para a síntese com IA **naquele vínculo** (colunas no vínculo, no padrão da DEC-117), que ele
    revoga quando quiser; o aceite da área nova do aviso pelas duas pessoas; e só os registros das
    áreas liberadas no vínculo (DEC-097) e cobertas pelo aceite das duas. Ficam de fora do envio os
    remédios (inclusive o remédio do dia, porque a síntese nunca fala de medicação), o "Sobre mim"
    (#386), a agenda, as fotos e os vídeos. Sem o consentimento, a psicóloga não vê nenhum cartão da
    síntese;
  - **base mínima** (números configuráveis no código): para gerar, o período precisa cobrir pelo
    menos 4 semanas, com registros em pelo menos 3 delas, e ter 20 registros de pelo menos 2 áreas.
    Abaixo disso, o servidor guarda "base insuficiente" **sem chamar a IA**, e a psicóloga lê "Ainda
    não há base suficiente neste período". Por afirmação: tema que se repete, 3 vezes em 2 semanas;
    tendência, 6 registros da área em 3 semanas; efeito da explicação alternativa, 3 registros com o
    antes e o depois; relação entre áreas, 14 dias com os dois dados; hipótese, base nas linhas
    anteriores e pelo menos 3 registros citados. Seção sem item válido: "Ainda há poucos registros
    para dizer algo sobre isso." Sem contador ("faltam X") para ninguém;
  - **os números** (intensidade, crença, tensão, notas) vêm do banco, calculados pelo servidor como no
    Resumo do período (DEC-100), e aparecem fora do texto da IA. No topo, a base: quantos registros,
    de quantas semanas e de quais áreas;
  - **provedor:** a API da OpenAI, a mesma da ajuda (DEC-145), com **projeto e chave próprios** e o
    modelo numa variável própria; armazenamento de respostas desligado (`store: false`), saída em
    JSON de formato fixo e sem ferramentas. O envio leva só os registros do período, cada um com um
    código curto (r1, r2…) que só o servidor liga ao registro: **nunca** nome, e-mail nem
    identificadores da conta ou do registro. A data vai como posição no período (dia, semana e dia da
    semana), e não como data do calendário. As fontes da resposta só podem ser os códigos enviados.
    Cada texto vai cortado em 800 caracteres, e o envio tem no máximo 400 registros e 150 mil
    caracteres (acima disso, saem os mais antigos). As instruções tratam o texto dos registros como
    dado, e não como ordem;
  - **o servidor confere cada item** antes de guardar: as fontes citadas precisam estar no envio; o
    mínimo do tipo de afirmação é conferido pelas datas e áreas das próprias fontes; um termo da lista
    de rótulos diagnósticos e de tratamento reprova o item, e um algarismo no texto também, porque os
    números vêm só do banco. Também reprovam: palavras de morte, suicídio ou autolesão, caracteres
    invisíveis, letras de outro alfabeto e algarismos de qualquer sistema. O item reprovado sai; se nenhum sobrar, a síntese fica como base
    insuficiente;
  - **crise:** toda síntese mostra um aviso fixo de que ela **não identifica situações de crise**. Se
    registros falarem de autolesão, suicídio ou morte, a IA só aponta os códigos, e o servidor mostra
    uma frase fixa e neutra com os links, sem interpretar. O servidor também procura essas palavras
    nos próprios registros, para não depender só da IA. Sem alerta, e-mail nem push: a síntese não
    é canal de crise;
  - **o que fica guardado:** uma tabela nova guarda, por vínculo, o período, o estado (pronta, base
    insuficiente, falhou ou gerando), o conteúdo já conferido, a base, os números, o modelo e a
    versão das instruções. Ficam **as 4 mais recentes**, e o job apaga as anteriores. Revogar o
    consentimento, tirar uma área liberada, encerrar o vínculo ou excluir a conta apaga na hora as
    sínteses do vínculo; se isso acontecer durante a geração, nada é gravado: antes de gravar, o
    servidor trava o vínculo e confere de novo o vínculo ativo, o consentimento, os aceites e as áreas
    usadas. Falha do provedor fica
    como "falhou", e o job tenta de novo **uma única vez** no dia seguinte, no mesmo período. O job
    roda a partir das 3h;
  - **regra 1:** nenhuma escrita nova da profissional. Quem gera é o servidor; a psicóloga só lê, em
    `/therapist/patients/:patientId/...`, com o vínculo e as áreas conferidos. A leitura também
    esconde a síntese que usou uma área que não está mais liberada e o item que cita um registro que
    o paciente apagou (com a marca de registro delicado dele e o dia dele na série de Sono e humor
    dos números), para o apagamento valer também no que foi tirado do registro. Se não sobrar nenhum
    achado, ela aparece como base insuficiente;
  - **aviso de privacidade:** versão nova **2026-12.1**, com área própria aceita pelas duas pessoas: o
    provedor e o país (Estados Unidos; transferência internacional, LGPD art. 33), o que vai e o que
    não vai no envio, a retenção no provedor, o que fica guardado e como revogar. O consentimento por
    vínculo é a camada específica e destacada que o dado de saúde pede (LGPD art. 11);
  - **ligar:** começa desligada por variável, como a ajuda, e só liga com a chave, o modelo, a
    retenção confirmada e um teto mensal de sínteses. Antes de ligar com dados reais: o teste de
    qualidade com dados fictícios; o contrato e a retenção confirmados com a OpenAI (pedir retenção
    zero; sem ela, até 30 dias só para monitoramento de abuso, dito no aviso); e a opinião de um
    especialista em direito digital;
  - **logs:** só identificadores internos, estado, tokens e duração; nunca o texto enviado nem a
    resposta (regra 7);
  - **muda o combinado da #108** de 31/10, de o paciente ver o resumo direto: na Fase 2, ele verá só o
    que a psicóloga liberar, numa versão curta e sem hipóteses.
- **Motivo:** a psicóloga vê cada área separada, e a síntese cruza as áreas para ela preparar a
  consulta. O job na véspera deixa a síntese pronta quando ela precisa, com custo previsível e sem
  exceção nova na regra 1; um botão "gerar agora" seria uma escrita da profissional. A OpenAI já é o
  provedor da ajuda: conta, contrato, aviso e padrão de código já existem, o que deixa um fornecedor a
  menos para avaliar e um segredo a menos para trocar num incidente; projeto e chave próprios separam o
  custo e o risco das duas funções. Os limites respondem a quatro riscos: a IA erra com confiança; uma
  hipótese pronta pode ancorar o olhar da profissional; software que interpreta dado de saúde para
  apoiar diagnóstico pode ser enquadrado como dispositivo médico pela ANVISA (RDC 657/2022); e a LGPD
  trata dado de saúde como sensível. Os mínimos existem porque poucos registros geram conclusões
  frágeis. Guardar 4 sínteses permite comparar com as anteriores sem acumular dado derivado.
- **Limite conhecido:** a conferência reduz o erro e o exagero, mas não os elimina: a avaliação
  continua com a psicóloga. O texto livre vai como o paciente escreveu, inclusive os nomes de outras
  pessoas; as instruções pedem para não repeti-los. Sem retenção zero, o provedor pode guardar o envio
  por até 30 dias. A síntese pronta não gera aviso fora do app. O provedor pode deduzir as datas
  aproximadas pelo horário do pedido, mesmo sem as datas do calendário. Meus Planos e Tarefas podem ter
  texto escrito pela profissional, que vai junto como dado. Editar um registro não esconde o item que
  o cita: a síntese descreve o período como estava quando foi gerada, e a seguinte já usa o texto novo.
  As médias e contagens dos números continuam como foram calculadas, com os registros apagados, até a
  síntese sair das 4 guardadas.

## DEC-153 — Prioridades para a próxima sessão (#218)

- **Decisão:** o paciente pode marcar vários registros com **Quero conversar na próxima sessão**. A psicóloga vê as prioridades no topo de **Para ler**, do registro mais antigo ao mais novo. O destaque exige vínculo ativo, área compartilhada e os aceites aplicáveis nas duas contas. O estado **Lido** pertence à profissional e o registro continua na pauta até a virada do ciclo.
- **A pauta:** é independente do registro e da marca de leitura. A primeira virada da agenda depois da marca separa a pauta anterior da atual, no horário de São Paulo (DEC-109). Sem consulta, a pauta fica aberta. Cancelamentos e remarcações seguem o calendário do ciclo existente. O paciente pode retirar a marca atual ou marcar o mesmo registro em outro ciclo. O histórico só mostra o que ainda está acessível e a data da consulta só aparece à psicóloga com a agenda compartilhada e os aceites aplicáveis.
- **Limite conhecido:** a primeira entrega usa os tipos que já têm o controle **Lido**. A pauta guarda referências aos registros, sem copiar o conteúdo ou enviar avisos. Se o registro for apagado, a referência sai junto.

## DEC-154 — A Faísquinha apresenta o Faísca (#401)

- **Decisão:** a abertura do chat mostra perguntas sobre o que é o Faísca, como ele pode ser usado entre consultas e quais funções oferece. Os atalhos de ligar registros e de ciclo da consulta continuam na conversa. Cada atalho preenche o campo e o envio exige confirmação.
- **Motivo:** quem está conhecendo a plataforma pode precisar de uma visão geral antes de formular uma dúvida de uso.
- **Limite conhecido:** as respostas usam trechos aprovados do guia público. Uma pergunta sobre a Faísquinha continua sendo respondida como apresentação da assistente. O envio usa o mesmo fluxo de aceite e limites, sem consulta aos dados da conta.

## DEC-155 — Mural da equipe do Faísca para profissionais (#183, #400) (03/12/2026)

- **Decisão:**
  - **papel da equipe (`requireTeamSupport`):** acesso restrito às contas cujo e-mail está em
    `TEAM_SUPPORT_EMAILS` **e** que mantêm a **verificação em duas etapas (2FA) ativa**
    (`twoFactorEmail` ou `totpEnabledAt`), seguindo o mesmo padrão isolado de
    `COMMUNITY_MODERATOR_EMAILS` (DEC-113/DEC-122). A conta da equipe **nunca** ganha acesso a
    `/therapist/patients/...` nem a dados clínicos de pacientes (regra 1). `/auth/me` expõe
    `isTeamSupport: boolean` apenas para mostrar o atalho em Conta; a barreira real é o middleware
    do backend (`403 FORBIDDEN`);
  - **tabelas `TeamNotice` e `TeamNoticeSeen`:** avisos de mão única de 1 a 2000 caracteres
    (CHECK `TeamNotice_body_check` no banco além do Zod) publicados pela equipe para todas as
    profissionais (psicólogas e psiquiatras). `authorId` usa `ON DELETE SET NULL` para o aviso
    permanecer válido caso a conta autora seja excluída; `TeamNoticeSeen` guarda apenas o "já vi"
    individual da profissional e sai em cascata com o aviso ou com a conta dela;
  - **rotas da API (1º PR, seguindo DEC-056):**
    - equipe (2FA obrigatório): `GET /team/notices`, `POST /team/notices` (limite de 10 envios/hora
      por conta), `PATCH /team/notices/:id` e `DELETE /team/notices/:id`. A equipe **nunca** vê
      quem leu nem recebe `authorId` ou `seenBy`; editar um aviso mantém o "já vi" de quem já leu;
    - profissional (`requireAuth, requireTherapist`): `GET /therapist/team-notices` (avisos do mais
      novo para o mais antigo com `seen` individual e `unseenCount`) e
      `PUT /therapist/team-notices/seen` (em lote até 100 ids, idempotente, 404 sem gravar nada se
      algum id não existir);
  - **logs e privacidade:** logs registram apenas `noticeId` e `authorId`, nunca `body` (regra 7).
    Não exige nova versão do aviso de privacidade, pois o aviso é conteúdo da equipe e o "já vi"
    fica restrito à própria profissional (mesma exceção da DEC-079/DEC-080).
- **Motivo:** permitir que a equipe do Faísca comunique manutenção, novidades para testar e pedidos
  de retorno a todas as profissionais dentro do próprio app, em canal de mão única sem vigilância
  nem exposição de dados clínicos (Etapa B da #183).
- **Limite conhecido:** o envio de notificações fora do app não entra nesta etapa; o painel visual
  das telas (`/avisos-equipe`, cartão em *Meus pacientes* e `/equipe/avisos`) entra no 2º PR da
  #400, depois de a API estar no ar (DEC-056).

## DEC-156 — Conversa dentro do app entre profissional e equipe do Faísca (#183, #410) (03/12/2026)
- **Decisão:** entregar a Etapa C da #183 (conversa privada dentro do app entre cada psicóloga ou
  psiquiatra e a equipe autorizada do Faísca), em dois PRs separados (API + migration antes das telas,
  DEC-056):
  - **uma conversa por profissional (`TeamConversation` e `TeamMessage`):** `TeamConversation` tem
    `therapistId` único (`ON DELETE CASCADE`), `therapistSeenAt` e `teamSeenAt` separados; cada
    mensagem em `TeamMessage` guarda `senderRole` (`THERAPIST` | `TEAM`), `senderId` opcional
    (`ON DELETE SET NULL`), `topic` (`SUGESTAO`, `PROBLEMA`, `DUVIDA`, `REVISAO_TEXTOS`) e `body` de
    1 a 2000 caracteres (CHECK `TeamMessage_body_check` no banco além do Zod);
  - **isolamento e controle de acesso (regra 1):**
    - profissional (`requireAuth, requireTherapist, requirePrivacy('teamSupport')`):
      `GET /therapist/team-conversation`, `GET /therapist/team-conversation/unread`,
      `POST /therapist/team-conversation/messages`, `PUT /therapist/team-conversation/seen` e
      `DELETE /therapist/team-conversation`. Só acessa a própria conversa; pode apagar a conversa
      inteira a qualquer momento (cascata em `TeamMessage`);
    - equipe (`requireAuth, requireTeamSupport`, ou seja, `TEAM_SUPPORT_EMAILS` + 2FA obrigatório):
      `GET /team/conversations`, `GET /team/conversations/:conversationId`,
      `POST /team/conversations/:conversationId/messages` e
      `PUT /team/conversations/:conversationId/seen`. Nunca ganha acesso a `/therapist/patients/...`
      nem a registros clínicos de pacientes;
  - **sem recibo de leitura exposto (DEC-127):** cada lado atualiza apenas o próprio `seenAt` (que
    só avança para frente) e nunca vê o `seenAt` da outra parte;
  - **notificações 100% neutras (regra 3):** quando a profissional escreve, o suporte recebe um e-mail
    neutro em `SUPPORT_EMAIL` sem nome, e-mail, assunto nem texto; quando a equipe responde, a
    profissional recebe e-mail/push neutros respeitando `messageEmailEnabled`, `messagePushEnabled` e
    o aceite da área `teamSupport`, sem conteúdo, assunto nem nome de quem respondeu;
  - **aviso de privacidade `2026-12.2` (área `teamSupport`):** conhecida na API neste 1º PR
    (`PRIVACY_VERSIONS` e `PRIVACY_AREAS.teamSupport`), sem alterar `PRIVACY_VERSION` até o 2º PR
    entrar com o texto em `/privacidade` (DEC-064, DEC-105). Bloqueia apenas a conversa com a equipe
    até a profissional aceitar.
- **Motivo:** fechar o canal bidirecional da #183 dentro do próprio aplicativo, com histórico,
  controle de exclusão pela profissional, 2FA obrigatório na equipe e zero exposição de dados
  clínicos ou conteúdo em notificações e logs.
- **Limite conhecido:** as telas (`/conversa-equipe`, `/equipe/conversas`, atalho atualizado em
  Conta, download em `.txt` e o texto do aviso `2026-12.2`) entram no 2º PR da #410, depois de a API
  estar no ar (DEC-056).

## DEC-157 — A lista de pacientes diz se a síntese com IA está liberada (#384) (03/12/2026)

- **Decisão:**
  - `GET /links/patients` traz, em cada vínculo com psicóloga e só com a funcionalidade ligada
    (`AI_SYNTHESIS_ENABLED`), o campo `aiSynthesis: 'ON' | 'OFF'`. É `ON` quando o paciente consentiu
    no vínculo e as duas pessoas aceitaram a área "Síntese com IA" do aviso (2026-12.1): as mesmas
    condições que a rota de leitura da DEC-152 confere, de modo que `ON` quer dizer que a leitura
    responde 200 para ela. Com a psiquiatra, ou com a funcionalidade desligada, o campo não vem;
  - a tela da psicóloga (no PR das telas da #384, que sobe depois desta API, DEC-056) só pede a
    síntese de um paciente com `ON`. Com `OFF`, não mostra cartão nem chama a API;
  - o campo só diz sim ou não. Não traz data do consentimento, nem quantas sínteses existem, nem a
    versão do aviso do paciente, que a API lê para a conta e não devolve.
- **Motivo:** sem esse campo, a tela pediria a síntese de todo paciente aberto, e cada paciente sem
  consentimento devolveria 403. Os 403 de uma conta contam no alerta de segurança (DEC-141, 15 em
  10 minutos): uma psicóloga com muitos pacientes geraria um alerta falso só de navegar. O estado
  não é segredo para ela: com o consentimento, ela vê o cartão; sem ele, não vê nada (DEC-152).
- **Limite conhecido:** entre carregar a lista e abrir o paciente, ele pode desligar a síntese. A
  leitura responde 403 e a tela esconde o cartão sem mostrar erro; esse 403 isolado não chega ao
  limite do alerta.

## DEC-158 — Telas da síntese com IA e as versões do aviso por base (#384) (04/12/2026)

- **Decisão:**
  - **Uma versão do aviso com a síntese para cada base.** A conversa com a equipe tem três bases,
    conforme os vídeos ligados (2026-12.2 sem vídeos, 12.3 com os da Ação, 12.4 com os das
    atividades, DEC-156). A síntese entra como uma variação de cada uma: 2026-12.1 = 12.2 + síntese,
    2026-12.5 = 12.3 + síntese e 2026-12.6 = 12.4 + síntese. Cada variação libera só as áreas que o
    próprio texto mostra (a 12.1 não libera os vídeos; a 12.5, só os da Ação). A versão atual é a
    variação da base atual quando `AI_SYNTHESIS_ENABLED` está ligada, e a base quando não está;
  - **o app tem a própria flag** (`VITE_AI_SYNTHESIS_ENABLED`), que escolhe a mesma versão do
    servidor (`SHOWN_PRIVACY_VERSION`) e mostra a seção `#sintese-ia` da Privacidade. Com a flag do
    servidor e sem a do app, o aceite grava a base, sem a área da síntese (`versionToRecord` aceita
    a base), e nada da síntese aparece;
  - **paciente:** a opção fica no cartão de cada psicóloga em Conta, como o "Lido" (DEC-117), e só
    aparece com o campo `aiSynthesis` no vínculo e a flag do app. Sem o aceite da área, o primeiro
    passo é ler e aceitar o aviso;
  - **psicóloga:** o cartão "Síntese do período" fica entre o "Para ler" e o Resumo do período,
    fechado no celular e aberto no computador, e só pede a síntese com `ON` na lista (DEC-157). O
    texto da IA é sempre texto simples; os links são só as fontes conferidas pelo servidor, que
    abrem a aba e a semana do registro;
  - **os números do período não aparecem no cartão:** o Resumo do período, logo abaixo, já os mostra
    para a mesma semana, e repetir os dois blocos de números empurraria os registros para baixo;
  - **Novidade e guia da ajuda ficam para o PR que ligar a funcionalidade.** As novidades e o guia
    da ajuda com IA não têm flag; anunciar agora divulgaria algo desligado, e o público "TERAPEUTA"
    inclui a psiquiatra, que não usa a síntese. A Privacidade e a Como funciona citam a síntese só
    com a flag do app.
- **Motivo:** com uma versão só (2026-12.1, sobre a 12.2), ligar a síntese em produção, onde a base
  atual é a 12.4, faria a versão atual andar para trás e tiraria dos aceites a área dos vídeos.
  Uma variação por base mantém a ordem e faz cada aceite valer exatamente pelo texto que a pessoa
  leu.
- **Limite conhecido:**
  - se as flags dos vídeos mudarem depois de alguém aceitar uma variação, o aceite continua valendo
    pelo texto que a pessoa leu, e a faixa pede o aceite da versão nova, como em toda troca de base;
  - a ordem fixa da lista põe a 12.1 depois da 12.4. Para quem aceitou a 12.1 e depois vê a 12.3 ou
    a 12.4 (síntese desligada e vídeos ligados), "em dia" passa a exigir também que o aceite cubra
    todas as áreas da versão atual, e a faixa aparece. Ao aceitar a base, o servidor grava a
    variação que junta os dois textos lidos (12.1 + 12.4 = 12.6; 12.1 + 12.3 = 12.5), em vez de
    manter a 12.1 e deixar os vídeos fechados (achado do revisor-regras). Só junta variação da
    síntese com as bases da conversa com a equipe; em produção, a base já é a 12.4, e a variação
    usada é a 12.6;
  - ao ligar, entre o deploy da API e o do front, quem aceita grava a base (o app ainda mostra a
    12.4) e a faixa volta até o front novo entrar. Ao desligar, o front vai antes da API (DEPLOY);
  - a semente local (`seed-dev`) cria uma síntese fictícia com áreas que a paciente dev liberou; a
    API esconde a síntese com área não liberada, e a semente antiga citava Sono e humor.

## DEC-159 — Autoria própria e contexto dos comentários na Comunidade (#249)

- **Decisão:** o feed autenticado indica em `isOwn` se uma publicação ou comentário aprovado pertence à conta da sessão. A interface usa esse indicador para o selo **Você**. Em **Seu conteúdo**, o comentário aponta para a publicação quando ela estiver aprovada e presente no feed da mesma sessão.
- **Motivo:** reconhecer o próprio conteúdo e encontrar a conversa original, inclusive quando duas pessoas escolhem o mesmo apelido.
- **Limite conhecido:** a resposta continua usando os dados do feed e nunca acrescenta identificadores de autoria. Conteúdo apagado permanece genérico, sem selo. Publicações ausentes ou fora de publicação aparecem como indisponíveis no cartão do comentário.

## DEC-160 — Revisão leve opcional com IA nos textos do paciente (#422) (04/12/2026)

- **Decisão:** entregar em dois PRs (API + migration antes das telas, DEC-056) uma **revisão leve opcional com IA** para ajudar pacientes que travam ao escrever relatos longos, preservando a voz autêntica exigida pela TCC:
  - **escopo estritamente leve:** corrige apenas erros óbvios de digitação/ortografia, acentuação, abreviações comuns em pt-BR (`pq`, `vc`, `mto`, `q`, `oq`, `fds`…), pontuação básica e quebra de parágrafos — **nunca** reescreve estilo para ficar "cativante", não suaviza emoções, não troca palavras por sinônimos e não altera números;
  - **6 grupos de relato longo permitidos:** observações de **Atividades** e **Ação**, **Situação / Comportamento / Consequência / Explicação alternativa** do RPD, **Situação / Comportamento / Consequência** de **Episódios de tensão**, **O que ficou combinado / Resposta** de **Tarefas** e respostas de **Meus Planos**. Ficam explicitamente de fora o **Pensamento automático** do RPD (frase literal central na TCC) e o **"Sobre mim"** (etapa posterior);
  - **contexto A (paciente) e imutabilidade (regras 1 e 2):** `GET /ai-text-review/csrf` e `POST /ai-text-review/review` exigem `requireAuth` e `requirePatient` (conta só de terapeuta recebe `403 PATIENT_PROFILE_REQUIRED`). A API nunca lê nem grava registros no banco: revisa apenas o texto em edição enviado pelo paciente, que decide na tela se aplica ou descarta; registros finalizados continuam imutáveis (`409`);
  - **CSRF e consentimento explícito destacado (LGPD art. 11):** token HMAC assinado vinculado à sessão (`faisca_text_review_csrf`, `httpOnly`, `SameSite=Strict`, `Secure` em produção) e header `X-CSRF-Token`, além de `accepted: true` e `consentVersion` exato (`ai-own-records-2026-12-04`) no corpo. O banco guarda apenas a contagem diária e o comprovante do aceite em `AiTextReviewUsage` (limpando linhas com mais de 30 dias e saindo em cascata com a conta) e o teto mensal global em `AiTextReviewMonthlyUsage`, **nunca** o texto original nem a sugestão. Esse desenho evita multiplicar combinações em `PRIVACY_VERSIONS` e pode ser compartilhado com a `#343`;
  - **filtro local de crise antes da IA:** a lista de temas delicados (autolesão, suicídio e morte) foi extraída para `backend/src/lib/sensitive-topics.ts` e compartilhada com a Síntese (DEC-152). Se o texto contiver algum desses termos, o servidor **não chama a OpenAI e não consome cota**, devolvendo `200 SKIPPED_SENSITIVE` com frase neutra;
  - **conferência rigorosa no servidor (`ai-text-review.validate.ts`):** antes de devolver a sugestão, o servidor verifica caracteres invisíveis/scripts não-latinos novos, proíbe novos rótulos diagnósticos/tratamento ou termos de crise, exige preservação 100% exata dos números na mesma ordem e executa alinhamento iterativo estrito das palavras na mesma ordem. Se a IA reescrever estilo, inserir/apagar palavras ou cair em *prompt injection*, a sugestão é descartada (`200 REJECTED`);
  - **provedor, limites e desligada por padrão:** OpenAI Responses API com projeto e chave próprios (`AI_TEXT_REVIEW_OPENAI_API_KEY`), `store: false`, JSON schema estrito e sem ferramentas. Começa desligada (`AI_TEXT_REVIEW_ENABLED=false` e `AI_TEXT_REVIEW_RETENTION_CONFIRMED=false`), com rate limit de 5 req/min por usuário, cota diária por conta (`AI_TEXT_REVIEW_DAILY_LIMIT`, padrão 15) e teto mensal global (`AI_TEXT_REVIEW_MONTHLY_LIMIT`, padrão 1000) reservados atomicamente na mesma transação;
  - **logs (regra 7):** `AI_TEXT_REVIEW_OPENAI_API_KEY`, `textoOriginal`, `originalText` e `reviewedText` entram em `SENSITIVE_KEYS` do pino; os logs gravam apenas `status`, modelo, tokens e duração — nunca `userId`, área clínica (`field`) ou motivo sensível junto à conta.
- **Motivo:** apoiar pacientes que travam na escrita ou usam ditado por voz sem distorcer o conteúdo clínico da TCC nem pressionar por "escrever bem". A conferência determinística no servidor, o filtro local de crise e as travas de custo/retenção espelham o rigor da DEC-145 e da DEC-152, e a entrega em dois PRs mantém o deploy seguro (DEC-056).
- **Limite conhecido:** conferir ordem das palavras não prova 100% que uma vírgula não mudou o sentido (*"Não quero ir"* vs *"Não, quero ir"*): por isso a tela (PR 2) sempre exige revisão antes/depois com destaque das alterações, escolha explícita e botão **Desfazer** até salvar. `store: false` não equivale a retenção zero na OpenAI: a ativação em produção depende de validação clínica com a psicóloga (exemplos fictícios), contrato/retenção confirmados e revisão jurídica já previstos na DEC-152.

## DEC-161 — Figuras padronizadas da Comunidade (#250)

- **Decisão:** a pessoa pode escolher uma figura do catálogo do Faísca e uma cor. A escolha é opcional no pedido de entrada e pode ser trocada ou removida depois. A psicóloga também pode escolher a própria figura na comunidade que administra. A escolha fica na participação ou na comunidade, na forma de um código, com `null` para a figura padrão. O feed usa a escolha atual ao lado do apelido em publicações e comentários aprovados. A figura do paciente aparece enquanto a participação e o vínculo com a psicóloga estiverem ativos. Conteúdo apagado mantém a apresentação genérica. Só a própria pessoa pode alterar sua figura; são exigidos os aceites da Comunidade e a permissão para participar ou administrar. A seleção fica restrita ao catálogo e descrita no aviso existente como preferência visual facultativa, dentro da mesma área da Comunidade.
- **Motivo:** personalizar a participação mantendo o apelido como identidade do grupo. As figuras seguem o visual do Faísca e a preferência serve só para a Comunidade.
- **Limite conhecido:** o catálogo é compartilhado e pode haver figuras iguais. A figura é decorativa; o apelido e o selo **Você** continuam indicando autoria. A API e a migração aditiva são publicadas antes do seletor (DEC-056).

## DEC-162 — Faísquinha interpreta a intenção da mensagem (#366) (04/12/2026)

- **Decisão:** a IA da ajuda passa a escolher, além das seções e do motivo, uma **abertura** e um
  **tema**, todos em listas fixas, e o servidor monta a resposta só com frases aprovadas, como na
  DEC-150:
  - **motivo novo `ambigua`:** a mensagem parece ser sobre o app, mas não dá para saber o que a pessoa
    quer fazer. A Faísquinha pergunta de volta; até três seções possíveis aparecem só como links, sem
    os trechos. Sem pista, a frase pede o que a pessoa quer fazer, com exemplos;
  - **abertura (`social`: nenhum, saudacao, agradecimento):** cumprimento ou agradecimento junto de
    outra intenção vira "Oi!" ou "De nada!" antes da resposta, inclusive no encaminhamento clínico.
    Mensagem só de cumprimento ou só de agradecimento continua com a frase da DEC-151, sem repetir a
    abertura;
  - **tema do assunto fora do app (`topic`: outro-app, tarefa, geral):** cada um tem a sua frase do
    limite. A frase anterior de "fora do app" é trocada pela do tema geral. Desabafo e relato de como
    a pessoa está continuam no motivo clínico;
  - **exemplos configuráveis pela equipe:** mensagens fictícias com a escolha esperada ficam em
    `help-intents.ts`, alteradas por PR. Uma lista entra nas instruções; outra, separada e nunca
    enviada nas instruções, serve para avaliar frases novas, inclusive com intenções combinadas, num
    script local que chama o modelo de verdade (`scripts/help-intent-eval.ts`);
  - **o envio não muda:** a OpenAI continua recebendo só a pergunta, o guia público e os exemplos
    fictícios. O aceite `help-2026-11-27`, a cota e o CSRF ficam iguais, e a tela não muda, porque os
    links da mensagem ambígua usam o lugar das fontes.
- **Motivo:** o usuário aprovou o desenho e as frases da #366. A pessoa que só agradece, escreve algo
  vago ou pergunta algo fora do app recebia a mesma frase genérica, e um "oi" junto da dúvida era
  ignorado. Escolher em listas fixas mantém a garantia da DEC-145 de que nenhuma palavra do modelo
  aparece na tela; exemplos fora das instruções medem se a IA reconhece frases que nunca viu.
- **Limite conhecido:** a IA pode errar a intenção, por exemplo tratar uma dúvida vaga como assunto
  fora do app, mas toda frase possível já foi aprovada e nenhuma dá orientação clínica. Na mensagem
  ambígua, os links ficam no lugar chamado "Fontes da resposta" pelo leitor de tela. A avaliação
  local custa uma chamada por frase e depende da chave da ajuda no ambiente de quem roda. Os textos
  continuam iguais com a Linguagem direta (DEC-150).
  O teto de resposta do modelo passou de 300 para 1000 tokens: com 300, perguntas vagas como
  "Como edito?" voltavam incompletas, porque o raciocínio do modelo gastava o teto. Na avaliação
  local de 05/12/2026, com o modelo de produção, a IA acertou as 22 frases.

## DEC-163 — Link privado para compartilhar um registro (#226) (05/12/2026)

- **Decisão:** o paciente escolhe uma profissional com vínculo ativo e acesso à área. A API guarda um identificador aleatório por registro e vínculo, sem copiar o conteúdo. O aparelho recebe apenas a mensagem neutra e o link `/r/:id`. Ao abrir, a pessoa entra no Faísca e a API confere a destinatária, o vínculo, a área, os aceites que se aplicam e a existência do registro. Só então devolve a localização para abrir o registro na tela habitual. Apagar o registro ou desfazer o vínculo remove a referência. Limpar uma caixa de Sono e humor ou Remédio do dia remove o link daquela caixa.
- **Motivo:** dar à profissional um caminho direto para o registro, usando o canal que vocês já usam e mantendo as permissões do Faísca.
- **Limite conhecido:** o menu de envio depende do aparelho. Também dá para copiar a mensagem e o link. O Faísca não envia mensagens nem confirma entrega. Uma pessoa com o link encaminhado não ganha acesso. Na visão da psiquiatra, o período continua terminando até hoje (DEC-099). A API entra primeiro, seguida pelas telas (DEC-056).

## DEC-164 — Dicas discretas de recursos do app (#153) (05/12/2026)

- **Decisão:** entregar em dois PRs (API + migration antes das telas, DEC-056) um sistema de **dicas
  discretas** que apresentam recursos pouco descobertos do Faísca (cores, acessibilidade, instalar no
  celular, busca nos registros, ditado, Sobre mim, 2FA e fluxo da profissional):
  - **formato e prioridade:** cartão discreto no fluxo da página (não modal), no mesmo espaço do card
    de Novidades, mas **nunca** junto com ele nem com a faixa do aviso de privacidade. Prioridade:
    `aviso de privacidade > Novidades > dica`. Nunca aparece no meio de um formulário ou diálogo
    aberto;
  - **no máximo uma dica por dia (fuso America/Sao_Paulo):** a tabela `SeenTip` (`userId`, `tipId`,
    `seenAt`, única por `(userId, tipId)`, `ON DELETE CASCADE`) guarda na conta quais dicas já foram
    vistas, para valer em todos os aparelhos; `seenAt` no fuso `America/Sao_Paulo` garante o limite de
    uma por dia;
  - **preferência em Conta:** `User.tipsDisabled` (padrão `false`), exposto no `/auth/me` e alterado em
    `PUT /tips/preference` (`{ disabled }`), controla a opção **"Não mostrar mais dicas"** em Conta →
    Notificações;
  - **rotas e isolamento (regra 1, contexto C):** `GET /tips`, `POST /tips/seen` e `PUT /tips/preference`
    exigem `requireAuth` e operam apenas na própria conta (`req.user.id`), sem expor textos clínicos.
    `GET /tips` devolve `disabled`, `seenToday`, `seenTips` e sinais agregados mínimos da própria conta
    (`accountAgeDays`, `patientRecordsCount`, `hasAboutMe`, `has2fa`). `POST /tips/seen` valida o
    `tipId` contra o catálogo e contra o perfil da conta (`TODOS`, `PACIENTE` ou `TERAPEUTA`), é
    idempotente e devolve `400 TIP_NOT_FOR_PROFILE` para dica de outro perfil;
  - **som no cartão:** fica fora desta entrega (etapa posterior, opcional e desligado por padrão).
- **Motivo:** muitos recursos do Faísca ficam em Conta ou passam despercebidos no uso diário. Um
  cartão discreto, limitado a uma vez por dia e sempre fora de formulários, ajuda na descoberta sem
  interromper quem abre o app num momento sensível. Guardar na conta garante consistência entre
  aparelhos e evita repetir dicas já dispensadas.
- **Limite conhecido:** o catálogo inicial tem 7 dicas com textos no front (incluindo versão em
  Linguagem direta) e gatilhos simples baseados em idade da conta, contagem de registros e tela
  visitada. Dicas mais contextuais e o som opcional ficam para etapas futuras.

## DEC-165 — Atalhos da Faísquinha por tema (05/12/2026)

- **Decisão:** os atalhos da Faísquinha (DEC-149) passam de dois grupos fixos para **cinco temas** — Conhecer o
  Faísca, Registrar, Consultas e profissional, Organizar e Conta e celular —, escolhidos em "Sobre o que é a sua
  dúvida?". Cada tema mostra três perguntas inteiras, todas com resposta numa seção do guia público. O tema
  aberto no começo é Conhecer o Faísca, os temas continuam disponíveis depois da primeira pergunta e Limpar
  conversa volta ao primeiro tema. O botão
  do tema indica a escolha com `aria-pressed` e um ✓ além da cor; o grupo de perguntas leva o nome do tema, e
  os atalhos ficam fora do anúncio da conversa para o leitor de tela.
- **Motivo:** o usuário pediu mais quebra-gelos e escolheu, entre duas prévias, a opção por temas: cabem 15
  perguntas sem deixar o painel alto, e a conversa não começa lá embaixo no celular. Mais temas cabem depois
  sem mudar o desenho.
- **Limite conhecido:** as perguntas são as mesmas para paciente e profissional; atalhos próprios da
  profissional ficam para depois. Tocar num atalho só preenche o campo: o envio continua exigindo o
  **Autorizar e enviar** (DEC-149) e conta na cota diária.

## DEC-166 — Novidade da síntese só para psicólogas, guia da Faísquinha atrás da flag e avaliação fictícia (#384) (08/12/2026)

- **Decisão:** fechar o código da #384 deixando a Novidade e a seção do guia da Faísquinha prontas no
  repositório, ambas **condicionadas às flags** (`AI_SYNTHESIS_ENABLED` na API e
  `VITE_AI_SYNTHESIS_ENABLED` no app), sem expor nada enquanto a funcionalidade continuar desligada:
  - **novo público `PSICOLOGA` nas novidades:** além de `TODOS`, `PACIENTE` e `TERAPEUTA`, o sistema
    de novidades passa a distinguir `PSICOLOGA` (`hasTherapistProfile && professionalKind === 'PSICOLOGIA'`).
    A novidade `2026-12-sintese-ia` usa esse público (no front, campo `psychologist` + `enabled: AI_SYNTHESIS_SHOWN`),
    de modo que pacientes e psiquiatras nunca a veem;
  - **novidade condicionada à flag:** com `AI_SYNTHESIS_ENABLED=false`, `2026-12-sintese-ia` não entra
    em `pendingAnnouncement` nem em `currentAnnouncement()`. Assim, contas novas criadas antes do
    lançamento nascem na novidade anterior (`2026-11-destacar-atividade`) e verão `2026-12-sintese-ia`
    quando a flag for ligada;
  - **guia da Faísquinha atrás da flag:** a seção `sintese-ia` (com âncora `#sintese-ia` em Como
    funciona) só entra no guia ativo, no schema JSON enviado à OpenAI e na conferência de fontes
    quando `AI_SYNTHESIS_ENABLED` está ligada;
  - **script local de avaliação (`npm run synthesis:eval`):** envia uma massa 100% fictícia em memória
    (múltiplas áreas em 6 semanas, um caso controlado com tema sensível e um caso de injeção de
    instrução) ao provedor da OpenAI com `store: false`, passa o retorno pela `validateSynthesis` real
    do servidor e imprime relatório de aprovação, tokens, protocolo de crise e textos aprovados.
- **Motivo:** manter o código da Fase 1 da #384 completo e sem dívida técnica, sem obrigar o gasto
  imediato com revisão jurídica ou contrato de retenção zero antes de haver demanda real. Quando o
  responsável decidir ligar as flags na ordem do `DEPLOY.md`, a Novidade e a Faísquinha entram juntas
  automaticamente, sem precisar de outro PR de código.
- **Limite conhecido:** o script `synthesis:eval` depende de uma chave da OpenAI no `.env` local
  (`AI_SYNTHESIS_OPENAI_API_KEY` ou `OPENAI_API_KEY`) e não roda no CI. A ativação em produção
  continua condicionada aos pré-requisitos da DEC-152 (qualidade com dados fictícios, contrato/retenção
  com a OpenAI e opinião de direito digital).

## DEC-167 — Frases de acolhimento no início e ao salvar (08/12/2026)

- **Decisão:** o paciente passa a ver **frases de acolhimento**, voltadas à literatura, ao amor pela vida e à
  gentileza consigo:
  - **de onde vêm:** uma lista fixa de 30 frases escritas para o Faísca e aprovadas uma a uma pelo usuário, em seis
    grupos (presença, acolhimento, amor pela vida, reflexão, gentileza e esperança). Sem IA, sem autor famoso
    (direito autoral e frases atribuídas errado) e sem nada que possa ferir quem está mal: ordens ("supere"),
    promessas de que tudo passa, comparação, produtividade, morte ou sofrimento em tom poético. Um teste barra
    essas palavras na lista;
  - **no início:** em Meus registros, o cartão **Para hoje**, com uma frase por dia, escolhida só pela data no fuso
    do app: a mesma o dia todo, diferente da de ontem, e todas aparecem antes de repetir;
  - **ao salvar:** junto do ✓ ao concluir uma atividade ou avaliar uma Ação (DEC-135), uma frase curta sorteada
    entre acolhimento, gentileza e esperança. Substitui a proposta da #301 (frase ao salvar);
  - **Linguagem direta** (DEC-076): só as frases marcadas como literais;
  - **leitor de tela:** ao salvar, continua ouvindo só "Registro guardado."; a frase fica fora da região viva,
    para ter menos ruído (escolha do usuário);
  - **desligar:** "Não mostrar frases" no cartão ou **Conta → Personalização → Frases de acolhimento**. A escolha
    fica no aparelho, por conta, como o som ao salvar, e começa ligada;
  - **privacidade:** a escolha da frase nunca olha humor, notas ou registros, e nada vai para a API.
- **Motivo:** o usuário pediu frases que toquem e façam refletir, sem gatilho. Uma lista curada passa pelo olhar
  dele antes de entrar, não custa nada, não envia dado a terceiros e não muda nenhuma regra inviolável.
- **Limite conhecido:** só o paciente vê; a profissional não tem frases por ora. Ao salvar, a frase aparece só onde
  já existe o ✓ (atividade concluída e Ação avaliada); Pensamentos, Tensão e os demais ganham junto com a #300. Guardar
  frases favoritas numa "gaveta de frases" pessoal fica para uma segunda etapa, porque exige guardar dado por
  pessoa no banco.

## DEC-168 — Gaveta de frases guardada na conta (08/12/2026)

- **Decisão:** o paciente pode guardar as frases de acolhimento (DEC-167) que o tocaram numa **gaveta de frases**:
  - **onde guarda:** na conta, e não no aparelho, para as frases não sumirem ao trocar de celular. A tabela
    `FavoritePhrase` guarda só a pessoa, o **código fixo da frase** (`f01` a `f30` hoje; o Zod e o CHECK no banco conferem só o formato, `f` e dois
    dígitos, para frases novas não pedirem migration) e a data;
    nunca texto escrito pela pessoa. A lista continua no front: se um texto for ajustado, a frase guardada segue
    valendo; se uma frase sair da lista, ela some da gaveta sem erro. Excluir a conta apaga a gaveta;
  - **API** (contexto do paciente, só a própria gaveta): `GET /phrases/favorites`,
    `PUT /phrases/favorites/:phraseId` (idempotente) e `DELETE /phrases/favorites/:phraseId`. Sem sessão, 401;
    conta só de profissional, 403. A profissional nunca vê a gaveta de ninguém;
  - **telas** (segundo PR, depois da API no ar, DEC-056): o botão **Guardar frase** só no cartão "Para hoje"
    (não na frase que aparece ao salvar, para o momento de salvar continuar leve) e a seção **Minhas frases** em
    Conta › Personalização, com "Tirar da gaveta";
  - **sem pressão:** nada de contador, ranking ou "frase mais guardada", e ninguém vê a gaveta de outra pessoa.
- **Motivo:** o usuário quis guardar as frases que tocam e escolheu a conta, para elas acompanharem a pessoa em
  qualquer aparelho. O código da frase não é dado de saúde, então não muda o aviso de privacidade (DEC-055,
  DEC-061), e a rota é do próprio paciente, sem exceção nova na regra 1.
- **Limite conhecido:** o app ainda não tem "baixar meus dados" (#88); quando tiver, a gaveta entra no arquivo.
  Uma frase ao salvar só pode ser guardada quando aparecer no cartão do dia (as 30 passam por ele em 30 dias).

## DEC-169 — Versão curta opcional da Síntese do período para o paciente (Fase 2 da #108, #464) (08/12/2026)

- **Decisão:** rever o ponto da DEC-152 em que o paciente dependeria da liberação manual da psicóloga para
  ver a síntese. Agora o próprio paciente decide, por vínculo com psicóloga, se quer ver uma **versão
  curta e acolhedora** da síntese já gerada:
  - **preferência no vínculo:** coluna `TherapistLink.aiSynthesisPatientVisible` (`false` por padrão),
    exposta em `GET /link` (só com `AI_SYNTHESIS_ENABLED` e vínculo `PSICOLOGIA`) e alterada em
    `PUT /link/:linkId/ai-synthesis` (`{ consent, patientVisible? }`). Desligar `consent` ou desfazer o
    vínculo apaga as sínteses e volta `aiSynthesisPatientVisible` para `false`;
  - **leitura do paciente (`GET /ai-synthesis`):** contexto de paciente (sempre `req.user.id`, sem
    parâmetro de outro usuário e **sem nova exceção à regra 1**). Exige `AI_SYNTHESIS_ENABLED`, aceite da
    área `aiSynthesis` e vínculo ativo `PSICOLOGIA` com `aiSynthesisConsentAt` e
    `aiSynthesisPatientVisible = true`. Devolve **apenas** sínteses `PRONTA`, filtradas no servidor para
    as 3 seções descritivas (`MAIS_APARECE`, `MUDOU` e `AJUDA`), sem itens de registros apagados, sem
    `HIPOTESES`, `PERGUNTAS`, `NAO_DA_PARA_CONCLUIR`, `sensitive` nem `metrics`. Sínteses sem achados
    nessas 3 seções (ou em `BASE_INSUFICIENTE`/`FALHOU`/`GERANDO`) não aparecem, para evitar qualquer
    cobrança ao paciente;
  - **entrega em dois PRs (DEC-056):** PR 1 traz a migration, a API e os testes; PR 2 traz a opção em
    Conta (`AiSynthesisSetting`), o cartão recolhido por padrão em Meus registros e a atualização da
    página Como funciona.
- **Motivo:** permitir que o paciente acompanhe o próprio caminho se assim desejar, com custo zero extra
  de OpenAI (reaproveita a síntese já gerada pelo job do vínculo), sem enviar dados novos ao provedor (não
  exige nova versão do aviso de privacidade) e sem abrir exceção de escrita para a psicóloga na regra 1.
- **Limite conhecido:** depende de vínculo ativo com psicóloga e da síntese já habilitada nele; pacientes
  sem psicóloga vinculada (ou só com psiquiatra) não geram síntese própria nesta fase. A síntese para a
  psiquiatra continua adiada.

## DEC-170 — Dados próprios da profissional no Consultório (#432) (08/12/2026)

- **Decisão:** o Consultório usa rotas próprias em `/practice`. Durante o piloto, a API exige
  sessão válida, perfil de psicóloga ou psiquiatra, e-mail em `PRACTICE_ACCESS_EMAILS` e verificação
  em duas etapas ativa em cada requisição. Para abrir o Consultório, a profissional aceita o
  aviso específico na versão `2026-12.7`. O aceite da versão geral do Faísca é independente.
- **Dados próprios:** nas próximas etapas, fichas, agenda, anotações e pagamentos registrados pela
  profissional pertencem ao Consultório dela. A API identifica a dona pela sessão e limita leitura
  e escrita a ela. Isso inclui fichas de pessoas sem conta. Um vínculo pode servir de referência
  para leitura dos registros do paciente pelas rotas existentes, sujeita a vínculo ativo, área
  liberada e aceites aplicáveis. Encerrar o vínculo tira o acesso aos registros do paciente e
  preserva a ficha própria da profissional.
- **Motivo:** separar o trabalho da profissional do diário do paciente permite gerir o consultório
  sem ampliar o compartilhamento já escolhido no Faísca. Só a conta convidada e protegida por 2FA
  pode participar do piloto.
- **Limite conhecido:** a fundação entrega autorização e comprovante versionado do aceite. A API
  ainda não recebe ou guarda fichas, agenda, anotações ou pagamentos. Antes de tratar dados de
  pacientes no Consultório, levar à revisão jurídica o contrato de operador (DPA), os prazos de
  guarda, a devolução e exclusão quando a profissional sair e a verificação de CRP/CRM (DEC-016).
  O aviso documenta a profissional como controladora dos dados de seus pacientes no Consultório e
  o Faísca como operador desses dados, conforme as instruções da profissional.
  A migration do aceite cita a numeração do rascunho, anterior à renumeração desta decisão.

## DEC-171 — Frases de acolhimento e gaveta também para as profissionais (09/12/2026)

- **Decisão:** as frases de acolhimento (DEC-167) e a gaveta de frases (DEC-168) passam a valer também para as
  profissionais (psicólogas e psiquiatras):
  - **API:** `GET`, `PUT` e `DELETE /phrases/favorites` aceitam **qualquer perfil** (antes, só paciente;
    a conta só de profissional recebia 403). Continua sempre a gaveta **da própria conta**: o id sai da
    sessão, não há parâmetro de outra pessoa, e nem o vínculo ativo abre a gaveta do paciente para a
    profissional ou a dela para o paciente. Conta com os dois perfis tem uma gaveta só;
  - **exceção na regra 1:** é uma escrita do lado da profissional que grava apenas o próprio
    `FavoritePhrase` (só o código da frase), sem tocar em dado de paciente, como o "já vi" do mural da
    equipe (DEC-155). Entrou no AGENTS.md, no `backend/CLAUDE.md`, no `revisor-regras` e na skill
    `nova-rota-api`;
  - **substitui, na DEC-168,** o 403 para conta só de profissional, o "a profissional nunca vê a gaveta de
    ninguém" (agora: só a própria) e o "sem exceção nova na regra 1";
  - **frases novas:** um grupo **"cuidar de quem cuida"**, com 10 frases (`f31` a `f40`), aprovadas pelo
    usuário, que aparecem **só na tela da profissional**, junto das 30 de antes. Não citam pacientes nem
    casos e não cobram desempenho. O paciente continua só com as 30;
  - **telas** (segundo PR, depois da API no ar, DEC-056): o cartão "Para hoje", com o mesmo estilo de
    citação, em **Meus pacientes**; o interruptor "Frases de acolhimento" e **Minhas frases** em
    Conta › Personalização. **Sem** a frase ao salvar para a profissional, porque as telas dela quase não
    têm o retorno de "salvo" com ✓.
- **Motivo:** o usuário pediu as frases também para as profissionais, com um grupo pensado para quem cuida.
  O código da frase não é dado de saúde nem de paciente, então o aviso de privacidade não muda (DEC-055).
- **Limite conhecido:** quem tem os dois perfis pode ver frases do dia diferentes em cada tela, porque as
  listas têm tamanhos diferentes (30 e 40). A escolha de mostrar ou não as frases continua no navegador,
  uma por conta, e vale para as duas telas.

## DEC-172 — Fichas de pacientes no Consultório (#433) (13/12/2026)

- **Decisão:** cada ficha pertence à psicóloga ou psiquiatra que a cadastrou no próprio
  Consultório (DEC-170). A profissional cria e edita nome ou apelido (120 caracteres), contato
  opcional (160) e observação administrativa curta (300). Arquivar retira a ficha da lista ativa.
  Excluir a conta da profissional exclui as fichas do banco ativo.
- A ficha pode existir sem conta no Faísca. A profissional pode associá-la a um vínculo ativo
  da própria conta, ou retirar a associação. Essa operação não cria, encerra ou altera o vínculo
  na conta do paciente. O fim do vínculo preserva a ficha e fecha o acesso aos dados da conta do
  paciente. A leitura compartilhada usa as mesmas rotas, permissões e aceites de antes.
- O aviso próprio passa à versão `2026-12.8` para descrever os dados da ficha (DEC-042).
  O desenvolvimento e a validação usam dados fictícios. As questões de guarda e exclusão indicadas
  na DEC-170 continuam previstas para revisão antes do tratamento de dados reais no piloto.
- **Motivo:** permitir o cadastro das pessoas atendidas sem depender de inscrição no Faísca e
  dar à profissional acesso aos registros já compartilhados pelo paciente a partir da ficha.
- **Limite conhecido:** agenda, anotações de sessão e pagamentos seguem nas respectivas etapas.
  A migration e a API são aditivas e precedem o PR de interface (DEC-056).

## DEC-173 — Minha jornada com IA: leitura longitudinal sob demanda para o paciente (#475) (13/12/2026)

- **Decisão:** o paciente passa a poder gerar, sob demanda, uma leitura longitudinal opcional
  (**"Minha jornada com IA"**) sobre o próprio histórico, independente de ter vínculo com psicóloga:
  - **autorização (regra 1):** contexto estritamente de paciente (`req.user.id` em `/ai-journey`,
    `/ai-journey/consent` e `/ai-journey/generate`). Contas só de profissional recebem 403. Nenhuma
    profissional vê, dispara ou altera a leitura; **sem nova exceção à regra 1**;
  - **frequência e base mínima:** sob demanda, com intervalo mínimo de **30 dias** entre leituras
    `PRONTA` (falhas do provedor e `BASE_INSUFICIENTE` não consomem o intervalo). Exige histórico de
    pelo menos **60 dias**, **2 meses** diferentes com registros, **20 registros** e **2 áreas**;
  - **duas camadas e "Sobre mim":** o servidor calcula a série mensal (`monthlyMetrics`, fora do
    texto da IA) e envia à OpenAI Responses API (`store: false`, JSON estrito, projeto e chave
    próprios `AI_JOURNEY_*`) essa linha do tempo relativa (`mes: 1, 2...`, sem datas do calendário),
    o **"Sobre mim"** (`aboutMe`, `goals`, `habits`, código `sobre_mim`) e uma amostra balanceada de
    até 350 registros (150 mil caracteres) das 7 áreas da síntese atual. Remédios, agenda, fotos,
    vídeos, nome, e-mail e identificadores nunca entram no envio;
  - **validação e tom:** 5 seções descritivas (`MUDOU`, `SOBRE_MIM`, `AJUDA`, `TEMAS`, `LIMITES`),
    sem nota ou veredito de evolução, sem diagnóstico/rótulo clínico, sem remédios, sem algarismos
    no texto da IA e com detecção de temas delicados no servidor (frase fixa e neutra, sem canal de
    crise). Guarda até as **4 leituras mais recentes** (`PatientJourneyAnalysis`) e teto mensal
    global (`AiJourneyUsage`). Desligar o consentimento ou excluir a conta apaga tudo na hora;
  - **aviso de privacidade:** nova área `aiJourney` na versão **`2026-12.9`** (2026-12.7 e 2026-12.8
    são do Consultório, DEC-170 e DEC-172), começando desligada por flag (`AI_JOURNEY_ENABLED` e
    `VITE_AI_JOURNEY_ENABLED`).
- **Motivo:** permitir que o paciente acompanhe padrões e mudanças ao longo dos meses (inclusive em
  relação ao que escreveu no "Sobre mim") mesmo sem vínculo com psicóloga, sem estourar contexto ou
  custo da API e preservando todas as proteções clínicas e de privacidade da DEC-152 e da DEC-169.
- **Limite conhecido:** começa desligada por variável de ambiente e só deve ser ligada após
  confirmação do contrato/retenção com a OpenAI e validação com dados fictícios.

## DEC-174 — Compartilhamento opcional de "Minha jornada com IA" com a psicóloga (#481) (14/12/2026)

- **Decisão:** o paciente pode escolher, de forma opcional e revogável, compartilhar suas leituras de
  **"Minha jornada com IA"** (DEC-173) com a **psicóloga** vinculada:
  - **controle do paciente:** coluna `TherapistLink.aiJourneySharedAt` (`null` por padrão), alterada
    em `PUT /ai-journey/share` (`{ linkId, shared }`, com `requireAuth`, `requirePatient` e proteção
    CSRF). Só vale para vínculo ativo `PSICOLOGIA` (psiquiatra retorna 409). Desligar "Minha jornada"
    ou encerrar o vínculo zera `aiJourneySharedAt` na hora;
  - **leitura da psicóloga (regra 1):** rota somente leitura `GET /therapist/patients/:patientId/ai-journey`
    sob o prefixo só-GET de `therapist.routes.ts` (**sem exceção de escrita à regra 1**). Exige
    vínculo ativo `PSICOLOGIA`, aceite do aviso `aiJourneyShare` pelas duas pessoas, consentimento de
    "Minha jornada" e compartilhamento ligado no vínculo. Psiquiatra e profissionais sem vínculo
    recebem 403;
  - **respeito às áreas liberadas (DEC-097):** na leitura da psicóloga, a API filtra automaticamente
    qualquer item ou métrica mensal de áreas não liberadas no vínculo (incluindo `"Sobre mim"` quando
    `ABOUT_ME` não está liberado e humor/sono quando `SLEEP_MOOD` não está liberado) e registros
    apagados;
  - **aviso de privacidade:** nova área `aiJourneyShare` na versão **`2026-12.10`**, atualizando a
    seção `#minha-jornada-ia` em `/privacidade` para informar que por padrão só o paciente vê e que o
    compartilhamento com a psicóloga é opcional e revogável.
- **Motivo:** permitir que o paciente leve a leitura longitudinal da própria jornada para a terapia
  com a psicóloga quando desejar, mantendo controle total do paciente e respeito estrito à Regra 1.
- **Limite conhecido:** disponível apenas para psicóloga vinculada; psiquiatra continua de fora.

## DEC-175 — Agenda do Consultório e convites por consulta (#434) (14/12/2026)

- **Decisão:** cada horário pertence à profissional e a uma ficha do Consultório. A agenda tem
  visão diária e semanal. A profissional pode marcar uma consulta avulsa e gerar ocorrências
  semanais ou quinzenais com data final. Remarcações e desmarcações afetam uma ocorrência.
- Com vínculo ativo, cada ocorrência gera um convite separado. Só o paciente desse vínculo pode
  aceitar ou recusar. O aceite usa a mesma verificação de conflitos da agenda pessoal e grava uma
  consulta avulsa. Convites pendentes e recusados ficam fora da agenda e do ciclo do paciente.
- Remarcar invalida a proposta anterior. Enquanto a ficha está associada ao vínculo ativo, a
  retirada de um convite pode cancelar somente a consulta originada dele que ainda está associada.
  Alterar a consulta pela agenda pessoal retira essa associação. Quando acaba o vínculo ou a ficha
  perde a associação, convites pendentes deixam de estar disponíveis e aceites anteriores permanecem
  na agenda pessoal sob controle do paciente.
- O aviso próprio do Consultório passa para `2026-12.11`. Para aceitar o convite, continua valendo
  o aceite da área de agenda do paciente. O piloto continua sob as condições da DEC-170. Os horários
  são exibidos no fuso de São Paulo, e as ocorrências do Consultório guardam o instante em UTC.
- **Motivo:** organizar a agenda da profissional e propor consultas sem copiar a ficha nem
  transferir à profissional o controle da agenda pessoal.
- **Entrega:** API e migration antes das telas (DEC-056).

## DEC-183 — Seleção de registros para marcar como lidos (#521)
- **Decisão:** na visão Para ler (DEC-058), a profissional pode entrar em modo de seleção e escolher
  registros pendentes de diferentes áreas, inclusive da pauta atual. A contagem acompanha as escolhas
  e o botão Marcar selecionados como lidos pede confirmação. A pauta conserva os registros lidos.
  O modo de seleção mantém as escolhas ao carregar mais (DEC-139), descarta as que saem da lista e
  encerra ao cancelar, confirmar com sucesso, trocar de paciente ou sair da visão. Uma falha permite
  tentar novamente com os itens ainda disponíveis. As ações individuais e de marcar todos ou demais
  permanecem disponíveis fora desse modo. Reutiliza `PUT /therapist/read-marks/:patientId` da DEC-057,
  com as verificações de vínculo, área, aceites e titularidade já existentes e até 500 itens únicos.
- **Motivo:** agilizar a organização das leituras de vários registros sem exigir uma marcação por vez.
- **Limite conhecido:** só é possível escolher registros carregados na visão Para ler e as prioridades
  atuais disponíveis. Os registros de pautas anteriores continuam somente para consulta.

## DEC-186 — Filtro por tipo de registro na visão Para ler (19/12/2026)
- **Decisão:** na visão **Para ler** (`/pacientes/:id?aba=para-ler`, DEC-058), a profissional pode
  filtrar a lista por **um tipo de registro por vez** (`Todos` ou um tipo entre Atividades,
  Pensamentos, Tensão, Ação, Meus Planos, Tarefas e Sobre mim), salvo na URL em `?tipo=...`:
  - a barra de filtros só aparece quando há **2 ou mais tipos** com registros pendentes, mostrando o
    chip `Todos` e apenas os tipos com contagem maior que zero;
  - o filtro também vai para a API (`GET /therapist/patients/:patientId/unread?type=...`) antes da
    paginação de 50 itens por cursor (DEC-123), mantendo `counts` com o total global de todas as
    áreas cobertas; tipo fora das áreas liberadas ou sem aceite de privacidade continua bloqueado
    (`null` em `counts` e sem retornar registros);
  - com filtro ativo, o botão em lote passa a marcar **somente os registros carregados do tipo
    filtrado** (`Marcar <Tipo> como lidos (N)`), com confirmação avisando que os outros tipos
    continuam pendentes;
  - durante o modo **Selecionar registros** (DEC-183), trocar o filtro limpa a seleção atual e
    mantém o modo aberto;
  - as **Prioridades para a próxima sessão** (pauta) continuam sempre visíveis no topo, fora do
    filtro;
  - quando o último registro do tipo filtrado é lido (ou a área deixa de estar disponível), a tela
    volta automaticamente para `Todos` com aviso acessível.
- **Motivo:** quando acumulam muitos registros pendentes de áreas diferentes, a profissional
  consegue revisar um tipo por vez (por exemplo, só Pensamentos ou só Tarefas) sem precisar rolar
  a lista inteira nem navegar período por período nas abas do ciclo.
- **Limite conhecido:** o filtro é de seleção única (um tipo por vez); combinar múltiplos tipos ao
  mesmo tempo fica para depois, se fizer falta.

## DEC-187 — Menções a outros registros no texto (#222) (19/12/2026)

**Decisão.** Permitir referências inseridas pelo paciente nos campos narrativos dos registros
ligáveis, usando o seletor existente. Cada menção guarda a posição no texto, o campo e a ligação
entre os dois registros, em tabela própria. O texto permanece separado dos metadados. A ligação é
criada junto com a gravação do registro e reutilizada se já existir. Remover uma menção conserva
a ligação; desligar ou apagar o destino remove as referências. A API aplica as permissões e os
aceites da DEC-111 em toda leitura, inclusive para a profissional.

**Motivo.** Permitir ao paciente relacionar registros no contexto em que os escreveu, com acesso
direto ao original e sem duplicar conteúdo de outra área.

**Limite conhecido.** Até 50 menções por registro. Os títulos, datas, notas e outros campos
estruturados continuam com suas regras de preenchimento. Clientes antigos que alterem o texto
sem atualizar as posições descartam as menções daquele campo; as ligações permanecem. Sem IA.

## DEC-188 — Praticar: treino de padrões de pensamento, sem placar e sem gravar (#531) (20/12/2026)

**Decisão.** Criar **Praticar** (`/praticar`), um treino de psicoeducação da TCC: "Que pensamento é
esse?". A pessoa vê uma situação e um pensamento inventados, marca os padrões que acha que aparecem
(lista de 8: tudo ou nada, generalização, filtro mental, leitura mental, catastrofização, raciocínio
emocional, "deveria" e rótulo), nenhum ou **Não tenho certeza**, e lê a explicação: padrões que
aparecem, os que também fazem sentido e uma pergunta para pensar. Três dos 15 exemplos são de
preocupação que faz sentido, sem padrão forte, para o treino não ensinar que toda preocupação é
distorção.
- **Um exemplo por vez, sorteado a cada visita**, sem repetir na mesma visita. Depois da explicação,
  **Mais um exemplo** ou **Por hoje é só**. Os dois exemplos do chefe (mesma situação, pensamentos
  diferentes) vêm sempre juntos.
- **Sem placar, contador, nível, sequência, cronômetro ou cor de certo e errado.** O que a pessoa
  marcou aparece em tom neutro ao lado da explicação.
- **Nada é gravado:** o conteúdo fica fixo no front, sem chamada à API, sem banco e sem guardar no
  aparelho. A ordem sorteada e as escolhas somem ao sair da tela. Por isso não há aviso de
  privacidade novo nem acesso da profissional ao uso do paciente.
- **Para qualquer perfil com sessão** (paciente, psicóloga e psiquiatra), no menu principal, entre
  Mensagens e Ajuda. Há um convite discreto em Pensamentos e uma seção em Como funciona. Sem sessão,
  a rota leva ao login e volta ao treino. No celular, os itens do cabeçalho ganharam menos respiro
  lateral (cada um com pelo menos 44 px) para os cinco caberem numa linha a partir de 360 px; em
  320 px, o último desce para uma segunda linha.
- **Conteúdo:** escrito com palavras do Faísca a partir de fontes da TCC (Beck; Burns; Centre for
  Clinical Interventions; NHS), citadas na própria tela, e aprovado pelo Lucas. Exemplos sem temas
  pesados e sem marcar o gênero de quem lê. Linguagem direta (DEC-076) tem uma versão literal de cada explicação.

**Motivo.** A TCC é uma terapia de aprender habilidades. Reconhecer padrões com exemplos
inventados, entre as sessões, ajuda a pessoa a preencher o Registro de Pensamentos sem expor um
pensamento real. A discussão #530 reuniu as opiniões do Claude, do Codex e do Antigravity: começar
por este treino, aceitar mais de uma resposta e não transformar o treino em prova. O Lucas preferiu
um exemplo por vez, em vez de uma sequência de 15, para não parecer um questionário a terminar.

**Limite conhecido.** São 15 exemplos; com mais, o sorteio pode mudar. Como nada é gravado, a pessoa
pode ver de novo um exemplo em outra visita. Caça às evidências, Mito ou verdade e respiração guiada
(propostas 2 a 4 da #530) ficam para depois.

## DEC-189 — Praticar: 30 exemplos e retorno sobre o que foi marcado a mais (#536) (24/12/2026)

**Decisão.** Complementa a DEC-188.
- **30 exemplos** em vez de 15, seis deles sem padrão forte. Sorteio, par do chefe e nada gravado
  continuam iguais.
- **"Sobre o que mais você marcou":** padrão marcado que não está nos principais nem em "Também faz
  sentido" aparece com a definição e a frase de que aparece pouco no exemplo, sem certo nem errado.
- Três exemplos ganharam um padrão em "Também faz sentido" (entrevista, receita e trabalho).

**Motivo.** O Lucas marcou Catastrofização no exemplo da entrevista e a explicação não respondia.
Com mais exemplos, a repetição entre visitas diminui. Conteúdo aprovado por ele.

**Limite conhecido.** A definição do padrão marcado a mais é a geral, não uma explicação própria do
exemplo.

## DEC-190 — Perguntar antes de sair de um registro não salvo (#341) (25/12/2026)

**Decisão.** Sair de um formulário com algo preenchido e não salvo abre "Sair sem salvar?".
- **Compara com o estado em que abriu:** vazio, sem mudança ou escrito e apagado sai direto. Salvar
  nunca pergunta, nem a ida para a tela de entrar quando a sessão termina.
- **Vale para todas as saídas:** Cancelar, "‹ Voltar", menu, Voltar do navegador e "Sair" da conta. Ao
  fechar ou recarregar a aba, o aviso é o do navegador.
- **O destaque e o foco ficam em "Continuar preenchendo"**, e o Esc faz o mesmo. Com Linguagem direta,
  os textos são literais.
- **Em dois PRs:** primeiro as páginas (Ação, Pensamentos, explicação alternativa, Tensão, plano e
  registro de plano); depois as janelas de registro, o Consultório e os avisos e tarefas da
  profissional.
- **Técnico:** um guardião só, na moldura do app (`UnsavedChangesProvider`), porque o React Router
  aceita um bloqueio por vez. Os formulários usam `useUnsavedChanges`, e quem navega depois de salvar
  usa `useNavigateWithoutAsking`.

**Motivo.** O Lucas preencheu uma Ação inteira, tocou em Cancelar sem querer e perdeu tudo.

**Descartado.** Rascunho automático no aparelho: guardaria texto de saúde no armazenamento do navegador.

**Limite conhecido.** O navegador do celular pode não mostrar o aviso ao fechar a aba. Se a sessão
terminar no meio do preenchimento, o texto se perde. Durante o "Salvando…", sair ainda pergunta, porque
o envio pode falhar; se der certo, a pergunta some e o aviso de sucesso aparece.

## DEC-191 — Janelas, Consultório e mural também perguntam antes de fechar (#341) (25/12/2026)

**Decisão.** A pergunta da DEC-190 passa a valer nas janelas com formulário e nos outros lugares onde
se perde texto.
- **Paciente:** Atividade e Ação (criar, editar, contar como foi, "não aconteceu"), Sono e humor,
  Remédios e o que sinto, Tarefas (criar, editar e responder) e Consultas.
- **Profissional:** ficha, consulta e cobrança do Consultório, mural de avisos (novo e edição) e o
  plano criado para o paciente.
- **Cancelar e Esc perguntam.** Cada janela olha só o próprio formulário: um texto na página de trás
  não faz perguntar ao fechar uma janela sem mudança.
- **Trocar só o dia em "Como está agora?" não conta**, porque carrega a nota daquele dia.
- **Confirmações de apagar e arquivar** fecham direto. As abertas por dentro de um formulário já
  alterado (ex.: "Apagar este remédio?") ainda perguntam, porque fechar perderia as mudanças.
- **Técnico:** `useUnsavedDialog` devolve o que o `Dialog` precisa (`unsaved` e `onClose`).

**Motivo.** Quase todo registro curto é feito numa janela, e um toque em Cancelar perdia tudo.

**Limite conhecido.** Sobre mim, lembretes, Mensagens, Comunidade, mural da equipe e conversa com a
equipe continuam sem a pergunta. Numa conversa, ela poderia incomodar. No Android, o Voltar com a janela preenchida pergunta;
escolher "Sair sem salvar" ali volta à página anterior, em vez de só fechar a janela.

## DEC-192 — Imagens e GIFs em Pensamentos e Tensão (#513) (25/12/2026)

**Decisão.** Um anexo independente por registro (JPEG, PNG, WebP ou GIF, 20 MB, GIF de até 60
segundos), com legenda opcional de até 120 caracteres. A inclusão e a remoção seguem o dia da
criação do registro, salvo o descarte de reserva que falhou e nunca foi publicada. O envio é posterior ao salvamento, de modo que uma falha do arquivo conserva
o texto. Imagem e primeira imagem do GIF ficam em WebP sem metadados no banco; o GIF usa a fila de
vídeos privada, sem áudio, e é limpo junto com os demais objetos. O arquivo só abre sob demanda.
Redução de movimento mantém a imagem estática.

**Motivo.** O paciente pode contextualizar o que viveu por meio de uma imagem que complementa seu
relato, com controle sobre o que sua profissional lê.

**Limite conhecido.** O processamento do GIF é assíncrono. O teto de 300 fotos e anexos conserva o
limite da conta. A profissional precisa tanto da caixa do registro quanto da específica de anexos
(ambas as contas precisam do aceite). Não há indicação em registros, marcas de leitura, exportação
de texto ou IA de que existe anexo sem a permissão específica. A versão do aviso depende das outras
áreas habilitadas (2026-12.13 a 2026-12.20), preservando os aceites anteriores.

## DEC-193 — Registros de sessão no Consultório, cifrados e com histórico (#435) (25/12/2026)

**Decisão.** A psicóloga passa a escrever registros de sessão nas fichas do Consultório. Esta etapa
entrega a API e a tabela, com a área **fechada**. As telas e o PDF vêm em PRs separados (DEC-056).
- **Quem usa:** só psicólogas já convidadas ao Consultório (DEC-170) e com o e-mail também em
  `PRACTICE_NOTES_EMAILS`. A lista vazia fecha a área para todo mundo. Uma lista, em vez de uma
  variável de liga e desliga, permite abrir primeiro só para a conta de teste. Psiquiatras ficam para
  depois: sem assinatura digital com certificado ICP-Brasil, o registro no app não substitui o papel
  ([CFM 1.821/2007](https://sistemas.cfm.org.br/normas/arquivos/resolucoes/BR/2007/1821_2007.pdf)), e a tela vai precisar pedir para imprimir e assinar.
- **Tipos:** demanda e objetivos, evolução, encerramento e **reservado**. O reservado é o registro
  documental da psicóloga, de acesso restrito ([CFP 1/2009](https://www.legisweb.com.br/legislacao/?id=112145)),
  e fica fora da cópia para o paciente.
- **Dia do registro:** o da consulta ligada, que precisa ser da mesma ficha, já ter começado e não
  estar desmarcada. Sem consulta, a psicóloga informa uma data até hoje.
- **Do rascunho ao histórico:** todo registro nasce rascunho, que dá para editar e apagar. Depois de
  **finalizado**, editar ou apagar retorna 409 (regra 2). A **correção** grava uma versão nova, já
  finalizada, e mantém a anterior, até 50 versões. **Anular** serve para o registro escrito na ficha
  errada: ele continua no histórico e fica fora da cópia para o paciente.
- **Cifra:** a API cifra o texto com AES-256-GCM antes de gravar, com uma chave só para isso
  (`PRACTICE_NOTES_KEYS`), e o banco recusa o que não tiver o formato cifrado. Cada texto guarda o id da
  chave usada, o que permite trocar de chave sem perder o que já foi escrito. Ele também fica preso à
  profissional, à ficha, ao registro, à versão, ao tipo e a ser rascunho ou finalizado: copiado no banco
  para outro lugar, não abre.
- **Quando algo falha:** sem a chave, ou se já há registros e nenhum deles usa uma chave da lista, a área
  responde 503 e nada é gravado. Um texto que não abre volta como `null` e não esconde os outros. Se for
  um rascunho, não dá para editar nem apagar, porque ele ainda pode ter volta. Na subida, a API acusa no
  log a falta da chave de qualquer texto já gravado.
- **Guarda:** o Faísca não apaga registros por conta própria, e a ficha arquivada continua com eles.
- **Privacidade:** nenhuma IA lê os registros, eles não aparecem para o paciente e nada do texto vai
  para o log (regra 7). O aviso do Consultório ganha a versão `2026-12.21`, só para quem tem a área
  aberta. As outras contas continuam na `2026-12.12`, sem novo aceite. Os convites de consulta já
  enviados continuam disponíveis para os pacientes enquanto a psicóloga não aceita a versão nova.
- **Ferramenta:** `npm run notes:keys` cria a chave, confere se todos os textos abrem (também com a
  chave digitada, para testar a cópia guardada) e passa os textos para uma chave nova. O roteiro está
  no DEPLOY. Ele confere o id da chave antes de cada Deploy, porque a API não tem como saber se uma chave
  que nunca gravou nada é a que foi guardada.

**Motivo.** O registro do atendimento é obrigação da psicóloga (CFP 1/2009), e fazê-lo junto da ficha e
da agenda evita um segundo sistema. É também o texto mais sensível do Faísca: uma cópia do banco,
sozinha, não pode revelar o que foi dito numa sessão. O histórico dá ao registro valor de documento,
porque uma correção aparece como correção.

**Limite conhecido.**
- Não é criptografia de ponta a ponta. O Faísca mantém a chave para mostrar o texto, então quem opera
  o serviço tem acesso técnico. O aviso diz isso.
- A chave fica numa variável do Railway, o mesmo provedor do banco. Um incidente lá, como o da DEC-062,
  pode expor os dois, e a saída é trocar a chave. O ganho maior é contra uma cópia do banco que vaze
  sozinha.
- Só o texto é cifrado. O banco mostra que o registro existe, com tipo, data, ficha, consulta, versões e
  o tamanho exato do texto.
- A cifra protege contra quem lê o banco, e não contra quem escreve nele. Ela acusa um texto que mudou de
  lugar, de tipo ou de rascunho para finalizado. Não acusa uma data ou consulta mudada, uma anulação
  desfeita nem uma versão apagada. E quem consegue escrever no banco também consegue assumir a conta da
  psicóloga e ler pelo app.
- Perder a chave é perder os textos, e as cópias de segurança não ajudam. Ela fica no cofre de senhas
  e em papel.
- O Faísca não controla o prazo de guarda, que é da profissional: no mínimo 5 anos pelo CFP, e 20
  quando o registro é prontuário de saúde ([manual do CFP](https://site.cfp.org.br/wp-content/uploads/2025/11/Manual_Orientativo.pdf),
  [Lei 13.787/2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13787.htm)).
- **Antes de abrir para pacientes de verdade:** as telas, o PDF com o aviso na exclusão da conta, um
  ensaio de restauração da cópia com a chave e duas decisões: a revisão jurídica que a DEC-170 pede e se
  o app confirma a identidade de novo antes de mostrar os registros, já que a sessão dura 30 dias.

## DEC-194 — Opus no nível máximo para segurança crítica (ajusta a DEC-144) (25/12/2026)

**Decisão.** Na tabela de recomendação da DEC-144, a linha "Segurança crítica (2FA, criptografia)"
passa a recomendar **Opus no nível máximo**, em vez do Fable. O resto da DEC-144 continua igual.

**Motivo.** O Fable é cobrado à parte no plano usado no projeto. As mudanças de segurança crítica
continuam passando pelo `revisor-regras` e pelo `revisor-seguranca` antes do PR.

**Limite conhecido.** Os dois modelos não foram comparados aqui. Se o plano mudar, a linha pode voltar.

## DEC-196 — Senha de novo para abrir os registros de sessão (#435) (26/12/2026)

**Decisão.** Os registros de sessão do Consultório só abrem depois que a psicóloga digita de novo a senha
da conta, em cada aparelho. É a resposta para a confirmação de identidade que a DEC-193 deixou em aberto.
Esta etapa entrega a API; a tela vem no PR seguinte (DEC-056).
- **Por quanto tempo:** os registros fecham depois de **30 minutos sem uso** ou **12 horas** depois da
  senha, mesmo em uso. Usar é tocar, rolar ou escrever: a tela avisa a API, e só esse aviso conta. As
  buscas não contam, porque o app também busca sozinho, e um computador esquecido aberto nunca trancaria.
- **Trancar** fecha na hora, só naquele aparelho, e funciona até sem a chave ou com a área fechada. Sair da
  conta, trocar a senha e sair de todos os aparelhos também fecham.
- **Quem barra é a API:** sem a senha, toda rota que entrega ou grava um registro responde 403
  (`PRACTICE_NOTES_LOCKED`). A ficha e o lembrete na agenda continuam funcionando, porque não mostram o
  texto dos registros.
- **Um aparelho não abre o outro:** a senha certa rende um cookie com um valor aleatório, que o JavaScript
  da página não lê, e o banco guarda só o hash. A API confere esse cookie junto com a sessão que digitou a
  senha. Copiar só o cookie de login não abre os registros.
- **Erros de senha** contam no mesmo limite das outras rotas que a conferem (DEC-085).
- **Alerta de acessos negados (DEC-141):** o 403 dos registros trancados continua contando, porque é o que
  causaria alguém só com o cookie de login copiado. Para não gerar alarme falso, a tela pergunta em
  `GET /practice/notes-access` se estão abertos antes de pedir registros.
- **Horários:** o banco guarda quando cada aparelho abriu os registros e os usou por último. Depois que eles
  fecham, a limpeza diária apaga esses horários.
- **Aviso:** a versão `2026-12.21` do Consultório ganha a seção "Senha para abrir os registros". O número
  não muda porque a área nunca abriu, e ninguém chegou a ver essa versão.

**Motivo.** A sessão do Faísca dura 30 dias. Sem outra barreira, quem pegasse o celular ou o computador
desbloqueado leria o que foi dito nas sessões. No celular, pedir o código da verificação em duas etapas
ajudaria pouco, porque o aplicativo de códigos e o e-mail costumam estar no mesmo aparelho. No computador, o
código protegeria mais do que uma senha salva no navegador, mas uma regra para cada aparelho seria mais
difícil de entender.

**Limite conhecido.**
- A senha é a mesma do login. Se ela estiver salva no navegador, ele pode preenchê-la para quem estiver com
  o aparelho, e a barreira quase some. A tela vai orientar a tirar a senha salva dos aparelhos que outras
  pessoas usam.
- Com o aparelho desbloqueado e o e-mail da conta aberto nele, dá para criar uma senha nova em "Esqueci
  minha senha". O código do login seguinte costuma chegar no mesmo aparelho.
- O limite de erros de senha é a cada 15 minutos, sem teto por dia nem aviso à dona da conta. Quem fica com
  o aparelho por muito tempo pode acertar uma senha previsível.
- Enquanto os registros estão abertos, quem pega o aparelho lê, escreve e finaliza. O botão Trancar existe
  para isso.
- Quem copiar os dois cookies de um aparelho aberto usa os registros até eles fecharem, no máximo 12 horas
  depois da senha.
- Trancar e sair da conta precisam de internet para valer no servidor. Sem ela, os registros fecham pelo
  tempo.
- A API para de responder, mas não apaga o que já está na tela. Cobrir o texto quando o tempo acabar, e
  tirá-lo da memória do app, é tarefa da tela.

## DEC-198 — Sair só termina quando a sessão acabou mesmo (#554) (26/12/2026)

**Decisão.** Tocar em **Sair** cobre a tela na hora e apaga os registros da memória. A tela de entrar só
aparece quando a API confirma a saída ou responde que não há mais sessão.
- **Sem conseguir** (sem rede, demora de mais de 8 segundos ou erro), a tela "Ainda não deu para sair" diz
  que a conta continua aberta neste aparelho. **Tentar de novo** repete o pedido. **Voltar para a conta**
  desiste da saída.
- **Termina sozinho:** quando o aparelho volta a ter conexão, quando o app volta para a frente e a cada 30
  segundos na tela, porque num Wi-Fi sem internet o aparelho não percebe que ficou sem rede.
- **Marca de saída pendente:** o aparelho guarda (`localStorage`) só que há uma saída por terminar, sem
  nome, conta ou registro. Se o app for fechado, a saída termina na próxima abertura com internet, antes
  de mostrar a conta. A marca some quando a saída termina, quando a pessoa volta para a conta e em todo
  login.
- **Só vale com a sessão encerrada:** depois da confirmação da API, o app ainda confere se a sessão acabou.
  Um pedido que já estava a caminho pode renovar o cookie logo depois de ele ser apagado; nesse caso, o app
  sai de novo.
- **Respostas atrasadas:** um salvamento lento de quem saiu não traz a conta de volta, e todo login limpa de
  novo a memória antes de mostrar a conta.
- **Mais de uma aba:** se a marca sumiu, outra aba já resolveu a saída. Esta só confere a sessão e nunca pede
  para sair, para não derrubar quem acabou de entrar. "Voltar para a conta" também confere quem está nela.
- **Aviso de privacidade:** a marca entrou na lista do que fica no aparelho. A versão não muda, porque não é
  dado de saúde (DEC-055, DEC-061).

**Motivo.** Com a rede falhando, o app mostrava a tela de entrar e a conta voltava sozinha na abertura
seguinte. Em modo avião, o botão só ficava apagado, com os registros à vista. Quem divide o aparelho podia
achar que tinha saído.

**Descartado.** Apagar a sessão só no aparelho: o cookie é `httpOnly`, e o app não consegue apagá-lo sem a
API. Deixar a tela de entrar com um aviso: quem lê rápido entende que saiu.

**Limite conhecido.** Até a saída terminar, quem estiver com o aparelho pode tocar em **Voltar para a conta**
e abri-la de novo com internet. A tela orienta a esperar ou a usar "Sair de todos os aparelhos" em outro
aparelho. Uma segunda aba já aberta continua na conta até a saída terminar. A API não invalida a sessão ao
sair, só apaga o cookie: uma renovação que chegue depois da conferência ainda reabriria a conta, numa janela
muito curta. Se a API confirma a saída e a rede cai antes da conferência, vale a confirmação. Um salvamento de
quem saiu que só responda depois de outra pessoa entrar, em até 15 segundos, ainda pode ficar na memória de
"Sobre mim", do perfil e dos lembretes até a busca seguinte. Quando o app reabre sem internet, a tela
usa os textos padrão mesmo para quem escolheu Linguagem direta, porque essa preferência vem da conta e não
fica no aparelho.

## DEC-199 — PDF dos registros do ciclo da consulta (#223) (26/12/2026)

- **Decisão:** em Meus registros e na visão da psicóloga, o botão **Gerar PDF do ciclo** oferece
  as áreas textuais disponíveis, inicialmente marcadas. O documento A4, com logotipo, Nunito e Inter,
  fundo claro, identificação pelo primeiro nome, período, data da consulta e horário de geração em
  São Paulo, organiza os registros completos por data e tipo, com páginas numeradas. A pessoa pode
  desmarcar áreas, baixar e ler ou imprimir o arquivo. O ciclo usa o mesmo cálculo da agenda
  (DEC-049, DEC-182), inclusive as duas horas da virada, o teto de 42 dias e o ciclo em aberto até
  hoje; sem ciclo ou sem registros nas áreas escolhidas, a tela orienta e não produz arquivo vazio.
- **Autorização:** GET próprio do paciente e GET da psicóloga sob `/therapist/patients/:patientId`,
  sempre com sessão. Na psicóloga, vínculo ativo, agenda compartilhada e as áreas liberadas com os
  aceites de ambas as contas, conforme a busca (DEC-112). A API só consulta os dados escolhidos;
  as duas pontas de cada relação precisam estar no próprio documento. A mudança de ciclo ou
  permissões entre a seleção e a entrega exige nova confirmação, ou recusa o acesso. Nenhuma
  geração altera marcas de leitura, registros, pauta ou dados do Consultório.
- **Privacidade:** PDF em memória, entregue diretamente com `Cache-Control: no-store`, nome neutro
  e sem persistência, logs de conteúdo, e-mail ou push. O aviso na geração e em Quem me acompanha
  explica que a psicóloga pode baixar as áreas compartilhadas no ciclo, que a revogação impede
  downloads futuros e que as cópias já baixadas ou impressas ficam fora do controle do Faísca.
  Os dados e as permissões de leitura são os mesmos já previstos no aviso de privacidade.
- **Motivo:** facilitar a leitura em papel e quando a conexão estiver indisponível, preservando a
  organização da consulta e a identidade visual do Faísca.
- **Limite conhecido:** fotos, vídeos, GIFs e endereços dos links externos não entram no arquivo;
  ficam no aplicativo. Remédios e o que sinto entra pelos acontecimentos com data no ciclo; tarefas
  entram pela criação ou resposta no período; Sobre mim entra quando atualizado no ciclo. O PDF é
  de leitura do ciclo, separado da portabilidade (#88). Consultas em lotes, limite de tamanho,
  páginas e concorrência evitam que uma exportação excessiva prejudique as outras pessoas. Se o
  limite for excedido, a pessoa pode diminuir as áreas, sem cortes silenciosos no documento.
  A fonte local Noto Emoji preserva emojis na impressão monocromática. Caracteres sem glifo nas
  fontes incorporadas são representados pelo código Unicode e acompanhados de aviso no PDF.

## DEC-200 — Telas dos registros de sessão no Consultório (#435) (26/12/2026)

**Decisão.** A ficha ganha a seção **Registros da sessão**, e a Agenda, um lembrete discreto. A área
continua fechada (`PRACTICE_NOTES_EMAILS` vazia) até a entrega do PDF (DEC-193).
- **Abrir:** a tela pergunta se os registros estão abertos antes de pedir qualquer um. Se não estão, mostra
  "Confirme que é você" com o campo da senha (DEC-196).
- **Fechar:** o texto sai da tela e da memória do app quando o tempo acaba, quando ela tranca ou quando a API
  recusa. O tempo é contado no aparelho por dois relógios, então também fecha sem internet, depois de o
  computador dormir ou se alguém acertar a hora. Uma recusa vale até uma resposta nova da API: uma falha de
  rede depois dela não traz o texto de volta.
- **Trancar:** a tela cobre na hora e só diz "Registros trancados." depois que a API confirma. Tocar em Trancar
  não conta como uso, então não renova o tempo antes de fechar. Outras janelas do mesmo navegador fecham assim
  que a API confirma.
- **Trancar sem internet:** a tela avisa que ainda não confirmou e tenta de novo sozinha, em qualquer tela do
  app, até a API responder. Uma recusa da API também vale como fechado, porque o cookie dos registros já saiu do
  aparelho. Até lá, nada abre naquele app sem a senha, nem depois de Sair e voltar para a
  conta, e o navegador pergunta antes de fechar a página.
- **Sair sem internet** com os registros abertos também pede para trancar, caso a conta volte sem a senha
  (DEC-198).
- **Senha:** se não abrir, sai do campo e da memória, para não ficar à vista de quem pegar o aparelho depois.
- **Salvamento em andamento:** se os registros fecharem no meio, a janela volta ainda salvando.
- **O que ainda não foi salvo** continua na memória daquela tela quando os registros fecham, sem aparecer, e
  volta depois da senha. Nada vai para o armazenamento do aparelho. Sair da ficha pergunta antes (DEC-190).
- **Escrever:** uma janela com a consulta, o tipo e o texto. A lista traz as consultas já começadas deste mês e
  do anterior; para uma mais antiga, o caminho é a Agenda. Finalizar pede confirmação. Um registro finalizado
  só oferece corrigir, ver as versões anteriores e anular.
- **Corretor ortográfico:** fica desligado no campo do registro, porque alguns navegadores mandam o texto ao
  fornecedor para corrigir.
- **Texto que não abre:** aparece um aviso, sem nenhuma ação que mexa nele.
- **Agenda:** a consulta que já começou mostra "Sem registro de sessão" ou "Registro em rascunho", e o detalhe
  leva à ficha. Não há contador nem cobrança. Se a ficha está arquivada, o link não aparece.
- **Falha passageira:** o Consultório confere o aviso e a ficha a cada 30 segundos. Uma queda de rede ou um erro
  do servidor nessa conferência não fecha mais a tela aberta, porque ela pode ter texto por salvar. Uma recusa
  da API (403) continua fechando.
- **Página de privacidade:** passa a citar o segundo cookie, de até 12 horas. A versão do aviso não muda: a área
  está fechada e o cookie não traz uso novo de dado.

**Motivo.** Trancar por falta de uso não pode custar o que a psicóloga estava escrevendo, e guardar o rascunho
no aparelho exporia o texto mais sensível do Faísca. Manter só na memória da tela resolve os dois.

**Limite conhecido.**
- A ficha arquivada continua com os registros, mas nenhuma tela os abre até o próximo PR, o do PDF. A janela de
  arquivar avisa.
- Recarregar ou fechar a página perde o que não foi salvo. O navegador pergunta antes.
- Com os registros fechados, o texto por salvar ainda está na memória do navegador. Quem tem o aparelho
  desbloqueado e usa as ferramentas de desenvolvedor consegue chegar a ele.
- Depois de Trancar sem internet, recarregar a página abre os registros sem a senha se a API ainda não
  confirmou e não passaram 30 minutos sem uso. A tela avisa.
- Só ler, sem tocar, rolar nem digitar, não conta como uso: depois de 30 minutos, o texto fecha.

## DEC-201 — Registros de sessão em PDF, na ficha arquivada e para quem perdeu o convite (#435) (27/12/2026)

**Decisão.** A psicóloga passa a baixar em PDF os registros de uma ficha, a abrir fichas arquivadas e a
continuar lendo o que escreveu se perder o acesso à área. Esta etapa entrega a API. As telas vêm no PR
seguinte (DEC-056), e a área continua fechada até lá.
- **Dois PDFs.** O **arquivo da psicóloga** leva tudo, do mais antigo ao mais novo: os finalizados com as
  versões anteriores, os reservados, os anulados e os rascunhos, cada um marcado. A **cópia para o paciente**
  leva só o texto atual dos finalizados, com a data da correção quando houve. Reservados, rascunhos, anulados
  e versões anteriores nunca entram nela.
- **A cópia diz o que não leva.** A mesma frase, sobre reservados, rascunhos e anulados, sai em toda cópia, tenha a
  ficha algum deles ou não. De um registro corrigido, ela mostra a data da correção.
- **Período:** todos os registros ou um intervalo, pelo dia do atendimento.
- **Senha a cada PDF,** mesmo com os registros já abertos no aparelho (DEC-196). A senha errada conta no mesmo
  limite das outras rotas que a conferem (DEC-085). Um pedido recusado por outro motivo, com a senha certa, não.
- **E-mail a cada PDF** para a dona da conta, com o horário e o aparelho. Não diz o paciente nem qual dos dois
  PDFs, não tem link e não pode ser desligado, porque é ele que denuncia um download feito por outra pessoa.
- **Sem cópia no Faísca:** o PDF é montado na memória e entregue direto. O nome do arquivo leva só o tipo e a
  data. Antes de entregar, a API confere o acesso de novo.
- **Grande demais:** a API recusa e pede um período menor. Nada é cortado em silêncio.
- **Base comum com o PDF do ciclo (DEC-199):** as mesmas fontes, limites e vagas. São dois PDFs por vez na API e um
  por conta, para ninguém ocupar as duas vagas. O do ciclo também melhora: o texto de várias linhas com emoji, que
  saía com linhas fora do lugar, sai em ordem, e "->" fica como foi escrito, em vez de virar uma seta.
- **Texto que não abre:** o arquivo da psicóloga marca o lugar e continua. A cópia para o paciente não é gerada,
  porque sairia incompleta.
- **Ficha arquivada:** volta a abrir, só para leitura e com os dois PDFs. Para escrever, corrigir, anular ou mudar
  os dados, a psicóloga **reativa a ficha**, que volta à lista com tudo como estava. As consultas já marcadas ainda
  podem ser remarcadas ou desmarcadas, e o financeiro continua aceitando lançamento (DEC-177). A remarcação tira o
  horário da agenda do paciente vinculado, como sempre, mas não manda convite novo.
- **Quem perdeu o convite ou a área** continua lendo e baixando só os registros que escreveu, com a sessão, a
  verificação em duas etapas, o aviso dos registros aceito e a senha no aparelho. Qualquer escrita retorna 403.
  Sem o convite, a agenda, o financeiro e os dados das fichas continuam fechados: a lista mostra só o nome das
  fichas com registros, quantos são e, nas arquivadas, desde quando. E só depois da senha.
- **Trancar** passa a pedir só a sessão (na DEC-196, pedia o acesso ao Consultório), para fechar também para quem
  perdeu o convite.
- **Excluir a conta** com registros guardados pede uma confirmação a mais. Sem ela, a API recusa antes de conferir
  a senha, e nada é apagado. Na hora de apagar, ela confere de novo: se o primeiro registro acabou de ser salvo em
  outra aba, também pede a confirmação.
- **Aviso:** a versão `2026-12.21` do Consultório ganha as seções "PDF dos registros" e "Se a área fechar para a
  sua conta". O número não muda, pelo mesmo motivo da DEC-196.

**Motivo.** Guardar os registros por pelo menos 5 anos e dar ao paciente acesso ao prontuário são obrigações da
psicóloga ([CFP 1/2009](https://www.legisweb.com.br/legislacao/?id=112145)). Ela não pode depender de o Faísca
existir, nem de continuar convidada, para cumpri-las. O reservado é o registro documental, de acesso restrito a
ela. A frase é igual em toda cópia para avisar que esse limite existe sem revelar se há algum naquela ficha.

**Limite conhecido.**
- O PDF não tem senha própria: quem tiver o arquivo lê. A tela avisa antes de baixar.
- A senha da conta tem os limites da DEC-196: salva no navegador, ela protege pouco.
- O e-mail sai quando o PDF fica pronto, então chega mesmo que a internet caia no meio do download. Se o envio
  falhar, o PDF sai sem o aviso.
- O PDF vai até 300 páginas. Se um dia só passar disso, nenhum período resolve: os registros continuam no app.
  Perto desse tamanho, ele leva alguns segundos para ficar pronto.
- A confirmação ao excluir a conta pergunta, mas não verifica se ela baixou os PDFs. O Faísca também não sabe o
  prazo de guarda de cada ficha.
- Quem perdeu o acesso não finaliza os rascunhos. Eles vão no arquivo dela marcados como rascunho.
- Baixar no iPhone, com o app instalado, só se confirma num aparelho de verdade.
- **Para a revisão jurídica (DEC-170):** a cópia sem as versões anteriores, a frase sobre o que ela não leva e o
  texto sobre o prazo de guarda na exclusão da conta.

## DEC-202 — Cópia dos dados próprios da conta (#88) (27/12/2026)

- **Ordem de entrega:** API aditiva primeiro, interface e guia público em um PR separado após a
  confirmação da API em produção (DEC-056).
- **Decisão:** criar Conta → Baixar meus dados para paciente e profissional. A cópia de todo o
  período é um ZIP com `meus-dados.json` (estrutura versionada por área), `meus-dados.html` (texto
  escapado, estilo local, índice navegável, sem dependência de internet), `manifesto.json`,
  instruções e arquivos associados disponíveis. O download por partes usa as mesmas verificações.
- **Autorização:** `/account/export/csrf`, `/account/export/authorize` e `/account/export/download`
  usam a própria sessão, sem id fornecido pela pessoa. A confirmação usa senha e 2FA, quando ativa,
  com o serviço e contadores já compartilhados das ações sensíveis. CSRF vinculado à sessão; a
  autorização de cinco minutos, de uso único, tem segredo aleatório, só hash na memória do servidor,
  cookie httpOnly SameSite=Strict e vínculo à conta, sessão e versão. A API verifica novamente a
  sessão e as conversas acessíveis antes de enviar o arquivo. Nenhum registro clínico de outra
  conta é copiado pela profissional. Pressupostos de acesso do Consultório seguem suas próprias
  exportações. O conteúdo compartilhado derivado usa as projeções públicas do próprio paciente;
  segredos, chaves de armazenamento, credenciais e dados já apagados ficam fora da cópia.
- **Motivo:** oferecer uma cópia pessoal de fácil leitura e reaproveitamento sem exigir a consulta
  ativa, complementando o PDF de um ciclo (DEC-199). Dados já disponíveis, sem nova coleta ou envio
  a provedores, e sem pedir um novo aceite do aviso geral.
- **Limite conhecido:** a cópia usa o formato processado realmente guardado pelo Faísca (inclusive
  GIF convertido em MP4). Arquivos ainda indisponíveis têm o estado no manifesto. O texto é lido
  em lotes, com limite de 24 MiB e opção por partes; uma exportação por instância evita sobrecarga.
  Anexos são transmitidos um por vez, com prazo máximo de dez minutos de download; falha ou mudança de acesso interrompe o ZIP, sem índice final
  válido. As cópias baixadas ficam sob controle da pessoa. Eventos, dados técnicos ou registros de
  terceiros que exigem tratamento específico continuam disponíveis por pedido à equipe, conforme
  o aviso de privacidade.

## DEC-203 — Galeria de imagens e GIFs nos registros (#569) (28/12/2026)

- **Decisão:** ampliar o limite de Pensamentos e Tensão (DEC-192) para dez anexos por registro e
  reunir as fotos e GIFs das Atividades (DEC-103 e DEC-143) sob o mesmo limite de dez, com um vídeo
  MP4 ou MOV à parte. O limite compartilhado por conta continua sendo 300, inclusive reservas.
  O arquivo é enviado individualmente. Até dez GIFs de um mesmo registro podem aguardar conversão.
  O aviso sensível (DEC-197) continua desligado por padrão e é específico de cada anexo; nas
  Atividades também há legenda e motivo opcionais. A ampliação e revelação são escolhas locais,
  sem autoplay. Os prazos e permissões por tipo continuam os das respectivas áreas.
  O schema remove a unicidade das relações de Pensamentos/Tensão e permite GIFs associados à
  Atividade. Fotos antigas continuam na tabela de fotos. GIFs legados conservam o ID e o arquivo
  original convertido; ao liberar o espaço para um vídeo novo, o trabalho já terminado recebe
  a associação à galeria dentro da transação. Se houver mais de dez arquivos legados, todos são
  preservados e novas inclusões aguardam a liberação de uma vaga.
  As rotas plurais usam identificadores de anexo; as singulares permanecem para clientes antigos.
  O novo aceite de metadados de Atividade usa as variantes 2026-12.40 a 2026-12.55 e preserva as
  áreas realmente aceitas nas versões anteriores. A cópia de dados (DEC-202) inclui todos os anexos.
  A entrega segue a DEC-056: a API conhece as variantes novas e mantém o aviso vigente anterior
  até a etapa das telas. O aceite novo já é reconhecido durante a troca da interface.
- **Motivo:** permitir que uma situação seja documentada com vários arquivos e que cada pessoa
  escolha quais conteúdos prefere revelar, preservando os dados e as autorizações existentes.
- **Limite conhecido:** GIFs legados podem aparecer sem miniatura; continuam disponíveis no
  reprodutor manual. Os limites de formato, tamanho, duração e armazenamento continuam vigentes.

## DEC-204 — Ajustes no PDF dos registros de sessão (#435) (28/12/2026)

**Decisão.** Três ajustes na DEC-201, antes de a área abrir. O resto dela continua valendo.
- **No máximo 5 e-mails por conta em 24 horas** avisando de um PDF baixado. Do sexto em diante, o PDF sai sem o
  aviso. É o mesmo teto do aviso de login (DEC-091), com um contador próprio: um não gasta o do outro.
- **Frase da cópia para o paciente:** passa a dizer que ela é do período indicado e que os registros corrigidos
  aparecem com o texto atual. Continua igual em toda cópia.
- **Aviso do Consultório:** a seção "Se a área fechar para a sua conta" passa a dizer que, sem o convite, as
  fichas, a agenda e o financeiro também fecham. A seção "PDF dos registros" cita o limite de e-mails. A versão continua `2026-12.21`, pelo mesmo motivo da DEC-196.

**Motivo.** Cada PDF gastava um e-mail da cota de envio, que também atende a confirmação de conta e o "esqueci
minha senha". A frase antiga não dizia que a cópia pode ser só de um período nem que não traz as versões
anteriores. O aviso não dizia o que fecha junto com o convite.

**Limite conhecido.**
- Quem baixa mais de 5 PDFs em 24 horas não é avisada dos seguintes, nem se outra pessoa os baixar. Os 5
  primeiros já avisam.
- O contador fica na memória da API (DEC-025): recomeça quando ela reinicia. Um envio que falha também conta.
- A frase da cópia continua na lista da revisão jurídica (DEC-170).

## DEC-205 — Telas do PDF, da ficha arquivada e de quem perdeu o convite (#435) (30/12/2026)

**Decisão.** As telas da DEC-201, com a área ainda fechada.
- **Dois botões na ficha,** abaixo dos registros, e uma janela para cada PDF, com o nome da ficha no topo. Antes da
  senha, ela conta o que vai e o que fica fora do período escolhido. Se a contagem falhar, ainda dá para baixar: quem
  decide é a API. Sem nenhum registro para aquele PDF, o botão fica desligado.
- **Período:** "Tudo" ou "Escolher datas", com ao menos uma delas. Deixar as duas em branco não vira "Tudo" em
  silêncio, porque a cópia sairia com mais do que ela pensou.
- **Nome completo e CRP:** se faltarem no perfil, a janela diz como o PDF vai sair e leva à Conta, sem impedir.
- **Senha:** fica só no campo, fora da memória compartilhada do app, e sai dele a cada tentativa que não deu certo.
- **Cancelar vale até o fim:** fechar a janela, ou os registros, enquanto o PDF é gerado descarta o arquivo. O e-mail
  de aviso pode sair mesmo assim.
- **Arquivadas:** um filtro em Pacientes, buscado só quando ela pede. A ficha mostra os dados, os registros e os
  pagamentos, que continuam aceitando lançamento (DEC-177). Editar e vincular somem até ela reativar a ficha.
- **Área fechada com o convite valendo:** os registros continuam na ficha, só para ler e baixar, com o aviso.
- **Sem o convite:** a página do Consultório vira a lista das fichas com registros, depois da senha. O nome delas sai
  da memória quando os registros fecham. Se o convite acaba com o app aberto, a tela troca sozinha.
- **Excluir a conta:** a janela diz em quantas fichas há registros e pede para marcar que ela já os guardou.

**Motivo.** O PDF sai do controle do Faísca. Quem baixa precisa saber, antes da senha, o que está levando e para quem
aquele arquivo serve.

**Limite conhecido.**
- A contagem é de quando a janela abriu. Um registro finalizado em outro aparelho nesse meio-tempo entra no PDF.
- Na Agenda, a consulta de uma ficha arquivada continua sem atalho para os registros (DEC-200): o caminho é o filtro.
- Se algo estava sendo escrito quando o convite acabou, o texto que ainda não foi salvo se perde.
- Baixar no iPhone, com o app instalado, só se confirma num aparelho de verdade.

## DEC-207 — A faixa do aviso de privacidade diz o que mudou na versão atual (#351) (01/01/2027)

**Decisão.** Cada versão do aviso que o app pode mostrar tem uma data e um resumo curto do que mudou, ao lado do número
dela (`features/auth/privacy-version.ts`).
- A faixa de quem só precisa aceitar a versão nova, sem área nova (DEC-078), mostra essa data e esse resumo, e lembra
  que pode haver outras mudanças desde o último aceite. O link leva ao aviso completo.
- A página do aviso usa a mesma data. Antes, a data era escrita à parte e continuou em 25/12 quando o texto mudou.
- Versão nova sem data e resumo não passa no typecheck.
- O resumo diz só o que o texto daquela versão diz. A área nova continua citada pelo nome, na outra faixa (DEC-043).

**Motivo.** O texto da faixa era fixo e falava das várias profissionais (DEC-098) a quem ia aceitar outra coisa. Quem
aceita precisa saber o que mudou de fato.

**Limite conhecido.**
- A faixa conta só a mudança mais recente. Quem pulou versões vê as outras lendo o aviso completo, que não tem uma lista
  de mudanças.
- O resumo é o da versão que o app mostra. Se a API já estiver numa versão mais nova, a faixa diz isso depois do aceite.

## DEC-208 — Seletor de registros relacionados mais enxuto: 1 ciclo por vez e 5 itens iniciais (01/01/2027)

**Decisão.** No seletor compartilhado de registros (`RecordLinkPicker`, usado no cartão salvo, nos
formulários e em Mensagens), mantendo intactos os filtros de tipo, busca no texto e "Ir para uma
data" (DEC-126):
- A janela de navegação passa de **4 ciclos/semanas** para **1 ciclo da consulta por vez** (ou **1
  semana** sem agenda), com setas de anterior/seguinte e sem subtítulo duplicado abaixo do rótulo do
  período.
- A lista exibe inicialmente **5 registros** (tanto na navegação por ciclo quanto na busca no texto)
  e mostra um botão **Ver mais** (com a contagem restante quando conhecida) que expande **+10 itens**
  por clique, sem barra de rolagem interna.
- Trocar filtro de tipo, ciclo, data ou termo de busca zera a seleção e volta o limite para 5.

**Motivo.** Quem tem muitos registros via uma lista muito longa (até um mês inteiro aberto de uma
vez), empurrando os botões de confirmação lá para baixo na página. Mostrar 1 período por vez com 5
itens iniciais mantém os registros mais recentes e os filtros sempre acessíveis sem esticar a tela.

**Limite conhecido.**
- Quem quer navegar sem buscar nem informar data precisa clicar mais vezes nas setas para voltar
  vários ciclos antigos; para isso continuam disponíveis "Buscar no texto" e "Ir para uma data".

## DEC-209 — Senha errada muitas vezes com a conta aberta: aviso e bloqueio do aparelho (#555) (01/01/2027)

**Decisão.** Algumas ações pedem a senha de novo com a conta aberta: excluir a conta, sair de todos os
aparelhos, trocar a senha, mexer na verificação em duas etapas, baixar os próprios dados e, no Consultório,
abrir os registros de sessão e baixar o PDF deles. A API passa a somar os erros **seguidos** de cada aparelho
em todas elas.
- **No 10º erro,** aquele aparelho espera 15 minutos, contados desse erro, e a pessoa é avisada. Antes, a espera
  acabava 15 minutos depois do primeiro erro (DEC-085).
- **No 20º,** ele só volta a aceitar a senha depois de sair da conta e entrar de novo (429 `PASSWORD_LOCKED`).
  Até lá, a senha certa também é recusada, e esperar 15 minutos não resolve mais. A pessoa é avisada outra vez.
- **Os avisos** são um e-mail neutro, sem link, com o horário e o aparelho, e uma notificação nos outros
  aparelhos que a ligaram. Não dizem em que ação foi e não dá para desligar. São no máximo 5 desses e-mails por
  conta em 24 horas, com um contador próprio, como na DEC-204. A notificação leva a **Trocar senha**, em Conta:
  os outros aparelhos continuam aceitando a senha.
- **Registros de sessão abertos** naquele aparelho fecham nas duas vezes (DEC-196). Se a senha foi errada na
  janela do PDF, a tela os cobre na hora e diz o motivo no formulário de abrir.
- **A conta continua aberta** naquele aparelho, e os outros continuam como estavam.
- **O que zera a contagem:** a senha certa naquele aparelho ou 30 dias sem erro novo. Sair da conta não zera:
  quem tivesse copiado o cookie antes ganharia tentativas novas. Entrar de novo abre outra sessão, que começa
  do zero.
- **No banco,** a tabela `PasswordFailure` guarda a conta, a sessão, quantos erros seguidos e quando foi o
  último. O que foi digitado não fica em lugar nenhum. A tentativa é contada antes de a senha ser conferida,
  num comando só, para pedidos ao mesmo tempo não passarem do limite.
- **Os tetos da DEC-085** (10 por sessão e 30 por conta em 15 minutos, na memória) continuam valendo. O aparelho
  barrado é recusado antes deles, para não gastar as tentativas dos outros.
- **Aviso de privacidade:** a lista do que o Faísca guarda ganha uma frase sobre isso, sem versão nova: não é
  dado de saúde e só serve para proteger a conta. Baixar meus dados (DEC-202) mostra os números de cada aparelho,
  sem o identificador da sessão.

**Motivo.** Resolve em parte um limite conhecido da DEC-196: com a conta aberta, dava para tentar 10 senhas a cada
15 minutos, sem fim, e a dona da conta não ficava sabendo. O código errado da verificação em duas etapas já
avisava (DEC-092).

Duas diferenças em relação à issue, aprovadas no desenho:
- **Erros seguidos,** e não erros em 15 minutos. Contando por período, bastaria errar devagar para nunca chegar
  ao limite.
- **O e-mail indica só "Esqueci minha senha".** "Trocar senha" e "Sair de todos os aparelhos" pedem a senha, e o
  aparelho barrado não a aceita. Criar uma senha nova funciona em qualquer caso e já tira todos os aparelhos da
  conta.

**Limite conhecido.**
- A tela de entrar confere a mesma senha, não soma nesta contagem e não avisa sobre erros. Ela tem só os próprios
  limites, a cada 15 minutos (DEC-025, DEC-038).
- A senha certa zera a contagem sem dizer nada: até 9 erros entre um uso e outro da dona da conta não geram aviso.
- Sem a senha certa no meio, são cerca de 20 tentativas por mês em cada sessão, porque 30 dias sem erro também zeram.
- Sair da conta ainda não encerra a sessão no servidor (#558). Um cookie copiado antes continua valendo, com a
  contagem que já tinha.
- Um cookie copiado conta como o aparelho de onde saiu. A notificação não vai para esse aparelho, e os registros
  abertos nele fecham: ali, só o e-mail avisa.
- Uma notificação ligada antes da DEC-089, ou numa sessão anterior que venceu sem a pessoa sair, pode chegar ao
  próprio aparelho barrado.
- O teto de e-mails fica na memória da API e recomeça quando ela reinicia. Um envio que falha também conta e não
  é repetido.
- Outra janela do mesmo aparelho que já mostrava os registros só os cobre quando volta para a frente ou no próximo
  pedido. A API já não os entrega.
- No 20º erro, a psicóloga perde o que estava escrevendo num registro e ainda não salvou: para abrir os registros
  de novo, precisa sair da conta. O aviso na tela diz isso, e o app pergunta antes de sair.
- Continuam os limites da DEC-196 sobre a senha salva no navegador e o e-mail da conta aberto no mesmo aparelho.

## DEC-210 — Leitura completa de um registro dentro do seletor de ligações (01/01/2027)

**Decisão.** Cada cartão do seletor compartilhado de registros (`RecordLinkPicker`) ganha um botão
**Ler completo** / **Ocultar detalhes**, separado do rádio de seleção, que expande os campos
preenchidos daquele registro no próprio cartão (no mesmo formato da busca em `/buscar`), sem sair
da tela nem abrir modal sobre modal.
- **Na busca por texto:** usa imediatamente o `content` já retornado por `POST /records/search`.
- **Na navegação por ciclo/semana:** consulta sob demanda a nova rota `GET /record-links/preview`
  (`recordType` + `recordId`), exclusiva do paciente (`requireAuth`, `requirePatient`), conferindo
  dono da conta (`userId`), conteúdo da caixa (`hasBoxContent` para Sono e humor / Remédio do dia)
  e aceite de privacidade da área (regra 1). Registros de outra conta retornam 404; profissional ou
  falta de aceite retornam 403.

**Motivo.** O resumo de duas linhas nem sempre basta para saber do que um registro se trata antes
de fazer a ligação, e sair da tela para ler o original fazia perder a busca ou o formulário aberto.

**Limite conhecido.**
- A prévia mostra os campos textuais e numéricos do registro; anexos de imagem/GIF continuam
  apenas na tela original do registro.

## Adiado
- **Exportação geral CSV/PDF:** os dados são consultados direto no app (exceções: a planilha do financeiro
  do Consultório, DEC-177, o PDF do ciclo da consulta, DEC-199, o dos registros de sessão, DEC-201,
  e a cópia dos próprios dados em ZIP, DEC-202).
- **Modo demo:** quando existir, terá deploy e banco próprios, só com dados fictícios.
- **Síntese com IA para a psiquiatra:** etapa posterior da #108, depois da DEC-152 e da DEC-169.

## Em aberto
- **CSP (Content-Security-Policy) no front:** adiada na DEC-037.

## DEC-176 — Vídeos externos sob demanda em Pensamentos e Episódios de tensão (#333) (14/12/2026)

- **Contexto:** vídeos curtos (como Instagram Reels e TikTok) frequentemente funcionam como gatilho para pensamentos automáticos, emoções ou episódios de tensão. A pessoa precisa guardar essa referência no registro sem precisar baixar o vídeo, sem reexpor-se ao conteúdo de surpresa ao reler o histórico e sem enviar dados a plataformas terceiras antes da sua escolha.
- **Decisão:**
  - Adicionar a coluna opcional `externalVideoUrl` (`TEXT`, até 500 caracteres, `https://%`, validada por Zod e `CHECK` no PostgreSQL) em `ThoughtRecord` e `TensionEpisode`, incluída em `SENSITIVE_KEYS` do logger (regra 7).
  - Aceitar apenas links válidos de **Instagram (Reels/publicações)**, **TikTok** (completo e links curtos), **YouTube** (`watch`, `shorts`, `youtu.be`) e **Vimeo**. O backend normaliza a URL removendo parâmetros de rastreio (`utm_*`, `igsh`, `si`, `_t`, etc.) e **nunca** faz requisição HTTP para as plataformas externas (sem SSRF e sem proxy).
  - No cartão de Pensamentos e de Episódios de tensão (visão do paciente e da profissional), exibir o bloco de vídeo externo logo abaixo de **Situação**, com **zero requisições externas** ao abrir a tela. O player oficial (em `<iframe>` com `sandbox`, `referrerPolicy="no-referrer"`, sem autoplay e com `youtube-nocookie.com` / `dnt=1`) só carrega após o toque em **Carregar vídeo externo**, mantendo **Abrir na plataforma** sempre disponível (especialmente para links curtos do TikTok e Reels que exigem login ou bloqueiam incorporação).
  - Adicionar `share_target` no manifesto PWA (`/compartilhar`) para que o Faísca apareça no menu Compartilhar do celular e pré-preencha o link em um novo registro de Pensamento ou Episódio de tensão.
  - Manter integralmente a regra 1 (profissional só lê em `GET` com vínculo ativo, área liberada e aceites válidos) e a regra 2 (`409` ao tentar alterar o link depois do dia do registro).
- **Alternativas descartadas:** baixar/rehospedar o vídeo no servidor (violaria direitos autorais, custo de armazenamento e privacidade), resolver links curtos no backend via HTTP (risco de SSRF e tráfego do servidor para terceiros) ou carregar players automaticamente na listagem (risco de reexposição a gatilhos e rastreamento involuntário).

## DEC-177 — Financeiro simples do Consultório (#436) (15/12/2026)

- **Decisão:** o Consultório ganha um financeiro só da profissional. A ficha tem um valor padrão da
  sessão opcional. Toda consulta da agenda (DEC-175) que já começou e não foi desmarcada entra como
  **a receber**, sem lançamento manual; a linha no banco (`PracticeCharge`) só nasce quando a
  profissional grava algo nela. Cada consulta pode ficar **a receber** (valor da ficha ou próprio),
  **paga** (valor, data e forma: Pix, dinheiro, cartão ou transferência) ou **sem cobrança** (falta
  ou cortesia, ideia aceita pelo usuário além da issue). O valor pago fica guardado e não muda se a
  ficha mudar. O resumo do mês conta pela data da consulta; o saldo em aberto soma todos os meses e
  avisa, só dentro do Consultório, quantas estão a receber há mais de 30 dias. A ficha arquivada
  continua no financeiro e aceita lançamento, porque o pagamento pode chegar depois do fim do
  atendimento.
- **Autorização:** as rotas ficam atrás da mesma guarda do Consultório (sessão, perfil, convite,
  2FA e aceite da versão atual), e a dona vem sempre da sessão. Consulta ou ficha de outra
  profissional retorna 403. O paciente não vê nada do financeiro, e nenhuma notificação sai dele.
- **Planilha:** exceção ao item "Exportação CSV/PDF" do Adiado, só para o financeiro do Consultório:
  a profissional baixa o mês em CSV, montado no navegador, sem rota nova nem cópia no servidor. As
  células que começam com `=`, `+`, `-` ou `@` são neutralizadas para a planilha não executar
  fórmulas. Os registros do paciente continuam sem exportação.
- O aviso próprio do Consultório passa para `2026-12.12`, com a seção "Valores e pagamentos", e pede
  novo aceite (DEC-042). Os valores entram na lista de campos que nunca vão para o log (regra 7).
- **Motivo:** saber quem pagou e quem está devendo é parte do dia a dia da profissional, e dá para
  começar sem entrar na parte fiscal.
- **Limite conhecido:** fora desta etapa ficam Receita Saúde, nota fiscal, carnê-leão, convênios,
  cobrança automática e lembretes de pagamento ao paciente (que, se vierem, serão neutros). Valores
  acima de R$ 10.000,00 por sessão não são aceitos. O saldo em aberto é somado na API a cada
  leitura; se o volume crescer, a soma passa para o banco. O limite de escrita do Consultório (30
  por minuto) vale também para o financeiro, sem marcação em lote. O piloto continua sob as
  condições da DEC-170.
- **Entrega:** API e migration antes das telas (DEC-056).

## DEC-178 — Resumo do ano no Financeiro do Consultório, pela data do pagamento (#496) (16/12/2026)

- **Decisão:** o Financeiro do Consultório (DEC-177) ganha a visão **Ano**, com a rota
  `GET /practice/finance/year?year=AAAA`. Ela soma só os lançamentos **pagos**, pela **data do
  pagamento**, de todas as fichas da dona da sessão (inclusive arquivadas) e sem consultas
  desmarcadas, e devolve o total do ano, os 12 meses (total e quantidade) e a lista de pagamentos
  para a planilha do ano. A lista não traz nome de paciente, como a planilha do mês. A visão Mês
  continua contando pela data da consulta.
- **Autorização:** a mesma guarda do Consultório (sessão, perfil, convite, 2FA e aceite), com a dona
  vinda da sessão; outra profissional só vê os próprios pagamentos. Ano fora de 2020 até o atual é
  400. O total, os meses e a lista entram nos campos que nunca vão para o log (regra 7).
- **Motivo:** o usuário escolheu a data do pagamento porque é ela que a profissional usa para
  conferir o que entrou em cada mês do ano (no carnê-leão, por exemplo, vale o mês em que o dinheiro
  entrou).
- **Limite conhecido:** só soma o que a profissional registrou. Não calcula imposto, não emite recibo
  nem nota e não preenche o carnê-leão; a parte fiscal segue fora, como na DEC-177. A soma é feita
  na API a cada leitura. A soma dos meses na visão Mês pode ser diferente do total do ano, e a tela
  diz isso.
- **Entrega:** API antes das telas (DEC-056).

## DEC-179 — Planilha do ano com o nome do paciente, como a do mês (#496) (16/12/2026)

- **Decisão:** a lista de pagamentos de `GET /practice/finance/year` (DEC-178) passa a trazer o nome
  da ficha, e a planilha do ano ganha a coluna **Paciente**, como a planilha do mês (DEC-177). Corrige
  a DEC-178, que tirou o nome por engano: a SPEC dizia que a planilha do mês sai "sem nome de
  paciente" sobre o **nome do arquivo**, e não sobre o conteúdo. O nome do arquivo continua sem nome
  de paciente (`faisca-financeiro-AAAA.csv`).
- **Autorização:** nada muda. A dona vem da sessão e a lista só traz fichas dela; o nome já aparece
  para ela no Financeiro do mês. `payments` e `name` continuam fora do log (regra 7).
- **Motivo:** o desenho aprovado pelo usuário tinha a coluna Paciente, e conferir quem pagou é o uso
  principal da planilha. As duas planilhas ficam iguais.
- **Limite conhecido:** o mesmo da DEC-177: a planilha com nomes fica no aparelho de quem baixa, que
  responde por guardá-la.

## DEC-180 — Link de qualquer site no registro, com o tipo do link (#512) (17/12/2026)

- **Decisão:** o link de Pensamentos e de Episódios de tensão (DEC-176) passa a aceitar **qualquer
  site `https`**, não só vídeo de Instagram, TikTok, YouTube ou Vimeo. Vídeo dessas plataformas
  continua no formato e no carregamento sob demanda da DEC-176; qualquer outro link é guardado
  normalizado e aparece como cartão com o domínio e "Abrir em <domínio>", com confirmação antes de
  sair do Faísca, também na visão da profissional.
- **Normalização, sem requisição:** o servidor só lê o texto do link, nunca o busca (sem SSRF). Força
  `https`, tira usuário, senha, porta, fragmento e parâmetros de rastreio (`utm_*`, `fbclid`, `gclid`,
  `si` e outros); o resto da busca fica como veio. Recusa IP, `localhost`, nomes sem ponto, rede
  local (`.local`, `.internal`…) e domínios reservados (`.test`, `.example`, `.invalid`). Domínio com
  acento é guardado em punycode, que mostra o endereço de verdade. Limite de 500 caracteres, como antes.
- **Tipo do link:** coluna nova e opcional `externalLinkKind` (Vídeo, Notícia, Post, Música, Podcast
  ou Outro), escolhida pela pessoa. Só existe com link (Zod, service e `CHECK`); apagar o link apaga o
  tipo. Entra em `SENSITIVE_KEYS` (regra 7), porque junto do registro diz algo sobre o gatilho.
- **Contrato e banco:** a coluna e o campo da API continuam `externalVideoUrl`, para não renomear em
  duas etapas; a migration só acrescenta o enum, a coluna do tipo e o `CHECK`. O front que está no
  ar continua funcionando e só passa a mostrar links comuns no PR das telas (DEC-056).
- **Autorização:** nada muda. Regra 1 (a profissional só lê, com vínculo ativo, área liberada e
  aceites) e regra 2 (link e tipo travados depois do dia do registro, **409**).
- **Motivo:** na TCC, o gatilho nem sempre é um vídeo: pode ser uma notícia, um post, uma música ou
  um podcast. Imagem e GIF por link não são carregados dentro do Faísca (rastreio, troca do conteúdo e
  reexposição ao gatilho); imagem dentro do registro é a #513, por anexo.
- **Redirecionadores:** endereços conhecidos que mostram um domínio confiável e levam a outro site
  (`youtube.com/redirect`, `l.instagram.com`, `l.facebook.com`, `facebook.com/l.php`, `google.*/url` e
  semelhantes) são recusados. Encurtadores em geral passam, com o domínio do encurtador à mostra.
- **Edição ao mesmo tempo:** quando o tipo novo depende do link já guardado, a gravação confere que
  ele continua lá; se outra edição o apagou, a resposta é **400**, e não um erro do `CHECK`.
- **Limite conhecido:** o Faísca não sabe o que há no site; o domínio visível e a confirmação antes
  de abrir são a proteção. O aviso de privacidade não muda: o texto não fala só em vídeo, e o dado
  guardado (um endereço) é o mesmo da DEC-176. O filtro de rede local é só pelo nome (um nome
  público pode apontar para IP interno): se um dia o servidor buscar o link (prévia com título ou
  imagem), será preciso conferir o IP de destino, e não só o nome, para não abrir um SSRF.

## DEC-181 — Aviso de conteúdo sensível no link do registro (#514) (17/12/2026)

- **Decisão:** no link de Pensamentos e de Episódios de tensão (DEC-176, DEC-180), a pessoa pode
  ligar um **aviso de conteúdo sensível**, com um **motivo opcional** escrito por ela (até 100
  caracteres; sugestões tocáveis como "Violência", "Morte ou luto", "Autolesão", "Comida e corpo").
  Com o aviso, o cartão mostra o motivo e o tipo do link no lugar do conteúdo; o domínio fica
  escondido até a pessoa tocar em **Ver mesmo assim**. A revelação vale só para aquela visita, não é
  gravada e ninguém é avisado; ao voltar à tela, o link aparece escondido de novo. Vale também na
  visão da profissional, que vê o motivo primeiro.
- **Quem decide:** sempre a pessoa. Desligado por padrão, sem detecção automática nem IA.
- **Banco e API:** colunas novas `externalLinkSensitive` (booleano, padrão `false`) e
  `externalLinkSensitiveReason` (texto opcional) nas duas tabelas. O aviso só existe com link; o
  motivo, só com o aviso e com 1 a 100 caracteres (Zod, service e `CHECK`). Motivo em branco vira
  `null`; caracteres invisíveis e de direção do texto saem, e quebras de linha viram um espaço, porque
  o motivo aparece no cartão da profissional. Apagar o link apaga o tipo, o aviso e o motivo; desligar
  o aviso apaga o motivo; trocar o link mantém os dois (a tela envia tudo junto). Esses nulos são
  gravados sempre, sem confiar no que foi lido antes; quando a mudança depende do que já está guardado
  (o link ou o aviso), a gravação confere isso no próprio `UPDATE`. Assim, duas edições ao mesmo
  tempo dão **200** ou **400**, nunca um erro do `CHECK`. O mesmo vale agora para o tipo (DEC-180).
- **Dado de saúde:** o motivo e o aviso entram em `SENSITIVE_KEYS` (regra 7) e nunca vai para notificação
  (regra 3). Mesmas permissões da área (regra 1) e travado depois do dia do registro (regra 2, **409**).
- **Aviso de privacidade sem versão nova:** o motivo é um texto curto escrito pela própria pessoa,
  dentro de áreas que ela já aceitou (Pensamentos e Tensão), com as mesmas permissões dos outros
  campos, como o tipo do link na DEC-180.
- **Motivo:** o link pode ser difícil de rever. O aviso protege a pessoa ao reler o histórico, sem
  topar com o gatilho de surpresa, e prepara a profissional antes de abrir.
- **Limite conhecido:** o aviso vale só para o link; imagem anexada (#513) reaproveita o mesmo
  desenho, e o registro inteiro com aviso fica para depois, se fizer falta. O texto do registro
  (situação, pensamento) continua visível como hoje.

## DEC-182 — Virada do ciclo 2 horas depois do horário da consulta (19/12/2026)

- **Decisão:** revê o momento da virada do ciclo definido na DEC-109:
  - no dia da consulta com horário, o ciclo atual continua sendo o que **termina na sessão de hoje**
    durante toda a consulta e só vira **2 horas (120 minutos) depois do horário marcado**, no relógio
    de São Paulo (`CYCLE_TURN_DELAY_MINUTES = 120` em `sessions.ts`);
  - se a soma das 2 horas chegar ou passar da meia-noite (ex.: sessão às 22:00 ou 23:00), a virada
    fica na meia-noite do dia seguinte, como na sessão sem horário;
  - `nextChangeAt` e a pauta **"Quero conversar na próxima sessão"** (`priority-cycles.ts`, DEC-153)
    usam a mesma função `sessionCycleBoundaryAt`, mantendo a pauta no topo durante a consulta e
    agendando o refetch automático para o fim da folga;
  - após a virada no mesmo dia (`completedSessionToday`), o cabeçalho do período (`PeriodNav`) mostra
    o botão **Ver ciclo dessa consulta** ao lado de "A/Sua consulta foi hoje, às HH:MM.", levando em
    um clique ao ciclo encerrado (`?ciclo=<hoje>`);
  - `hasStarted` (lista de Próximas/Anteriores, bloqueio de edição de sessão já iniciada e prazo da
    explicação alternativa do RPD) continua usando o horário real de início da sessão.
- **Motivo:** virar o ciclo no minuto exato do início da sessão fazia paciente e psicóloga caírem num
  ciclo novo e vazio logo ao abrir o app durante a consulta, quando o foco da conversa é justamente a
  semana que acabou de passar. A folga de 2 horas cobre a sessão e eventuais atrasos mantendo as duas
  telas alinhadas; o botão no cabeçalho facilita rever o ciclo encerrado mais tarde no mesmo dia.
- **Limite conhecido:** a folga é fixa em 2 horas, independente da duração combinada de cada sessão;
  quem registrar algo logo depois da sessão (ainda dentro das 2 horas) continua vendo o registro no
  ciclo seguinte porque o dia da consulta é compartilhado pelos dois ciclos (DEC-109).

## DEC-184 — Contagem do período selecionado nas abas da profissional (19/12/2026)

- **Decisão:** na página do paciente (`/pacientes/:id`), os números discretos exibidos nas abas de
  tipo de registro passam a mostrar o **total de registros feitos no período selecionado** (ciclo,
  semana ou meses), e não mais o total histórico de registros "para ler" (que ficava na DEC-058):
  - **Atividades:** todas as atividades do período (feitas, não realizadas e planejadas/pendentes);
  - **Pensamentos:** total de registros de pensamento do período;
  - **Tensão:** total de episódios de tensão do período;
  - **Ação:** total de ações do período (avaliadas, não realizadas e planejadas);
  - **Meus Planos:** total de registros (`PlanEntry`) feitos nos planos dentro do período;
  - **Tarefas:** total de tarefas criadas ou respondidas dentro do período (sem duplicar), calculado
    na API em `/period-summary` e `/therapist/patients/:patientId/period-summary` quando a área
    `TASKS` está liberada e coberta pelo aceite de privacidade;
  - **Sono e humor:** dias com registro de sono/humor/remédio no período (ou mudanças/sintomas novos
    quando só `MEDICATIONS` está liberada).
  - Quando o total no período é zero (ou a área não tem aceite / ainda carrega), o número não
    aparece. O texto para leitor de tela passa a ser `", N registro(s) no período"`.
  - O cartão **Para ler** acima do resumo e a visão **Para ler** (`?aba=para-ler`) continuam
    mostrando todos os registros pendentes de leitura, de qualquer data.
- **Autorização:** `tasks` no resumo do período segue a regra 1 (na profissional: vínculo ativo,
  área `TASKS` em `sharedAreas` e aceite da profissional cobrindo `tasks`; no paciente: aceite
  próprio). Só devolve números, sem título ou texto da tarefa (regra 7).
- **Motivo:** exibir o acumulado histórico de "para ler" nas abas logo acima do seletor de ciclo
  contradizia o resumo do período (por exemplo, "Pensamentos 15" com "0 pensamentos registrados" no
  ciclo aberto) e levava a cliques em falso em abas vazias. Como o cartão **Para ler** já cobre o
  histórico pendente, as abas ficam coerentes com o período escolhido.
- **Limite conhecido:** na aba **Tarefas**, a lista interna ainda exibe todas as tarefas do paciente
  (sem filtro por ciclo), embora o badge da aba indique quantas tiveram criação ou resposta no
  período selecionado.

## DEC-185 — Até 3 links por registro em Pensamentos e Tensão (#523) (19/12/2026)

- **Decisão:** cada registro de Pensamentos e de Episódios de tensão pode guardar **até 3 links**,
  na ordem escolhida pela pessoa, cada um com o próprio tipo (DEC-180) e o próprio aviso de conteúdo
  sensível com motivo (DEC-181). O formulário ganha **+ Adicionar outro link** e **Remover este
  link**. O cartão mostra um bloco por link, e cada aviso esconde só o seu link. Link repetido no
  mesmo registro, comparado depois da normalização, é **400** "Esse link já está no registro."
- **Banco:** tabela nova `RecordExternalLink`, apagada junto com o registro. Cada linha tem um dono
  (um registro de Pensamentos **ou** um episódio de tensão), `position` de 0 a 2, `url`, `kind`,
  `sensitive` e `sensitiveReason`. Os `CHECK`s repetem as regras do Zod: um dono só, posição de 0 a
  2, link `https://` de 1 a 500 caracteres e motivo só com o aviso, de 1 a 100. Índices únicos
  impedem posição ou link repetidos no mesmo registro. A migration copia os links que já existem
  para a posição 0.
- **Colunas antigas como espelho do primeiro link:** até a limpeza, toda gravação repete o primeiro
  link nas colunas antigas. Assim, a API antiga continua vendo o primeiro link, durante o deploy ou
  numa volta de versão. Se as colunas não batem com o primeiro link da tabela, quem gravou foi a
  API antiga, e a mudança vale para o primeiro link, como no formato de um link só. Por exemplo,
  ligar o aviso pela API antiga esconde o primeiro link também para a profissional, e apagar o
  link apaga o primeiro.
- **Em três PRs** (expandir e depois contrair, skill `nova-migration`):
  1. **API:** aceita e devolve `externalLinks`, a lista inteira. Na edição, a lista substitui a
     guardada, e `[]` apaga todos. A API continua aceitando os campos de um link só
     (`externalVideoUrl`, `externalLinkKind`, `externalLinkSensitive` e
     `externalLinkSensitiveReason`), usados pelo app ainda no ar:
     - na criação, esses campos viram uma lista de um;
     - na edição, mudam só o primeiro link e mantêm os outros; apagar "o link" apaga o primeiro e
       sobe os outros;
     - as respostas trazem a lista e, nesses campos, o primeiro link;
     - mandar a lista e os campos de um link só juntos é **400**.

     Um registro criado pela API antiga durante o deploy, com o link só nas colunas antigas,
     aparece pela mesma leitura e passa para a tabela na primeira edição.
  2. **Telas** com a lista.
  3. **Limpeza:** aplica o que sobrou nas colunas antigas (registro sem linhas na tabela ou com
     colunas diferentes do primeiro link) e as remove.
- **Edições ao mesmo tempo:** a edição trava a linha do registro com a escrita condicional, a mesma
  que confere o dia (regra 2). Só depois lê e troca a lista, na mesma transação. Duas edições
  terminam com uma das listas inteiras, nunca misturadas e nunca com erro 500.
- **Mesmas regras:** a profissional só lê, com vínculo, área e aceites (regra 1). A edição fica
  travada depois do dia do registro (**409**, regra 2). Os links e os motivos ficam fora dos logs
  (`SENSITIVE_KEYS`, regra 7) e das notificações (regra 3).
- **Aviso de privacidade sem versão nova:** os links são o mesmo dado que a pessoa já guarda nessas
  áreas (DEC-176, DEC-180, DEC-181), só em maior número.
- **Motivo:** uma situação costuma ter mais de um gatilho, como o vídeo e a notícia ou o post e os
  comentários. Com um link só, a pessoa precisava escolher ou contar o resto por escrito. Três links
  dão conta disso sem virar uma coleção.
- **Limite conhecido:** a API antiga só enxerga e muda o primeiro link. O limite de 3 é fixo; mais
  links ficam para depois, se fizer falta. Imagem anexada (#513) fica fora desta lista.

## DEC-195 — Bloco único "Registros relacionados" nos formulários no lugar de menção por campo (26/12/2026)

- **Decisão:** substituir o botão `+ Mencionar registro` repetido abaixo de cada campo de texto
  narrativo (DEC-187) por **uma única seção opcional** `Registros relacionados` em cada formulário
  de criação e edição das áreas ligáveis (Pensamentos, Tensão, Atividades, Ação, Tarefas, Meus
  Planos e Sono e humor). O bloco usa o mesmo seletor `RecordLinkPicker` e aplica adições e
  remoções via `/record-links` **somente ao salvar** o registro (preservando o descarte limpo ao
  cancelar e a confirmação de saída sem salvar). As caixas de texto voltam a usar `<textarea>`
  nativa sem editor `contentEditable`. Menções inline já gravadas anteriormente continuam sendo
  exibidas na leitura (`MentionedLongText`) com as mesmas permissões e aceites da DEC-111.
- **Motivo:** na prática clínica e no uso diário, o que mais importa é relacionar um registro ao
  outro, e não inserir links no meio de cada frase. Repetir o botão em todo campo (até 5 vezes no
  Registro de Pensamentos) aumentava o ruído visual e criava dois conceitos parecidos ("mencionar"
  vs. "ligar"). Unificar em um bloco único por registro deixa os formulários mais leves e mantém
  a experiência coerente com o painel **Registros relacionados** dos cartões salvos.
- **Limite conhecido:** se o registro principal for salvo e alguma chamada de ligação falhar
  (por exemplo, se o registro de destino tiver sido apagado no meio tempo), o registro permanece
  salvo e o paciente recebe um aviso para ajustar as relações diretamente no cartão.

## DEC-197 — Imagens e GIFs visíveis por padrão com aviso de conteúdo sensível (26/12/2026)

- **Decisão:** revê a exibição dos anexos de Pensamentos e Episódios de tensão (DEC-192):
  - **Visível por padrão:** quando o aviso não está ligado (`sensitive = false`), a imagem (ou a
    primeira imagem estática do GIF) é exibida diretamente no cartão do registro com
    `loading="lazy"`. A reprodução do GIF continua manual (**Abrir reprodutor do GIF**) e
    desabilitada com redução de movimento.
  - **Aviso de conteúdo sensível opcional:** reaproveita o mesmo desenho dos links (DEC-181). Ao
    anexar uma imagem ou GIF, a pessoa pode marcar **Pôr aviso de conteúdo sensível** (desligado por
    padrão) e escrever um **motivo** opcional de até 100 caracteres (com as mesmas sugestões
    tocáveis). Quando ligado, a imagem/GIF e a legenda ficam escondidos — sem requisitar `/image`
    nem `/play` — até alguém tocar em **Ver mesmo assim** (com **Ocultar de novo** depois). A
    revelação vale só para aquela visita, sem gravar nem avisar, tanto para o paciente quanto para
    a profissional.
  - **Banco e API:** colunas novas `sensitive` (booleano, padrão `false`) e `sensitiveReason`
    (`VARCHAR(100)`, opcional) em `RecordAttachment`, com `CHECK` garantindo que o motivo só exista
    quando `sensitive = true` e com 1 a 100 caracteres. No `POST .../attachment`, os cabeçalhos
    opcionais `X-Attachment-Sensitive` e `X-Attachment-Sensitive-Reason` passam pela mesma
    normalização da DEC-181; motivo sem aviso ou acima de 100 caracteres retorna **400**. Os novos
    cabeçalhos entram no `redact` do logger (regra 7). Anexos enviados antes desta mudança ficam
    visíveis por padrão (`sensitive = false`).
  - **Sem nova versão do aviso de privacidade:** o aviso e o motivo são metadados curtos dentro da
    área de anexos que a pessoa já aceitou (mesmo critério da DEC-181).
- **Motivo:** exigir um clique em "Ver imagem" para toda foto criava atrito desnecessário em
  registros cotidianos e passava a impressão de conteúdo pesado quando não havia. Deixar a imagem
  visível por padrão e oferecer o aviso sensível sob escolha da pessoa alinha os anexos às fotos
  de Atividades/Ação e aos links com aviso da DEC-181.
- **Limite conhecido:** o aviso é escolhido no momento de anexar; para mudar depois de enviado no
  mesmo dia, a pessoa remove e envia novamente.
