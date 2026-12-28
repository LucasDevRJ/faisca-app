---
name: nova-rota-api
description: Guia para criar ou alterar rotas da API do Faísca (backend/src/modules) respeitando a autorização por contexto (paciente e terapeuta), os registros finais imutáveis, os logs sem dado sensível e os testes obrigatórios de caso permitido e negado. Use sempre que for adicionar um endpoint ou um módulo novo, mudar os middlewares de uma rota ou expor dado de paciente, mesmo que o pedido não diga "rota" — por exemplo "cria um endpoint para…", "a terapeuta precisa ver…", "adiciona um PATCH em…", "a API tem que devolver…".
---

# Nova rota da API

Siga os passos em ordem. As regras vêm do AGENTS.md (regras invioláveis) e do backend/CLAUDE.md;
em caso de dúvida, eles prevalecem sobre esta skill.

## 1. Antes de codar
- Em mudanças na lógica do sistema, apresente o fluxograma e aguarde a aprovação conforme
  [Planejamento visual antes da implementação](../../../AGENTS.md#planejamento-visual-antes-da-implementação).
- Leia a seção da `docs/SPEC.md` e as DECs ligadas ao assunto. Comportamento não definido → pergunte.
- Se a tarefa vem de uma técnica do `docs/IDEIAS-TCC.md`, leia a parte dela: o que já foi pensado
  (onde entra, campos, cuidados) é o ponto de partida.
- Classifique a rota em um dos contextos:
  - **A. Paciente**: só os próprios dados.
  - **B. Terapeuta sobre um paciente**: GET com vínculo ativo e área liberada (DEC-097). Única escrita
    de dado do paciente: a psicóloga cria um plano em `POST /therapist/patients/:patientId/plans`
    (DEC-102), com vínculo, PLANS liberada e aceites de privacidade de ambos; sem edição de plano ou
    criação de registro pela terapeuta.
  - **C. Sem dado de paciente**: conta, vínculo, health. Justifique por que não há dado de paciente.
  - **D. Consultório da profissional** (DEC-170): `/practice`, fora de `/therapist/patients`.
    Exige sessão, perfil de psicóloga ou psiquiatra, e-mail convidado em `PRACTICE_ACCESS_EMAILS`,
    2FA ativo e aceite da versão atual do aviso do Consultório. As rotas para ler e aceitar o aviso
    exigem as mesmas verificações até o 2FA. Use a sessão para determinar a dona de cada recurso e
    teste tanto o acesso dela quanto a recusa a outra profissional, ainda que convidada. Registros
    na conta do paciente continuam no contexto B e seguem as regras atuais de leitura. Rota com registro
    de sessão (DEC-193) usa também `requireNotesArea` para escrever ou `requireNotesReader` para ler (DEC-201,
    que dispensa o convite de quem já escreveu), as duas com `requireUnlockedNotes`, a senha digitada de novo
    no aparelho (DEC-196). O texto só passa por `practice-notes-crypto.ts`.
- Escrever na conta do paciente só existe na criação estreita de plano da DEC-102. As demais
  escritas permitidas são os POSTs que criam o vínculo (DEC-031), as marcas de leitura dela em
  `/therapist/read-marks` (DEC-057, `src/modules/read-marks/`), que não tocam no registro, a resposta
  dela ao pedido do paciente para ver essas marcas em `/therapist/read-receipts` (DEC-117,
  `src/modules/read-receipts/`), que só grava a preferência dela no vínculo, os avisos
  do mural dela em `/therapist/notices` (DEC-079, `src/modules/notices/`), que são conteúdo dela,
  e o contato dela com a equipe em `POST /profile/team-contact` (DEC-142, `src/modules/profile/`),
  que só envia e-mail ao suporte sem gravar no banco, o "já vi" do mural da equipe em
  `PUT /therapist/team-notices/seen` (DEC-155, `src/modules/team-notices/`) e a conversa privada
  dela com a equipe em `/therapist/team-conversation` (DEC-156, `src/modules/team-conversations/`,
  com aceite da área `teamSupport`) e a gaveta de frases da própria conta em `GET`/`PUT`/`DELETE /phrases/favorites`
  (DEC-171, `src/modules/favorite-phrases/`), que só grava o próprio `FavoritePhrase`. As rotas da equipe em `/team/notices` e `/team/conversations`
  exigem `TEAM_SUPPORT_EMAILS` e 2FA ativo, sem acesso a registros clínicos.
  Qualquer outra escrita exige decisão explícita e alteração desta regra.
- Exceção isolada da Comunidade (DEC-113): rotas fora de `/therapist/patients` podem acessar ou
  alterar apenas conteúdo publicado para aquela comunidade, nunca registros clínicos. A psicóloga
  responsável gerencia a própria comunidade; a pessoa moderadora precisa estar na allowlist de e-mail
  e ter 2FA ativo. Todas as rotas exigem o aceite de privacidade `community`.
- Exceção isolada de Mensagens (DEC-125): `/messages` permite ler e trocar mensagens entre as duas
  pessoas do vínculo ativo após ambos aceitarem a área `messages`, sem acessar registros clínicos.

## 2. Estrutura
`src/modules/<modulo>/` com `schema`, `service`, `controller` e `routes` (backend/CLAUDE.md).
Registre o router em `src/app.ts`, antes do `notFound`. Modelos a seguir:
- Contexto A: `src/modules/appointments/`
- Contexto B: `src/modules/therapist/`

## 3. Autorização por contexto
**A. Paciente**
- Middlewares `requireAuth, requirePatient`.
- O id do usuário sai sempre de `getAuthUser(req).id`, nunca do corpo, da query ou da URL.
- O dono é conferido no service, como no `findOwned` de appointments: não existe → 404; é de
  outra pessoa → 403 `FORBIDDEN`.

**B. Terapeuta**
- A rota fica sob `/therapist/patients/:patientId/...`, **dentro** do `therapist.routes.ts`,
  que já aplica `onlyReads → requireAuth → requireTherapist → requireActiveLink` no prefixo.
  Adicione `router.get`, exceto a criação de plano da DEC-102, o único `router.post` de dado do
  paciente permitido nesse prefixo. Não crie outro router com esse prefixo nem outra cadeia.
- Toda rota com dado de uma área leva `requireSharedArea('AREA')` antes do handler. Área nova
  entra no enum `SharedArea` (schema e `src/lib/shared-areas.ts`), nas caixas da tela do paciente
  e no "Para ler", se tiver "Lido" (DEC-097).
- O 403 é sempre o mesmo, para não revelar se o paciente existe ou se já teve vínculo.
- O `patientId` da URL só é usado depois do `requireActiveLink`.

**Todas**
- A resposta passa por um `toPublicX`: nunca `userId`, `passwordHash`, hashes ou tokens.

## 4. Validação e domínio
- Zod no `schema.ts`: `z.strictObject` para o corpo (campo a mais é 400), `z.uuid` para ids,
  `z.iso.date` para datas. O `parse` fica no controller.
- Erros esperados: `new AppError(status, 'CODIGO_ESTAVEL', 'Mensagem em pt-BR')`.
- Atividade: transições de estado só no `activities.service`. CONCLUIDA ou NAO_REALIZADA →
  **409** `ACTIVITY_FINALIZED` ao editar ou excluir (DEC-012). É 409, e não 403.
- Datas: `activityDate` como DATE, com `lib/dates.ts` (`todayInAppZone`, `dateOnlyToDate`),
  no fuso America/Sao_Paulo.

## 5. Logs e segredos
- Não logue senha, token, código de vínculo, e-mail, nome de atividade, notas ou observações.
- Campo sensível novo → acrescente em `SENSITIVE_KEYS` (`src/lib/logger.ts`).
- Segredo de vínculo só como hash (`lib/secure-token.ts`, `lib/link-code.ts`).
- Mensagens de erro não repetem dado do paciente.

## 6. Testes obrigatórios (regra 1)
No `<modulo>.test.ts` (Vitest + Supertest), dentro de `describe('autorização (regra 1)')`,
só com dados fictícios (`@faisca.test`). Model novo → inclua no `resetDatabase` (`src/test/db.ts`).

**Contexto A**
- [ ] sem sessão → 401 em todas as rotas
- [ ] conta só de terapeuta → 403 `PATIENT_PROFILE_REQUIRED`, nada gravado
- [ ] a lista traz só os registros da própria pessoa
- [ ] registro de outra pessoa → 403 `FORBIDDEN` e o banco continua igual
- [ ] `userId` ou `patientId` no corpo → 400
- [ ] caso permitido → 2xx, resposta sem `userId`
- [ ] atividade finalizada → 409 (se a rota edita ou exclui atividade)

**Contexto B**
- [ ] vínculo ativo → 200 (caso permitido)
- [ ] sem vínculo, vínculo revogado ou vínculo com outro paciente → 403
- [ ] conta sem perfil de terapeuta → 403
- [ ] POST, PATCH ou DELETE no caminho → 403, mesmo com vínculo ativo
- [ ] sem sessão: GET → 401 e escrita → 403
- [ ] `patientId` que não é UUID → 403
- [ ] área não liberada pelo paciente para a profissional → 403; liberar abre e desmarcar fecha na hora

Fluxos que atravessam vários módulos também ganham um teste em `tests/api/` (Playwright),
com os usuários de `tests/fixtures/users.ts`, como em `tests/api/therapist.spec.ts`.

## 7. Ao terminar
- Em `backend/`: `npm run lint`, `npm run typecheck` e `npm test` (com o Postgres ligado).
- Se mexeu em `tests/`: `npm run test:api`.
- Relate os resultados como foram, inclusive falhas.
- Rota nova ou comportamento novo → atualize a SPEC; decisão nova → DEC no DECISIONS.
