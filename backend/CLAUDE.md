# Backend — regras específicas

## Estrutura modular
`src/modules/<modulo>/` com quatro arquivos:
- `<modulo>.schema.ts`: schemas Zod (entrada) e tipos inferidos deles.
- `<modulo>.service.ts`: regras de negócio e acesso ao Prisma. Sem `req`/`res`.
- `<modulo>.controller.ts`: traduz HTTP ⇄ service. Sem regra de negócio.
- `<modulo>.routes.ts`: rotas e middlewares (auth, perfil, vínculo).

## Autorização
- Rotas de terapeuta ficam sob `/therapist/patients/:patientId/...` e passam por um middleware
  que responde 403 a qualquer método diferente de GET **antes** de tudo, e também quando não há
  vínculo ativo com `:patientId`. Exceções: `POST .../plans`, em que a psicóloga cria plano com
  vínculo ativo, PLANS liberada e aceites de privacidade de ambos (DEC-102); e `POST
  .../records/search` (Issue #152), que só pesquisa, recebe o termo sensível pelo corpo e não pode
  gravar nem alterar dado. A busca continua exigindo vínculo e filtra cada resultado pelas áreas
  compartilhadas e aceites válidos das duas pessoas. Qualquer outra escrita continua 403 antes de
  tudo. Cada rota com dado de uma área pede também
  `requireSharedArea(...)`: a área precisa estar liberada pelo paciente no vínculo (DEC-097).
  O PDF do ciclo (DEC-199) usa GET, exige psicóloga e agenda compartilhada, e valida todas as áreas
  selecionadas dentro da consulta. O contexto de paciente usa só a própria sessão. O serviço confere
  sessão, vínculo, áreas e ciclo novamente antes de entregar o PDF em memória.
- As escritas do lado da terapeuta são limitadas. Duas são os POSTs que criam o vínculo (`/links/redeem-code`
  e `/links/accept-invite`, DEC-031) e as marcas de leitura dela (`PUT`/`DELETE
  /therapist/read-marks/:patientId`, DEC-057), num prefixo próprio, com sessão, perfil e vínculo
  ativo, e que só gravam na tabela `ReadMark`, nunca no registro do paciente. Junto delas, a
  resposta ao pedido do paciente para ver essas marcas (`PUT /therapist/read-receipts/:patientId`,
  DEC-117), com a mesma cadeia e o aceite da área `readReceipts`, que só grava a preferência dela
  nas colunas `readReceipts*` do vínculo. A terceira são os
  avisos do mural dela (`POST`/`PATCH`/`DELETE /therapist/notices`, DEC-079), com sessão e perfil
  de terapeuta: só gravam o próprio aviso (`TherapistNotice`), sem dado de paciente, o formulário
  "Fale com a equipe" (`POST /profile/team-contact`, DEC-142), que só envia e-mail para o suporte
  sem gravar no banco, o "já vi" do mural da equipe (`PUT /therapist/team-notices/seen`, DEC-155),
  que grava apenas `TeamNoticeSeen` da própria profissional, e a conversa privada dela com a equipe
  (`/therapist/team-conversation`, DEC-156, com aceite da área `teamSupport`), que grava apenas a
  própria `TeamConversation`/`TeamMessage`, e a gaveta de frases da própria conta
  (`GET`/`PUT`/`DELETE /phrases/favorites`, DEC-171), que grava apenas o próprio `FavoritePhrase`
  (só o código da frase), para qualquer perfil. As rotas `/team/notices` e `/team/conversations` exigem
  e-mail em `TEAM_SUPPORT_EMAILS` e 2FA ativo e nunca acessam dados clínicos. A exceção em
  `/therapist/patients` só cria um `Plan` sob o paciente e não permite editar planos existentes ou
  criar registros. Além das exceções descritas aqui, nada fora de
  `/therapist/patients/...` devolve dado de paciente além de nome, e-mail, o número de não lidos, o estado do pedido do
  "Lido" (DEC-117), se a síntese com IA está liberada para a psicóloga ler (`aiSynthesis`, DEC-157) e
  a versão da foto (só se ela existe e quando mudou, DEC-061) dos vinculados (`GET /links/patients`).
  A foto em si fica em `/therapist/patients/:patientId/avatar`.
- Consultório (DEC-170) usa `/practice`. A API exige sessão, perfil de psicóloga ou psiquiatra,
  e-mail em `PRACTICE_ACCESS_EMAILS` e 2FA ativo também nas rotas de ler e aceitar o aviso próprio.
  As demais rotas exigem o aceite da versão atual. Todas as consultas e escritas de dados do
  Consultório usam a dona da sessão. A ficha pode ser de pessoa sem conta. Um vínculo só permite
  consultar os registros do paciente pelas rotas de leitura existentes, com as verificações de
  vínculo ativo, área liberada e aceites aplicáveis. Encerrar o vínculo mantém a ficha própria.
  Na agenda do Consultório (DEC-175), somente o paciente do vínculo pode aceitar um convite e
  criar a consulta na agenda pessoal. Remarcar ou desmarcar no Consultório retira apenas o horário
  originado daquele convite ainda associado a um vínculo ativo. Qualquer escrita na agenda
  pessoal que possa conflitar com o aceite usa o lock transacional do paciente.
  Nos registros de sessão (DEC-193), `requirePracticeNotes` exige psicóloga com e-mail em
  `PRACTICE_NOTES_EMAILS`, a chave configurada e a senha digitada de novo naquele aparelho (DEC-196). Sem a
  chave, ou se já há registros e nenhum deles usa uma chave da lista, responde 503. Toda rota que entrega ou
  grava registro usa a guarda inteira, que fica nos prefixos `/notes` e `/patients/:id/notes`. Em
  `/practice/notes-access`, abrir, consultar e avisar o uso pedem só a parte da área; trancar (`DELETE`) não
  pede nem ela, para fechar sempre. O texto só é cifrado e aberto em `practice-notes-crypto.ts`; o `content`
  do banco nunca sai na resposta nem no log. Mudar o formato, a derivação da chave ou o que entra na cifra
  (`context`) deixa ilegível o que já foi gravado: só com um formato `v2` ao lado do `v1`
  (`lib/encrypted-text.ts`). Os testes de vetor fixo acusam isso; nunca os atualize.
- Links privados (DEC-163) usam `GET /record-shares/:id` para encontrar o destino antes de saber
  o `patientId`. A referência só resolve para a profissional escolhida pelo paciente. O servidor
  confere o vínculo exato e ativo, a área liberada, os aceites aplicáveis dos dois e a existência do
  registro. A resposta contém apenas os dados necessários para abrir a tela protegida do registro.
- Rotas de paciente usam sempre o id do usuário autenticado. Nunca aceite `patientId` vindo do
  body ou da query nessas rotas.
- Comunidade (DEC-113/122) usa prefixos próprios, fora de `/therapist/patients`: a psicóloga só lê ou
  altera conteúdo da comunidade que possui; com 2FA ativo, pode moderar conteúdo escrito por pacientes
  dessa comunidade. Conteúdo escrito pela psicóloga e denúncias correspondentes ficam com a plataforma.
  A pessoa moderadora da plataforma só acessa a fila de conteúdo comunitário com e-mail explicitamente
  autorizado e 2FA ativo. Essas permissões nunca incluem perfil clínico ou registros dos pacientes.
  Todas as rotas exigem o aceite da área `community`.
- Mensagens (DEC-125) usa `/messages` para consulta e envio privado pelos dois participantes do
  vínculo ativo após aceite da área `messages` por ambos. Usa dados da própria conversa e nunca
  acessa ou altera registros clínicos. Configurações de canais e aparelhos são da própria conta.
  O "visto" de cada pessoa (`PUT /messages/:linkId/seen`, DEC-127) grava só a coluna dela no vínculo
  (`patientMessagesSeenAt` ou `therapistMessagesSeenAt`), só avança e nunca aparece para a outra.
  Exceção de leitura (DEC-128): no assunto "Sobre um registro", a mensagem guarda só `recordType` e
  `recordId`, e a API devolve o resumo do registro (tipo, data e começo do título, de
  `record-links/record-access.ts`) só com a área liberada no vínculo e os aceites dos dois,
  conferidos a cada leitura; sem isso, `{ unavailable: true }`. Nunca grava nem altera o registro.

## Regras de domínio
- Transições de estado da atividade ficam centralizadas no service de atividades. Nenhum outro
  lugar altera `status`.
- Estado final (CONCLUIDA, NAO_REALIZADA) → 409 em edição ou exclusão.
- Registro de sessão finalizado (DEC-193) → 409 em edição ou exclusão. Muda só por correção, que grava
  outra versão, ou por anulação, que o mantém no histórico.
- Na Ação, apenas o paciente dono pode corrigir uma AVALIADA no mesmo dia de `evaluatedAt`,
  pelo endpoint próprio (DEC-129). A exclusão e as mudanças em NAO_REALIZADA seguem bloqueadas.

## Prisma e banco
- Mudança de schema = migration nova via `prisma migrate dev` com `MIGRATION_DATABASE_URL`.
  Nunca `db push` fora do ambiente local.
- Tabela nova precisa de permissão DML para `faisca_app`, garantida pelos default privileges
  definidos na primeira migration.
- Nunca edite uma migration já aplicada: crie outra (o hook e o CI `migrations-ci.yml` barram).
  Passo a passo na skill `nova-migration`.

## Lembretes
- Jobs do `node-cron` são idempotentes via `NotificationLog`; verifique antes de enviar.
- Os textos de lembrete vêm de templates fixos e neutros; nunca interpole dados de atividade.
