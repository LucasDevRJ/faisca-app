---
name: finalizar-mudanca
description: Checklist para encerrar uma mudança no Faísca antes do commit e do PR — ambiente (Docker/Postgres), lint, typecheck e testes só dos pacotes alterados e na ordem certa, conferência na tela, revisores (regras e telas), SPEC/DECISIONS e um relatório fiel do resultado. Use sempre que terminar de codar ou quando pedirem "roda os testes", "pode commitar", "abre o PR", "finaliza", "está pronto?", mesmo que não digam "checklist". Tem um modo rápido para mudança só de documentação.
---

# Finalizar uma mudança

Siga os passos em ordem e relate o resultado **como foi**, inclusive falhas e o que não deu para
rodar. As regras vêm do CLAUDE.md e do AGENTS.md; em caso de dúvida, eles prevalecem.

## 1. O que mudou
```bash
git status --short
git diff main --stat
```
Anote os pacotes tocados: `backend/`, `frontend/`, `tests/`, `docs/`, `.claude/`. Arquivos novos
aparecem como `??` no status: lembre de incluí-los no commit.

**Modo rápido:** se só mudou `docs/`, `.claude/` ou arquivos `.md`, vá direto para o passo 8 e,
antes, confira:
- os links relativos apontam para arquivos que existem;
- as DECs citadas existem no `docs/DECISIONS.md` e a numeração nova segue a última;
- as tabelas e listas do Markdown estão bem formadas.

## 2. Ambiente
Só se mudou `backend/` ou se vai rodar o Playwright:
```bash
docker ps --format '{{.Names}} {{.Status}}'
```
O `faisca-db` precisa estar `healthy` (porta 5434). Docker fechado: **pare e peça ao usuário para
abrir o Docker Desktop**; não tente contornar. Depois, `npm run db:up` dentro de `backend/`.

Nunca leia nem mostre o `.env` (o hook bloqueia comandos que o citam).

## 3. Lint e typecheck
Em cada pacote alterado, dentro da pasta dele:
```bash
npm run lint
npm run typecheck
```
São rápidos: rode antes dos testes. O projeto não usa Prettier (não rode `--write`).

## 4. Testes
Na ordem abaixo, só dos pacotes que importam para a mudança:
1. **Frontend** (`frontend/`): `npm test`. Leva ~1 min.
2. **Backend** (`backend/`): `npm test`. Leva ~13 min: rode **em segundo plano** e siga com outra
   coisa. Para um retorno rápido antes, rode só os arquivos afetados
   (`npx vitest run src/modules/<modulo>`).
3. **Playwright** (`tests/`): `npm test`, **só depois que o backend terminar**. Os dois usam o
   mesmo banco `faisca_test` e não podem rodar juntos. Rode se mudou rota, contrato da API ou fluxo
   de tela.

Armadilhas conhecidas:
- **Migration editada depois de aplicada:** o `faisca_test` guarda a versão antiga e os testes
  falham de um jeito confuso. Não mexa no banco: desfaça a edição e crie uma migration nova.
- **E2E que estoura os 5 s no login** com a suíte inteira: rode o arquivo sozinho
  (`npx playwright test e2e/<arquivo>.spec.ts`). Se passar, relate como instabilidade, com o nome
  do teste; nunca esconda.
- **Teste que compara o formato exato da resposta** (`toEqual`) quebra quando a API ganha campo
  novo: atualize o teste, e não o contrário.

## 5. Conferência na tela
Só se mudou o que a pessoa vê:
1. Em `backend/`: `npm run db:deploy` e `npm run db:seed-dev`. Depois `npm run dev` (API na 3333)
   e, em `frontend/`, `npm run dev` (Vite na 5173), os dois em segundo plano.
2. Abra http://localhost:5173 no navegador embutido com as contas fictícias do seed (e-mails e
   senha no `backend/README.md`): `paciente.dev` e, se a terapeuta vê algo novo, `terapeuta.dev`.
3. Confira o fluxo de ponta a ponta, o celular (375 px) e os modos claro e escuro.
4. Diga ao usuário quais servidores ficaram ligados. Para desligar no Windows, pare as tarefas e
   encerre o `node` que sobra na porta (`Get-NetTCPConnection -LocalPort 3333,5173`). Avise antes
   de desligar.

## 6. Revisores
Rode os subagentes de revisão que se aplicam (o CLAUDE.md exige):
- tocou em `backend/` → `revisor-regras` (as 8 regras invioláveis);
- tocou em `frontend/src` ou nos textos de e-mail (`backend/src/modules/*/*.emails.ts`) →
  `revisor-telas` (tom, cores, contraste, acessibilidade, celular e testes de tela);
- tocou em login, sessão, senha, verificação em duas etapas, passkey, vínculo, envio de arquivo,
  cabeçalhos de segurança (CSP, CORS, cookies), criptografia ou dependências (`package.json`) →
  `revisor-seguranca` no modo diff. Achado sério se corrige antes do PR; o resto vira issue,
  combinado com o usuário.

Eles podem rodar ao mesmo tempo, porque só leem. Corrija o que apontarem ou leve a decisão ao
usuário, e rode de novo o revisor sobre a correção.

## 7. Documentação
Os documentos acompanham o projeto: a cada mudança, confira **todos** os da tabela e atualize os
que ficaram desatualizados, no mesmo PR. Procure também o texto antigo que a mudança deixou errado
(ex.: "uma terapeuta", "três abas"), e não só o lugar novo.

| Documento | Atualize quando |
|---|---|
| `docs/SPEC.md` | um requisito ou comportamento muda |
| `docs/DECISIONS.md` | há decisão nova: entrada antes de "## Adiado", com **Decisão**, **Motivo** e **Limite conhecido**; nunca edite uma DEC antiga. Tire do "Adiado"/"Em aberto" o que ficou resolvido |
| `docs/BRIEFING-IA.md` | muda o que o público vê; o que entra no ar sai de "Em breve" no deploy (`deploy-checklist`, 5.1). É o documento único de divulgação (a APRESENTACAO só aponta para ele) e o repositório é público: sem e-mail pessoal nem dado real |
| `docs/IDEIAS-TCC.md` | uma ideia começa ou entra no ar, ou a estrutura de abas e telas que ela cita muda |
| `docs/DEPLOY.md` | variável de ambiente, serviço, DNS, segredo ou passo de produção novo |
| `AGENTS.md`, `CLAUDE.md` e os das pastas | muda a estrutura, um comando, uma regra ou uma skill |
| Página pública **Como funciona** (`/como-funciona`) | sempre que uma mudança alterar áreas, fluxo de vínculo, compartilhamento, privacidade, segurança, instalação, telas ou dúvidas frequentes descritas nela; mantenha o conteúdo fiel ao comportamento atual no mesmo PR |

Ferramenta de desenvolvimento (skill, hook, script) não precisa de DEC. No relatório, diga quais
documentos mudaram e quais foram conferidos sem precisar de mudança.

Quando mudar o guia Como funciona, revise também a seleção versionada usada pela ajuda com IA em
`backend/src/modules/help-assistant/help-guide.ts`, seus links e a fidelidade dos resumos.
O teste `help-provider.test.ts` do backend confere a impressão digital da página
(`HELP_PAGE_FINGERPRINT`): atualize-a no mesmo PR e rode `npm test` no `backend/`, mesmo que o PR
seja só do front. O Backend CI também roda quando `frontend/src/pages/how-it-works-page.tsx` muda
(#365), então a falha aparece no PR em vez de chegar à `main`.

## 7.1 Juntar a main antes do PR (mais de um agente)
Outro agente pode ter mergeado algo enquanto você trabalhava. Antes de abrir o PR:
```bash
git fetch origin main
git merge origin/main      # nunca rebase nem force push
node scripts/check-unique-ids.mjs
```
- Conflito no DECISIONS.md ou na SPEC: mantenha **as duas** entradas. Se o número da sua DEC já foi
  usado, a sua passa para o próximo livre; atualize as citações a ela no código, nos testes e na SPEC
  (só as suas).
- O script acusa DEC, versão do aviso de privacidade ou novidade repetida: o mesmo conserto.
- Depois do merge, rode de novo lint, typecheck e os testes da área.

## 8. Relatório e commit
Mostre uma tabela com cada verificação e o resultado real:

| Verificação | Resultado |
|---|---|
| Lint e typecheck | ✅ / ❌ com a mensagem |
| Front / Backend / Playwright | quantos passaram, quantos falharam e por quê |
| Tela | o que foi conferido |
| `revisor-regras` / `revisor-telas` / `revisor-seguranca` | veredito de cada um, ou "não exigido" |
| Documentos | os que mudaram e os conferidos sem mudança (tabela do passo 7) |

A descrição do PR leva a mesma linha: "**Documentos:** mudaram X; conferidos sem mudança Y".

Depois, proponha a mensagem de commit (Conventional Commits, em pt-BR, `Closes #N` ou `Refs #N`)
e **peça confirmação antes de commit, push, PR ou merge**. Mande a mensagem por heredoc, porque o
hook confunde algumas palavras dentro de `-m`.

Todo commit termina com as linhas de modelo e nível (DEC-144), antes do `Co-Authored-By`:
```
Modelo: Opus 5.5
Nivel: não informado
```
Use o nível que o usuário disse na sessão; sem saber com certeza, `não informado`. A chave é
`Nivel` sem acento (com acento, o Git não a reconhece). Na descrição do PR, junto com o modelo dos
revisores, vai a linha com o usado e o recomendado (o da issue ou, sem ele, o da tabela do
AGENTS.md):
```
**IA:** usado Opus 5.5, nível não informado · recomendado Opus 5.5, nível alto
```
O CI "Modelo e nível nos commits" só avisa quando falta.

Quando o Codex criar um commit, preserve o autor configurado para a pessoa e acrescente ao fim da
mensagem o trailer `Co-authored-by: Codex <codex@openai.com>`. Use essa atribuição somente nos commits
criados pelo Codex. Não reescreva commits já publicados só para adicionar coautoria.
