# Deploy do Faísca

Passo a passo para colocar o Faísca no ar (DEC-001, DEC-023, DEC-037, DEC-038). Seguido pela
primeira vez em 30/09/2026: os avisos abaixo vêm do que deu errado nesse dia.

Os passos 1 a 6 são feitos **uma vez**, nos painéis. Depois disso, cada merge na `main` faz o deploy
sozinho, depois do CI verde.

```
celular ──► minhafaisca.com.br (Vercel: front + PWA)
                 │  /api/*  (rewrite do vercel.json)
                 ▼
            api.minhafaisca.com.br (Railway: API)  ──►  Postgres (Railway, rede privada)
                 │
                 └──► Resend (e-mails, remetente @minhafaisca.com.br)
```

- **Domínio:** `minhafaisca.com.br` (Registro.br). O app fica na raiz, e a API em `api.`.
- **Região:** US East (Virgínia) no Railway. O Resend escolhe a região sozinho; o nosso ficou em
  São Paulo, como diz o aviso de privacidade.
- **Segredos:** nunca vão para o repositório (regra 4). Guarde-os num gerenciador de senhas.

## 1. Gerar os segredos

Rode no terminal, uma vez para cada valor. Só letras e números: nada que precise de escape numa URL.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Gere quatro: a senha do `faisca_migrator`, a senha do `faisca_app`, o `JWT_SECRET` e o
`LINK_CODE_SECRET`.

## 2. Railway: banco

1. Em [railway.com](https://railway.com), crie um projeto e adicione um **PostgreSQL**
   (*New → Database → PostgreSQL*). Em *Settings → Region* do Postgres, escolha **US East**.
2. **Backups:** no plano Hobby, o Railway **não tem backups** (só no Pro). O Faísca faz a própria
   cópia, criptografada e fora do Railway (DEC-075): veja [Cópia de segurança do banco](#cópia-de-segurança-do-banco).
3. **Usuários do banco (DEC-003).** O Railway entrega um superusuário (`postgres`), usado **só
   aqui**, uma vez, e nunca pela aplicação.
   1. Em *Settings → Networking → Public Networking* do Postgres, crie um **TCP Proxy** para a porta
      `5432`. Ele gera um endereço como `xxxxx.proxy.rlwy.net:48213`.
   2. Abra o `psql` pelo Docker, com o endereço e a **porta do proxy** (não a 5432). A senha é o
      valor de `POSTGRES_PASSWORD` em *Variables*; o `PGPASSWORD` e o `DATABASE_PUBLIC_URL` mostram
      só referências (`${{...}}`), não o valor.

      ```sh
      docker run --rm -it postgres:17 psql -h xxxxx.proxy.rlwy.net -p 48213 -U postgres -d railway
      ```

      O banco do Railway é Postgres 18. O aviso de versão do `psql` 17 pode ser ignorado.
   3. Rode, com as senhas do passo 1 (o banco padrão do Railway se chama `railway`):

   ```sql
   CREATE ROLE faisca_migrator LOGIN PASSWORD '<senha do migrator>';
   CREATE ROLE faisca_app LOGIN PASSWORD '<senha do app>';
   ALTER DATABASE railway OWNER TO faisca_migrator;
   REVOKE ALL ON DATABASE railway FROM PUBLIC;
   GRANT CONNECT ON DATABASE railway TO faisca_app;
   ```

   4. Confira com `\du` (aparecem `faisca_app` e `faisca_migrator`) e saia com `\q`.
   5. **Remova o TCP Proxy.** A API fala com o banco pela rede privada, e o banco não precisa ficar
      aberto na internet.

   O resto das permissões vem da migration `0000_init_privileges`, no primeiro deploy.

## 3. Railway: API

1. No mesmo projeto: *New → GitHub Repo → faisca-app*.
2. Em *Settings* do serviço:
   - **Root Directory:** `/backend`
   - **Config file (Railway Config File):** `/backend/railway.json`. O caminho é absoluto, porque o
     arquivo não segue o Root Directory. Ele define o build, o start, o pre-deploy com as migrations
     (`npm run db:deploy`) e o healthcheck em `/health`.
   - **Region:** US East
   - **Branch:** `main`, com **Wait for CI** ligado
3. Em *Variables*, crie:

   | Variável | Valor |
   |---|---|
   | `PORT` | `3333` (**obrigatória**: é a porta do domínio no item 4) |
   | `NODE_ENV` | `production` |
   | `LOG_LEVEL` | `info` |
   | `FRONTEND_URL` | `https://minhafaisca.com.br` |
   | `DATABASE_URL` | `postgresql://faisca_app:<senha do app>@${{Postgres.RAILWAY_PRIVATE_DOMAIN}}:5432/railway` |
   | `MIGRATION_DATABASE_URL` | `postgresql://faisca_migrator:<senha do migrator>@${{Postgres.RAILWAY_PRIVATE_DOMAIN}}:5432/railway` |
   | `JWT_SECRET` | segredo do passo 1 |
   | `LINK_CODE_SECRET` | outro segredo do passo 1 |
   | `RESEND_API_KEY` | chave de produção do passo 4 |
   | `EMAIL_FROM` | `Faísca <nao-responda@minhafaisca.com.br>` |
   | `SUPPORT_EMAIL` | `suporte@minhafaisca.com.br` (opcional; já é o padrão da API para o formulário "Fale com a equipe", DEC-142) |
   | `ANNOUNCEMENT_EMAIL_RELEASES` | IDs de novidades com e-mail liberado, separados por vírgula. Deixe vazia até o front publicar a novidade; depois inclua o ID, por exemplo `2026-11-novidades-email` (DEC-119). |
   | `TRUST_PROXY_HOPS` | `2` (Vercel + borda do Railway; confirmado no passo 7) |
   | `TWO_FACTOR_SECRET` | outro segredo do passo 1, diferente dos demais (verificação em duas etapas, DEC-092; sem ela, o 2FA fica indisponível). **Nunca troque:** os apps autenticadores e os códigos de recuperação deixariam de funcionar. Guarde no cofre de senhas |
   | `SECURITY_ALERT_EMAIL` | e-mail de quem cuida do Faísca, que recebe os alertas de segurança (DEC-141). Vazia, o alerta fica só no log |
   | `COMMUNITY_MODERATOR_EMAILS` | lista separada por vírgulas dos e-mails das contas autorizadas a revisar conteúdo da comunidade (DEC-113). Cada conta precisa ter verificação em duas etapas ativa. Deixe vazia até escolher e configurar a pessoa moderadora. |
   | `TEAM_SUPPORT_EMAILS` | lista separada por vírgulas dos e-mails das contas da equipe autorizadas a gerenciar o mural da equipe (`/team/notices`, DEC-155). Ative o 2FA na conta **antes** de incluí-la aqui; não dá acesso a registros de pacientes. |
   | `PRACTICE_ACCESS_EMAILS` | lista separada por vírgulas dos e-mails convidados ao piloto do Consultório (DEC-170). Deixe vazia para manter o piloto fechado. Convide apenas contas com perfil de psicóloga ou psiquiatra. A API também exige 2FA ativo e aceite específico antes de liberar o Consultório. Remover um e-mail revoga o acesso após a nova configuração entrar no ar, menos a leitura dos registros de sessão que a conta já escreveu (DEC-201). |
   | `PRACTICE_NOTES_EMAILS` | lista separada por vírgulas das psicólogas com os registros de sessão abertos (DEC-193). Cada uma também precisa estar em `PRACTICE_ACCESS_EMAILS`. Deixe vazia até cumprir a lista de [Abrir a área](#2-abrir-a-área-aos-poucos). |
   | `PRACTICE_NOTES_KEYS` | chave que cifra os registros de sessão (DEC-193). **Perder a chave é perder os registros**, e as cópias do banco não ajudam. Não apague nem substitua direto: para criar ou trocar, siga [Registros de sessão do Consultório](#registros-de-sessão-do-consultório-dec-193). |

   - Sem o `PORT`, o Railway põe a API na 8080. O healthcheck passa, mas o domínio (3333) responde
     **502 "Application failed to respond"**. Foi o que aconteceu no primeiro deploy.
   - O `${{Postgres.RAILWAY_PRIVATE_DOMAIN}}` é uma referência do Railway: a API fala com o banco
     pela rede privada, sem sair para a internet.
   - Sem o `NODE_ENV=production`, a API sobe como dev e o cookie sai sem `Secure`. Para conferir de
     fora: `curl -i -X POST https://api.minhafaisca.com.br/auth/logout` mostra o `Set-Cookie`.
4. Em *Settings → Networking → Custom Domain*, adicione `api.minhafaisca.com.br`, com a porta
   **3333**. O Railway mostra um **CNAME** e um **TXT** de verificação (`_railway-verify.api`):
   anote para o passo 5.

## 4. Resend: domínio e chave

1. Em [resend.com](https://resend.com) → *Domains → Add Domain*: `minhafaisca.com.br`. O Resend
   mostra os registros de DNS: um TXT de DKIM em `resend._domainkey` e dois CNAMEs de envio (SPF),
   `send` e `rsend`. Anote para o passo 5. O nome do destino do `rsend` indica a região (`sae1` =
   São Paulo); se não for São Paulo, ajuste o aviso de privacidade.
2. Depois que o domínio aparecer como **Verified**, crie uma chave em *API Keys* com permissão
   **Sending access**, restrita ao domínio `minhafaisca.com.br`. Ela é o `RESEND_API_KEY` do passo 3.
   A chave de dev continua só no seu `backend/.env`.

## 5. Registro.br: DNS

No [registro.br](https://registro.br), no domínio → *DNS → Configurar zona DNS*. Num domínio
recém-comprado, o Registro.br só libera a edição depois de uns **2 horas** ("servidores DNS em
transição"); dá para adiantar o passo 6 enquanto isso. Crie os registros, usando **exatamente** os
valores que cada painel mostrou:

| Nome | Tipo | Valor | Para quê |
|---|---|---|---|
| `api` | CNAME | o destino do Railway (passo 3.4) | API |
| `_railway-verify.api` | TXT | o valor do Railway (passo 3.4) | verificação do domínio da API |
| (vazio / `@`) | A | o IP que a Vercel mostrar (passo 6); hoje `76.76.21.21` (veja "Site fora do ar") | app |
| `www` | CNAME | o destino que a Vercel mostrar (passo 6) | app, com redirecionamento para a raiz |
| `resend._domainkey` | TXT | o valor do Resend | DKIM (e-mails) |
| `send` e `rsend` | CNAME | os destinos do Resend | SPF (e-mails) |
| `_dmarc` | TXT | `v=DMARC1; p=none;` | recomendação para e-mail |
| (vazio / `@`) | MX | `mx.zoho.com` (10), `mx2.zoho.com` (20), `mx3.zoho.com` (50) | caixa `suporte@` no Zoho Mail (DEC-093) |
| (vazio / `@`) | TXT | `v=spf1 include:zoho.com ~all` | SPF do Zoho (o do Resend fica em `send`) |
| (vazio / `@`) | TXT | `zoho-verification=…` (o valor do Zoho) | prova de que o domínio é nosso |
| `zmail._domainkey` | TXT | a chave DKIM do Zoho | DKIM das respostas do suporte |

A propagação leva de minutos a algumas horas. O Railway, a Vercel e o Resend mostram quando o domínio
foi reconhecido.

## 6. Vercel: front

1. Em [vercel.com](https://vercel.com) → *Add New → Project → faisca-app*.
2. **Root Directory:** `frontend`. O framework (Vite), o build (`npm run build`) e a saída (`dist`)
   são detectados sozinhos. Não há variáveis de ambiente: o front chama sempre `/api` (DEC-023).
3. Em *Settings → Domains*, adicione `minhafaisca.com.br` e `www.minhafaisca.com.br`. Confira o
   sentido: a **raiz em Production** e o **`www` redirecionando para a raiz**. A Vercel pode sugerir
   o contrário. Os registros que ela mostrar vão para o passo 5.
4. O certificado HTTPS do domínio sai alguns minutos depois de o DNS propagar. Até lá, o navegador
   dá erro de conexão segura.

O `frontend/vercel.json` já cuida do resto:
- `/api/*` vai para `api.minhafaisca.com.br`;
- os caminhos da SPA vão para o `index.html`;
- os cabeçalhos de segurança;
- `ignoreCommand`: **só a `main` gera build**. Um preview de PR usaria a API e o banco de produção.

## 7. Conferir que está tudo certo

- [ ] `https://minhafaisca.com.br/api/health` responde `{"status":"ok",...}`.
- [ ] **`TRUST_PROXY_HOPS`:**
  1. no Railway, mude `LOG_LEVEL` para `debug`;
  2. acesse `https://minhafaisca.com.br/api/health` algumas vezes;
  3. nos logs da API, procure `Proxies na frente da API` nas requisições que **não** são do
     healthcheck (essas têm `0`). O `xForwardedForEntries` delas é o valor certo do
     `TRUST_PROXY_HOPS`. Em 30/09/2026 deu **2**;
  4. ajuste a variável, se for o caso, e volte o `LOG_LEVEL` para `info`.

  Com o valor errado, o rate limit trata todo mundo como uma pessoa só. Quem chama a API direto
  (`api.`) pode forjar esse cabeçalho; por isso o login também tem limite por e-mail (DEC-038).
- [ ] Cadastro com o seu e-mail: o link de confirmação chega e aponta para `https://minhafaisca.com.br`.
- [ ] No navegador (DevTools → Application → Cookies), o cookie `faisca_session` está com
      `HttpOnly`, `Secure` e `SameSite=Lax`.
- [ ] O aviso de privacidade (`/privacidade`) bate com o deploy: a cópia de segurança e o prazo
      dela (DEC-075) e a região do Resend (passo 4). Se não bater, ajuste o texto e a versão (DEC-036).
- [ ] **PWA no celular:**
  - Android: Chrome → menu → *Instalar app*;
  - iPhone: Safari → Compartilhar → *Adicionar à Tela de Início*.

  O app abre em tela cheia, e sem internet mostra a tela do app, não dados antigos.
- [ ] Só então avise quem vai usar.

## Depois do primeiro deploy

Cada merge segue a skill `deploy-checklist` (`.claude/skills/`): classificar o PR, merge,
acompanhar, conferir e avisar quem usa. **Mudança de contrato da API vai em dois PRs, a API antes
do front** (DEC-056), porque a Vercel publica minutos antes do Railway. O `/health` devolve o
commit no ar (`version`), para conferir que a API nova já entrou, e a versão do aviso de
privacidade que a API espera (`privacyVersion`). Ela precisa ser igual à que o site mostra (#342).
Diferentes quer dizer variáveis desalinhadas entre Railway e Vercel, como `ACTIVITY_VIDEOS_ENABLED`
ligada só na API. O comando para comparar está na skill `deploy-checklist`, passo 4.

- **Proteção da `main` (DEC-070):** só entra por PR, com os quatro jobs do CI verdes (`backend`,
  `frontend`, `playwright`, `migrations`; os que não têm a ver com o PR aparecem como pulados). Com
  o merge automático ligado no PR, ele entra sozinho quando o CI fica verde.
- **Merge na `main`:**
  - o Railway espera o CI, roda as migrations no pre-deploy e só troca a versão se o healthcheck
    passar. Se a migration falhar, a versão anterior continua no ar;
  - a Vercel publica o front.
- **Logs:** no Railway, os logs da API são JSON do pino, sem dados sensíveis (regra 7). Dá para
  filtrar por `level`.
- **Nunca** rode `db:seed-dev` nem aponte testes para o banco de produção (regra 5).

## Cópia de segurança do banco

Um serviço `faisca-backup` no Railway faz o `pg_dump` pela rede privada com o `faisca_backup` (só
leitura), criptografa com `age` e envia para o Cloudflare R2 (DEC-075). O código está em `backup/`,
e o CI `backup-ci.yml` testa a cópia e a restauração com dados fictícios.

### 1. Par de chaves (uma vez)

No **seu terminal**, fora de qualquer conversa com o Claude (com `!` a saída entraria na conversa):

```sh
docker run --rm -it alpine sh -c "apk add -q age && age-keygen"
```

Ele mostra a chave pública (`# public key: age1...`) e a privada (`AGE-SECRET-KEY-1...`).

- **A privada** (a linha `AGE-SECRET-KEY-1...` inteira, **com o prefixo `AGE-SECRET-KEY-`**: sem ele, o
  `age` não reconhece a chave) vai para o gerenciador de senhas e para um papel guardado. Ela não entra em
  arquivo do computador, no Railway, no GitHub nem em conversa. **Sem ela, as cópias não abrem.**
- **A pública** (`age1...`) vai, sozinha, numa linha, para `backup/age-recipient.txt`, por PR. Ela
  pode ser pública.

### 2. Cloudflare R2 (uma vez)

1. No painel da Cloudflare, ative o **R2**. Ele pede cartão, mas os 10 GB grátis cobrem o Faísca.
   Em *Billing → Notifications*, crie um **alerta de cobrança**.
2. Crie o bucket **`faisca-backup`** (sem acesso público).
3. Em *Settings → Object lifecycle rules*, crie três regras:
   - prefixo `daily/`: apagar depois de **7 dias**;
   - prefixo `weekly/`: apagar depois de **28 dias**;
   - prefixo `test/`: apagar depois de **1 dia** (rede de segurança da cópia de teste).
4. Em *Settings → Bucket lock rules*, crie as travas (nem a chave de envio apaga antes do prazo).
   Cada trava tem um dia a menos que a expiração, para a expiração nunca esbarrar nela:
   - prefixo `daily/`: reter por **6 dias**;
   - prefixo `weekly/`: reter por **27 dias**;
   - `test/` **sem trava**: a cópia de teste é apagada à mão depois do teste.
5. Em *R2 → Manage API tokens*, crie um token **Object Read & Write**, **só para o bucket
   `faisca-backup`**. Anote o *Access Key ID*, o *Secret Access Key* e o endpoint
   (`https://<account id>.r2.cloudflarestorage.com`). A Cloudflare mostra o segredo uma vez só.

### 3. Usuário `faisca_backup` (uma vez)

Pelo **Console** do Postgres no Railway (sem abrir o banco na internet):

```sh
unset PGPASSWORD
psql -W -U postgres -d railway
```

```sql
CREATE ROLE faisca_backup LOGIN;
\password faisca_backup
GRANT CONNECT ON DATABASE railway TO faisca_backup;
GRANT USAGE ON SCHEMA public TO faisca_backup;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO faisca_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO faisca_backup;
ALTER DEFAULT PRIVILEGES FOR ROLE faisca_migrator IN SCHEMA public GRANT SELECT ON TABLES TO faisca_backup;
ALTER DEFAULT PRIVILEGES FOR ROLE faisca_migrator IN SCHEMA public GRANT SELECT ON SEQUENCES TO faisca_backup;
\q
```

Gere a senha como as outras (passo 1 deste documento). O `ALTER DEFAULT PRIVILEGES` faz as tabelas
das próximas migrations já nascerem com leitura para o `faisca_backup`. O papel `pg_read_all_data`
**não** serve: ele também lê o `pg_authid`, onde ficam os hashes das senhas do banco.

### 4. Serviço no Railway (uma vez)

1. No projeto, *New → GitHub Repo*, o mesmo repositório. Renomeie o serviço para **`faisca-backup`**.
2. Em *Settings*:
   - **Root Directory:** `/backup`;
   - **Config file:** `/backup/railway.json`;
   - **sem domínio público** (o serviço não recebe acesso).
3. Em *Variables*:

   | Variável | Valor |
   |---|---|
   | `PGHOST` | `${{faisca.RAILWAY_PRIVATE_DOMAIN}}` |
   | `PGUSER` | `faisca_backup` |
   | `PGPASSWORD` | a senha do passo 3 |
   | `PGDATABASE` | `railway` |
   | `R2_ENDPOINT` | `https://<account id>.r2.cloudflarestorage.com` |
   | `R2_BUCKET` | `faisca-backup` |
   | `R2_ACCESS_KEY_ID` | do passo 2.5 |
   | `R2_SECRET_ACCESS_KEY` | do passo 2.5 |
   | `BACKUP_TEST_ONLY` | `1` (só até o aviso novo entrar; ver o passo 5) |

   Cuidados que já custaram tempo:
   - na referência do `PGHOST`, o nome é o do **serviço do banco** no projeto. No Faísca ele se chama
     `faisca` (num projeto novo, costuma ser `Postgres`). O valor resolvido é `postgres.railway.internal`;
   - confira se não sobrou uma `}` a mais no fim da referência;
   - o `R2_ENDPOINT` é só `https://<account id>.r2.cloudflarestorage.com`, sem barra nem o nome do
     bucket no fim (o bucket vai no `R2_BUCKET`).

4. **Deploy.** Sem `cronSchedule`, **cada deploy** do serviço roda o script uma vez e para. Isso vale
   também para merges que mexem em `backup/` e para *Redeploy*. No log aparece
   `backup: test/faisca-<data>.dump.age (N bytes) enviado`, e o arquivo aparece no R2. Faça o
   teste de restauração (seção 5) e **apague a cópia de `test/`** no R2 logo depois.
5. **A cópia diária** roda pelo `"cronSchedule": "0 6 * * *"` do `railway.json` (3h em São Paulo),
   que entrou junto com o aviso de privacidade versão 7 (DEC-075, DEC-078). Com o aviso no ar,
   **apague a variável `BACKUP_TEST_ONLY`** e faça o deploy do serviço. Enquanto ela existir, as
   execuções do cron gravam só em `test/`, que expira em 1 dia.

### 5. Testar a restauração (uma vez por mês)

No dia 1 de cada mês, o workflow `lembrete-restauracao.yml` abre a issue "Testar a restauração
da cópia — <mês>/<ano>" com este roteiro (#330). Feche a issue com um comentário dizendo se deu
certo, **sem colar dado do banco, chave ou senha** (o repositório é público).

No **seu terminal**, fora da conversa com o Claude. Tudo roda num contêiner descartável, com a chave
e o banco restaurado **só na memória** (`/dev/shm` e `--tmpfs`): nada disso vai para o disco do
computador, e o contêiner leva tudo embora ao parar.

1. No R2, baixe a cópia mais recente de `daily/` (no primeiro teste, a de `test/`). Confira se o
   SHA-256 do arquivo bate com o do log do serviço no Railway (`backup: ... sha256 <valor>
   enviado`). Se não bater, a cópia não saiu do Faísca: não restaure. O painel do R2 baixa o
   arquivo com o nome da pasta na frente (`test_faisca-...`, `daily_faisca-...`): use o nome do
   arquivo baixado nos comandos abaixo.

   ```sh
   docker run --rm -v "$PWD:/b:ro" alpine sha256sum /b/faisca-<data>.dump.age
   ```

2. Suba um Postgres sem volume e copie a cópia para dentro dele:

   ```sh
   docker run -d --rm --name faisca-restore --tmpfs /var/lib/postgresql -e POSTGRES_PASSWORD=restore postgres:18-alpine
   docker cp faisca-<data>.dump.age faisca-restore:/tmp/copia.age
   docker exec -it faisca-restore sh
   ```

   Se já houver registros de sessão (DEC-193), use este no lugar do primeiro comando. O passo 4 entra pela
   porta 5440, que só o seu computador alcança. Invente a senha na hora, só com letras e números:

   ```sh
   docker run -d --rm --name faisca-restore --tmpfs /var/lib/postgresql -p 127.0.0.1:5440:5432 -e POSTGRES_PASSWORD=<senha inventada> postgres:18-alpine
   ```

3. Dentro do contêiner:

   ```sh
   apk add -q age
   cat > /dev/shm/id.txt  # cole a chave privada, Enter, depois Ctrl+D
   createdb -U postgres restaurado
   age --decrypt --identity /dev/shm/id.txt /tmp/copia.age | pg_restore --exit-on-error --no-owner -U postgres -d restaurado
   psql -U postgres -d restaurado -c 'SELECT count(*) FROM "User"'
   exit
   ```

   A contagem precisa bater, mais ou menos, com o número de contas em produção.
4. **Registros de sessão (DEC-193), se já houver algum:** prove que a chave guardada abre os textos. Em
   outra janela do PowerShell, dentro de `backend/`, com a `main` atualizada:

   ```powershell
   $env:DATABASE_URL = 'postgresql://postgres:<senha do passo 2>@127.0.0.1:5440/restaurado'
   npm run notes:keys -- conferir-copia
   Remove-Item Env:DATABASE_URL
   ```

   Num mês, digite a chave **do papel**; no outro, cole a do cofre. Ela não aparece na tela nem fica no
   histórico, e o comando só lê o banco. A primeira linha diz qual: precisa ser
   `127.0.0.1:5440/restaurado`. O certo é `Registros abertos: N com a chave <id>`, com o N igual ao total. "Falta a chave de" quer dizer que aquela cópia da chave está errada ou é antiga: corrija a
   cópia no mesmo dia, com a chave que está no Railway. "Não abriu", com a chave certa, é um registro
   danificado: anote o id e investigue antes de a próxima cópia substituir as antigas.
5. `docker stop faisca-restore` (o `--rm` apaga o contêiner, a chave e os dados) e apague o arquivo
   baixado.

### 6. Restaurar em produção (desastre)

Não ensaiado ainda. **Antes de tudo, junte a lista de contas excluídas depois da cópia** (DEC-077).
Sem isso, quem excluiu a conta nesse meio-tempo volta com a restauração:

- se o banco atual ainda abre (o caso comum: uma migration ou um erro estragou dados), pelo
  Console do Postgres: `SELECT "userId" FROM "DeletedAccount" WHERE "deletedAt" >= '<data da cópia>';`
- se o banco sumiu, nos logs da API no Railway: as linhas `Conta excluída` depois da data da cópia
  trazem o `userId` (o log do plano Hobby guarda poucos dias).

Depois, num Postgres novo do Railway:

1. crie o `faisca_migrator`, o `faisca_app` e o `faisca_backup` (passo 2.3 do deploy e passo 3
   acima);
2. como `faisca_migrator`, rode o SQL da migration `0000_init_privileges`, para as tabelas
   restauradas já nascerem com as permissões do `faisca_app`;
3. restaure como `faisca_migrator` com `pg_restore --no-owner --exit-on-error`, pelo mesmo
   contêiner descartável do passo 5, usando um TCP Proxy temporário (e remova o proxy depois);
4. **apague de novo as contas da lista**, ainda como `faisca_migrator`, e registre cada uma como
   excluída (os dados delas saem em cascata, como na exclusão pelo app):

   ```sql
   DELETE FROM "User" WHERE id IN ('<id 1>', '<id 2>');
   INSERT INTO "DeletedAccount" ("userId") VALUES ('<id 1>'), ('<id 2>') ON CONFLICT DO NOTHING;
   ```

5. troque o `DATABASE_URL` e o `MIGRATION_DATABASE_URL` da API para o banco novo e faça o deploy;
6. **registros de sessão (DEC-193):** a API precisa da **mesma** `PRACTICE_NOTES_KEYS` de antes. No shell do
   serviço da API, `npm run notes:keys -- conferir` mostra se todos os textos abrem. Se a chave foi trocada
   depois dessa cópia, use `<nova>,<antiga>` e siga [Trocar a chave](#3-trocar-a-chave) a partir do passo 2.

## Armazenamento privado de mídia em desenvolvimento (#143)

- Use um bucket R2 privado e dedicado a testes. Mantenha a URL pública de desenvolvimento e
  domínios públicos desligados. Use um token de leitura e escrita limitado ao bucket de mídia.
  Use credenciais diferentes das da cópia de segurança.
- No backend, preencha `PRIVATE_FILES_R2_ENDPOINT` com o endpoint S3 da conta e
  `PRIVATE_FILES_R2_BUCKET`, `PRIVATE_FILES_R2_ACCESS_KEY_ID` e
  `PRIVATE_FILES_R2_SECRET_ACCESS_KEY` com o nome do bucket e as credenciais correspondentes.
  Copie o endereço S3 da Cloudflare até `.r2.cloudflarestorage.com`. O endereço usa o ID da conta.
  O Access Key ID entra no campo próprio.
- Em `backend/`, rode `npm run media:check-storage`. O comando grava um objeto fictício com
  chave aleatória em `probe/`, verifica leitura parcial e remove o objeto. Confira o acesso público
  separadamente no painel do R2. Uma regra de expiração para o prefixo `probe/` pode limpar objetos
  de verificações interrompidas.
- O conversor local requer `ffmpeg` com `libx264` e `ffprobe`. Rode `npm run media:check-video`
  para testar o processamento de vídeos fictícios, inclusive a leitura e gravação em fluxo,
  áudio ligado por padrão e remoção escolhida pela pessoa. Antes de ligar o fluxo no app,
  instale essas ferramentas em um serviço de processamento isolado, com limites de CPU e memória,
  um vídeo por vez e limpeza dos arquivos temporários mesmo em caso de falha. Antes de aceitar
  vídeos reais, verifique a expiração e a limpeza de originais e saídas órfãs após interrupções do
  serviço. O original pode conter áudio mesmo quando a pessoa escolhe removê-lo da versão final.
  Verifique também a restauração de mídias conforme a seção seguinte. O serviço de cópia do
  Postgres (DEC-075) roda separadamente.
- A fila persiste no Postgres. Para teste isolado, `npm run media:worker` roda o serviço que
  pega um vídeo de cada vez, converte e remove os objetos de trabalhos concluídos ou descartados.
  Em teste, use a conexão DML do banco isolado. Em produção, prepare uma conta de banco com acesso
  mínimo à fila e credenciais limitadas ao bucket de mídia. O worker não usa os segredos de
  autenticação ou e-mail da API. Não publique o worker como serviço web nem o habilite em produção
  antes da validação da restauração.
- As rotas de vídeo só são montadas com `ACTION_VIDEOS_ENABLED=true`. A tela só é mostrada quando o
  frontend é iniciado ou construído com `VITE_ACTION_VIDEOS_ENABLED=true`. Para a prévia, ative os
  dois e rode o worker com o mesmo banco e o mesmo bucket de teste usados pela API.
- Com as duas opções desligadas, o aviso continua na versão `2026-11.13`. Na ativação, configure
  primeiro o worker e a API, que passa a aceitar a versão `2026-11.14`. Depois publique o frontend
  com o novo texto. Até o frontend novo entrar no ar, a API ainda aceita a versão anterior quando
  ela é a que o aplicativo mostrou.
- Antes da publicação, teste um envio próximo do limite pelo proxy da produção, inclusive em uma
  conexão móvel mais lenta. O proxy de destinos externos da Vercel tem prazo máximo de 120 segundos.
- Com as opções de vídeo ainda desligadas, execute `npm run media:check-video -- --r2` no
  serviço de processamento. O comando cria, converte, confere e remove um vídeo e um GIF fictícios em
  `probe/`, usando as credenciais do próprio serviço. Esse teste cobre o conversor e o R2.

### Atividades (#331)

- A migração acrescenta a ligação com Atividades à fila existente. Mantenha
  `ACTIVITY_VIDEOS_ENABLED` e `VITE_ACTIVITY_VIDEOS_ENABLED` desligadas até confirmar a versão
  nova na API, no worker de vídeo e no serviço de cópia.
- Depois de validar envio, remoção, cópia e restauração com anexos fictícios, habilite primeiro a API
  e depois o frontend. A nova versão do aviso é `2026-11.15`.
- Para interromper novos envios, desligue as opções. Depois que existirem anexos de Atividades,
  mantenha o worker atualizado. O worker anterior interpreta uma mídia sem Ação como removida.

### Pensamentos e Tensão (#513)

- Mantenha RECORD_ATTACHMENTS_ENABLED (Railway) e VITE_RECORD_ATTACHMENTS_ENABLED (Vercel)
  desligadas. A migração é aditiva; publique a API e confirme a migração.
- Atualize e confira o serviço de conversão de vídeo **e** o serviço de cópia de mídia.
  O worker anterior interpreta GIFs sem Ação/Atividade como órfãos, e a cópia anterior
  não inclui os GIFs de Pensamentos e Tensão.
- Confira o R2 privado com o teste fictício de conversão de mídia. Teste imagem, GIF, remoção,
  autorização, restauração e limite pelo proxy em conexão móvel com dados fictícios.
  Ligue primeiro a API, depois o frontend; o texto do aviso acompanha as demais opções ligadas.
- Para interromper a funcionalidade, desligue as opções e mantenha worker e cópia compatíveis
  com a nova relação, inclusive enquanto existirem anexos ou limpezas pendentes.

### Galeria de anexos (#569, DEC-203)

- A migração permite vários anexos por registro e acrescenta os metadados opcionais das fotos das
  Atividades. As imagens e os trabalhos de mídia existentes são preservados.
- Publique primeiro o backend com a migração, confirme o worker e a cópia privada compatíveis
  com `attachmentId` e somente então publique o frontend. As flags existentes continuam iguais.
  Os GIFs legados das Atividades permanecem na fila original até liberar o espaço para um novo vídeo.
- Com contas e arquivos fictícios, confira uma galeria mista, aviso individual, remoção de um anexo,
  permissões de fotos e GIFs independentes, upload repetido do mesmo arquivo e a cópia da conta.
  A versão do aviso com a galeria depende das flags, conforme a DEC-203.

## Cópia e restauração dos vídeos da Ação e das Atividades e dos GIFs de Pensamentos e Tensão (#143, #331, #513)

O serviço de cópia do Postgres guarda as referências dos vídeos. Para guardar os arquivos MP4
prontos, use um bucket R2 privado separado, inclusive do bucket de cópia do banco. Use
credenciais distintas, restritas a cada bucket. Configure expiração para todo o prefixo
`action-video-backup/v1/`, incluindo cópias interrompidas. A cópia de mídia deve expirar em
até 28 dias, alinhada à retenção máxima da cópia do banco (DEC-075).

- **Cópia.** Num ambiente isolado com Node, dependências do backend e `age`, preencha
  `PRIVATE_FILES_R2_*` com acesso de leitura à mídia e `VIDEO_BACKUP_R2_*` com acesso de
  gravação ao bucket de cópias. Passe a conexão de leitura do Postgres em
  `VIDEO_BACKUP_DATABASE_URL` e a chave pública do `age` em `VIDEO_BACKUP_AGE_RECIPIENT`.
  Em `backend/`, rode `npm run media:backup -- copy`. Registre o identificador e o horário
  em que a cópia terminou, junto das informações sobre a cópia correspondente do Postgres.
  Uma execução que falhou gera uma nova cópia em uma nova tentativa. Sem a mensagem de sucesso,
  confira o inventário antes de considerar uma cópia completa.
- **Restauração.** Suspenda gravações, exclusões e o worker até concluir a conferência.
  Se só o armazenamento falhou, use o Postgres atual saudável em `VIDEO_BACKUP_DATABASE_URL`
  e rode `npm run media:backup -- restore-storage <id-da-cópia>`. Em caso de reversão do
  Postgres, use `VIDEO_BACKUP_DATABASE_URL` para o Postgres recuperado e
  `VIDEO_RESTORE_SOURCE_DATABASE_URL` para um banco separado e atualizado, com as exclusões
  posteriores à cópia. Aplique as migrations atuais no banco recuperado e isolado, inclusive
  quando a cópia for anterior à ligação de vídeos com Atividades (#331). Rode
  `npm run media:backup -- restore-database <id-da-cópia>`.
  Se a referência atual se perdeu, mantenha o vídeo desativado até reconciliar as exclusões.
- No ambiente isolado de recuperação, configure leitura do bucket de cópias, escrita no bucket
  de mídia e a chave privada em `VIDEO_RESTORE_AGE_IDENTITY_FILE` como caminho de um arquivo
  temporário protegido no ambiente de recuperação. Remova esse arquivo após o uso. Só entram
  vídeos presentes no inventário e com a mesma versão nas duas
  referências. O comando preserva arquivos existentes e interrompe a operação se encontrar
  no destino um vídeo ausente das referências atuais.
- Antes de reativar o app, confira os totais, reproduza vídeos de teste e reconcilie
  as referências ignoradas ou ausentes. Ao recuperar o banco, comece com um bucket de mídia
  vazio. Siga os passos de exclusão de contas da restauração do Postgres e reconcilie
  vínculos, permissões de área e aceites de privacidade. Mantenha a opção de vídeo da API
  desligada enquanto essas autorizações não puderem ser confirmadas.
- Valide cópia e restauração com mídias fictícias antes de ligar a funcionalidade em produção.
  Programe cópias periódicas e acompanhe as falhas. Guarde a chave de restauração fora do
  ambiente que faz as cópias.

## Trocar os segredos (incidente de segurança)

Use quando um segredo pode ter vazado: um incidente no Railway (como o de 21/10/2026, DEC-062), um
print com valores, um `.env` exposto. A ordem evita deixar a API fora do ar mais do que alguns
minutos. **Nunca cole um valor em conversa, print ou issue**: a janela *Details* das mudanças do
Railway mostra os valores por inteiro.

O Railway **acumula** as mudanças ("Apply N changes") e só aplica tudo junto ao clicar em
**Deploy**: variáveis e configurações (até um TCP Proxy) não valem antes disso.

1. **Banco aberto na internet?** No Postgres, *Settings → Networking*: se houver um **TCP Proxy**
   (endereço `*.proxy.rlwy.net`), remova. A API usa a rede privada.
2. **Gerar os novos** no seu terminal (passo 1 deste documento): senhas do `postgres`, do
   `faisca_migrator` e do `faisca_app`, o `JWT_SECRET` e o `LINK_CODE_SECRET`. No Resend, crie uma
   chave nova (*Sending access*, domínio `minhafaisca.com.br`) **sem apagar a antiga**.
   O `TWO_FACTOR_SECRET` **fica como está** (DEC-092): trocá-lo faz os apps autenticadores e os
   códigos de recuperação de todo mundo pararem de funcionar. Ele só ajuda quem tem também uma cópia do banco; se os dois vazarem juntos, a saída é
   desligar o 2FA das contas (`npm run 2fa:disable`) e pedir para cada pessoa ligar de novo.
   A `PRACTICE_NOTES_KEYS` também **não se substitui direto** (DEC-193): sem a chave antiga, os registros de
   sessão não abrem. Num incidente do Railway, considere que ela vazou, porque é lá que ela fica: termine
   esta lista e siga [Trocar a chave](#3-trocar-a-chave).
3. **Preencher as variáveis da API, sem aplicar:** no `faisca-app`, troque só a senha dentro do
   `DATABASE_URL` e do `MIGRATION_DATABASE_URL` (entre `usuario:` e `@`), o `JWT_SECRET`, o
   `LINK_CODE_SECRET` e o `RESEND_API_KEY`. **Não clique em Deploy ainda.**
4. **Trocar as senhas no banco**, pelo **Console** do Postgres (sem abrir o banco na internet):

   ```sh
   unset PGPASSWORD          # o Console usa a senha antiga do ambiente
   psql -W -U postgres -d railway
   ```

   e, dentro do `psql`, um por vez (pede a senha duas vezes, sem mostrar e sem histórico):

   ```
   \password postgres
   \password faisca_app
   \password faisca_migrator
   \q
   ```

   Copie as senhas de dentro das URLs do passo 3, para não haver diferença. A partir da troca do
   `faisca_app`, a API começa a falhar: siga direto para o passo 5.
5. **Aplicar:** clique em **Deploy** nas mudanças do `faisca-app`. Se o pre-deploy falhar com
   `P1000 ... faisca_migrator`, a senha do banco não bate com a da URL: refaça o `\password
   faisca_migrator` copiando da própria URL e use *Redeploy*. A versão anterior fica no ar até lá.
6. **Conferir:** `/health` com `ok`, e um login com e-mail fictício respondendo 401 (prova que a
   API consulta o banco).
7. **Atualizar o `POSTGRES_PASSWORD`** do Postgres com a senha nova do `postgres` e aplicar (o
   banco reinicia em segundos). Sem isso, o Console e a aba *Database* do Railway falham.
8. **E-mail:** peça um "Esqueci minha senha" na conta de testes; se chegar, **apague a chave
   antiga** no Resend.
9. **Avisar quem usa:** com o `JWT_SECRET` novo, todo mundo sai da conta e entra de novo.
10. **Backup (DEC-075):** `\password faisca_backup` no passo 4 e a senha nova no `PGPASSWORD` do
    `faisca-backup`. No R2, crie um token novo, troque no serviço e apague o antigo. A chave
    privada do `age` só precisa mudar se ela vazou. Nesse caso, gere um par novo (seção da cópia,
    passo 1), troque a pública por PR e lembre que as cópias antigas continuam abrindo com a chave velha.

## Verificação em duas etapas: quem perdeu tudo (DEC-092)

Último recurso, para quem perdeu o aparelho, o acesso ao e-mail do código **e** os códigos de
recuperação. Antes disso, a pessoa tenta os códigos de recuperação, o outro método (se tiver
ligado os dois) e, quando existir, a recuperação com espera de 7 dias.

1. **Confira a identidade por fora do app**, sem pressa: por exemplo, uma conversa com a
   psicóloga vinculada ou outro contato que você já conheça. Nunca só pelo e-mail da conta, que
   pode estar nas mãos de outra pessoa.
2. Rode, com a `DATABASE_URL` de produção (pelo `railway run` ou no shell do serviço da API):
   ```bash
   npm run 2fa:disable -- pessoa@exemplo.com
   ```
   O script desliga o 2FA, apaga os códigos de recuperação, **derruba as sessões abertas** e manda
   o e-mail neutro "A verificação em duas etapas foi desligada". Ele escreve só o id da conta.
3. Peça para a pessoa entrar, criar uma senha nova em "Esqueci minha senha" e ligar o 2FA de novo.

## Registros de sessão do Consultório (DEC-193)

A API cifra o texto dos registros com a `PRACTICE_NOTES_KEYS`. O banco e as cópias de segurança guardam
só o texto cifrado. **Perder a chave é perder os registros**, e não há como recuperar.

### 1. Criar a chave (uma vez)

Numa janela do PowerShell **fora do app do Claude** (o que aparece no terminal do app pode ser lido pela
IA), dentro de `backend/`:

```powershell
npm run notes:keys -- gerar
```

1. Guarde a chave no gerenciador de senhas e num papel, os dois com o **id** ao lado. O papel fica longe
   do computador.
2. Confira cada cópia com `npm run notes:keys -- id`. Ele pede a chave sem mostrar o que você digita e
   responde só com o id, que precisa ser o mesmo.
3. No Railway, em *faisca-app → Variables*, crie a `PRACTICE_NOTES_KEYS` com a chave do cofre. **Antes do
   Deploy**, copie o valor que ficou lá e confira o id com o mesmo comando. Só então clique em **Deploy**.
4. No log da API, a linha "Chaves dos registros de sessão conferidas" traz o mesmo id em `activeKeyId`.
5. Feche a janela do terminal e limpe a área de transferência (`Win+V` → *Limpar tudo*), porque a chave
   ficou nas duas.

Essa chave não vai para o `.env` do computador, que tem a dele, nem para conversa, print ou issue.

### 2. Abrir a área aos poucos

Com a `PRACTICE_NOTES_EMAILS` vazia, ninguém escreve registros de sessão, e só lê quem já escreveu algum. Antes
de incluir uma psicóloga que atende pacientes de verdade:

- [ ] as telas (DEC-200), o PDF, a leitura das fichas arquivadas e o aviso na exclusão da conta (DEC-201,
      DEC-205) estão no ar (#435);
- [ ] num iPhone e num Android de verdade, com o app instalado: a senha abre os registros, recarregar não a
      pede de novo, Trancar fecha, e os dois PDFs baixam e abrem;
- [ ] o aviso geral (`/privacidade`) não diz mais que o aparelho guarda só o cookie de sessão (DEC-196);
- [ ] a área abriu primeiro só para a conta de teste, com um registro fictício;
- [ ] no shell do serviço da API, `npm run notes:keys -- conferir` abriu esse registro;
- [ ] depois da cópia diária seguinte, a [restauração](#5-testar-a-restauração-uma-vez-por-mês) também abriu,
      com a chave **do papel**;
- [ ] a revisão jurídica que a DEC-170 pede está decidida.

Tirar um e-mail da `PRACTICE_NOTES_EMAILS` fecha só a escrita dos registros. Tirar da `PRACTICE_ACCESS_EMAILS`
fecha também as fichas, a agenda e o financeiro. Nos dois casos, a psicóloga continua lendo e baixando os
registros que já escreveu, porque guardá-los é dever dela (DEC-201). Isso não serve para barrar uma conta
invadida: nesse caso, ela cria uma senha nova em "Esqueci minha senha", que tira a conta de todos os aparelhos.

### 3. Trocar a chave

Só se ela pode ter vazado, o que inclui um incidente do Railway. A chave antiga continua necessária até o
último passo.

1. Crie a chave nova (seção 1, passos 1 e 2) e guarde as duas.
2. No Railway, mude a `PRACTICE_NOTES_KEYS` para `<nova>,<antiga>`, sem espaço. A primeira grava, e as duas
   leem. **Antes do Deploy**, copie o valor que ficou lá e confira com `npm run notes:keys -- id`: ele
   aceita as duas juntas e mostra o id da primeira, que precisa ser o da nova. Só então clique em
   **Deploy** e veja se o `activeKeyId` do log é o mesmo.
3. No shell do serviço da API, passe os textos para a nova e confira:

   ```sh
   npm run notes:keys -- trocar <id da nova>
   npm run notes:keys -- conferir
   ```

   O `trocar` não grava nada se o id não for o da primeira chave da lista. O `conferir` precisa mostrar
   todos os registros com o id da chave **nova**. Se algum mudou durante a troca, rode os dois de novo.
4. Deixe só a chave nova na variável, confira o id outra vez e clique em **Deploy**.
5. Feche a janela do terminal e limpe a área de transferência, como na seção 1.
6. Guarde a antiga por mais 35 dias, porque as cópias de segurança desse período ainda dependem dela.
   Depois, apague do cofre e destrua o papel.

Se uma chave errada foi para o ar na frente da lista, **não a tire da variável**: ela já pode ter cifrado
algum texto. Copie a errada para o cofre, use `<certa>,<errada>,<antiga>` e siga do passo 2.

A troca protege daqui para a frente. Quem já tem a chave antiga **e** uma cópia antiga do banco ainda
consegue ler aquela cópia.

### 4. Um registro que não abre

A API mostra os outros registros e escreve no log "Um registro de sessão não abriu", com `noteId`, `version`
e `keyId`. O texto continua no banco, e o app não deixa editar nem apagar um rascunho assim. Se ele fizer parte
da cópia em PDF para o paciente, ela não é gerada enquanto ele não abrir, e a psicóloga recebe a orientação de
falar com a equipe (DEC-201). **Não apague nada** e resolva logo: as cópias diárias duram 7 dias, e as semanais, 28.

1. **Falta uma chave:** o `keyId` não é o de nenhuma chave da variável. Ponha a que falta no fim da lista e
   siga [Trocar a chave](#3-trocar-a-chave) do passo 2, com o id da primeira.
2. **O texto mudou no banco:** a chave está lá, e mesmo assim não abre. Restaure uma cópia no computador
   ([passo a passo](#5-testar-a-restauração-uma-vez-por-mês)) e procure a mais recente em que o
   `conferir-copia` não acuse esse registro. Leve de lá para a produção a linha inteira daquela versão,
   porque o tipo e a data de finalização também precisam bater.
3. **Nenhuma cópia abre:** conte à psicóloga. Apague um rascunho só a pedido dela. Um finalizado continua
   no histórico.

## Alertas de segurança (DEC-141)

A API manda um e-mail para `SECURITY_ALERT_EMAIL` quando, em 10 minutos, vê 30 logins com senha
ou código do 2FA errados, 15 respostas 403 para uma mesma conta logada, 20 respostas 429 ou 10 erros 500. Cada tipo avisa no
máximo uma vez por hora. O e-mail só diz o tipo e o número.

Ao receber um alerta:
1. No Railway, abra os logs da API e procure `Alerta de segurança` (campo `securityAlert`). No 403,
   o campo `userId` mostra a conta (cada conta que passou do limite tem a sua linha). Nunca copie dado de ninguém para issue ou conversa.
2. **Logins errados ou 429:** em geral, o rate limit já está segurando. Veja se o número continua
   subindo depois de uma hora (um novo e-mail chega). A linha `Senha errada várias vezes com a conta aberta`
   (campos `userId` e `failures`) é outra coisa: alguém com a conta aberta errou a senha 10 ou 20 vezes
   seguidas. Aquele aparelho já foi barrado, e a pessoa recebe um e-mail, até 5 em 24 horas (DEC-209).
3. **403 de uma conta:** veja se é alguém tentando abrir dado de outra pessoa (rotas de outro
   paciente) ou só um defeito do front. Se for tentativa, encerre as sessões da conta e, se preciso,
   siga "Trocar os segredos".
4. **500:** procure `Erro não tratado` e `Falha ao` nos logs e confira o `/health/ready`. As falhas ao gravar ou ao
   montar um PDF aparecem só com o nome ou o código do erro, porque a mensagem poderia levar texto de alguém.

### Monitor de queda (#330)
O UptimeRobot (plano grátis) confere a cada 5 minutos e avisa por e-mail e pelo app do celular:
- **API:** `https://api.minhafaisca.com.br/health/ready`, tipo HTTP(s), esperando o código 200.
  Essa rota confere também o banco; o `/health` não confere, porque é o healthcheck do deploy.
- **Site:** `https://minhafaisca.com.br`.

## Site fora do ar com a API funcionando

Se `minhafaisca.com.br` não abre, mas a API responde, o problema costuma ser o registro **A** do
domínio raiz. Em 22/10/2026, o IP `216.198.79.1` da Vercel parou de responder, e a correção foi
trocar o A no Registro.br para **`76.76.21.21`** (o IP de domínio raiz que a Vercel indica há mais
tempo). O registro tem TTL de 1 hora: em até 1 hora todos passam a usar o novo. Para testar o site
pelo outro IP antes de trocar:

```sh
curl -s -o /dev/null -w "%{http_code}" --resolve minhafaisca.com.br:443:76.76.21.21 https://minhafaisca.com.br/
```

Atenção: `faisca-app.vercel.app` **não** é o nosso app (é de outro projeto).

## Entrega de Tarefas (DEC-106, #150)
A migration `20261115211200_homework_tasks` é aditiva: tabela HomeworkTask, tipo de resposta,
área TASKS e alvo taskId nas marcas de leitura. Aplicar pelo pre-deploy com faisca_migrator.
Entregar em dois PRs, como na DEC-064/065:
1. API e migration: 2026-11.6 conhecida, mantendo PRIVACY_VERSION em 2026-11.5.
2. Telas e texto do aviso: ativar PRIVACY_VERSION=2026-11.6 junto com o frontend.
O diff de trabalho representa o estado final das duas etapas; não publicar a ativação no primeiro PR.
O front passa a mostrar o aviso 2026-11.6, a aba
Tarefas e a novidade 2026-11-tarefas. Vínculos existentes não ganham TASKS automaticamente.
Conferir com contas fictícias em ambiente local; a verificação de produção é feita pelo usuário.
Sem variável de ambiente ou serviço novo. O backup existente inclui a tabela nova.

## Ajuda com IA (#346)

- Escolher e testar um modelo compatível com Responses API e saída estruturada. Configurar
  `OPENAI_API_KEY` e `HELP_ASSISTANT_MODEL` somente no backend. A chave fica fora do frontend.
- Revisar condições de retenção, localização, contrato e cobrança da conta. Confirmar essa revisão
  em `HELP_ASSISTANT_RETENTION_CONFIRMED=true`. `store: false` desliga o armazenamento de respostas,
  e a retenção de monitoramento depende das condições da conta. O aviso explica até 30 dias de
  monitoramento nas condições padrão. Se o contrato adotado for diferente, ajustar o aviso antes
  da ativação. Manter compartilhamento opcional de dados para melhoria de modelos desligado.
- A migration acrescenta somente a contagem diária e o comprovante do aceite em `HelpAssistantUsage`.
  Depois de aplicar e validar com dados fictícios, ligar `HELP_ASSISTANT_ENABLED=true` na API e
  publicar o frontend com `VITE_HELP_ASSISTANT_ENABLED=true`. As opções começam desligadas.
- Usar projeto e chave dedicados. Ativar também o limite de cobrança obrigatório no provedor
  (Enforce a hard limit) e acompanhar uso. Alertas de orçamento apenas avisam. O teto de dez
  tentativas por conta/dia e 300 tokens de saída limita o uso por pessoa, mas o custo total cresce
  com o número de contas. Definir o orçamento do piloto antes da ativação.
- Para suspender novas chamadas, desligar `HELP_ASSISTANT_ENABLED`. O guia público continua acessível.
  Falhas de rede ou conversão da resposta também consomem uma tentativa, pois podem ter sido cobradas.
- Ao alterar Como funciona, revisar `backend/src/modules/help-assistant/help-guide.ts`, atualizar
  sua versão, as fontes e a impressão digital da página (`HELP_PAGE_FINGERPRINT`). O Backend CI
  roda também quando `frontend/src/pages/how-it-works-page.tsx` muda (#365), para o teste
  `help-provider.test.ts` acusar a impressão digital desatualizada no PR. Validar que os resumos
  correspondem aos fluxos disponíveis. Usar testes
  fictícios para dúvidas fora do escopo, instruções maliciosas e variações de português.

## Síntese do período com IA (#384, DEC-152, DEC-157, DEC-158)

- Começa desligada nos dois lados: `AI_SYNTHESIS_ENABLED` na API (Railway) e
  `VITE_AI_SYNTHESIS_ENABLED` no front (Vercel). Antes de ligar: contrato e retenção com a OpenAI
  para dado de saúde (`AI_SYNTHESIS_RETENTION_CONFIRMED=true`), chave e projeto próprios
  (`AI_SYNTHESIS_OPENAI_API_KEY`, separados da ajuda), `AI_SYNTHESIS_MODEL`, o teto mensal
  (`AI_SYNTHESIS_MONTHLY_LIMIT`) e o limite de cobrança no provedor, o teste de qualidade com dados
  fictícios e a revisão jurídica (DEC-152).
- **Ordem para ligar:** primeiro a API (a versão atual do aviso passa à variação da base com a
  síntese: 2026-12.6 com os vídeos das atividades, 12.5 só com os da Ação, 12.1 sem vídeos), depois
  o front com a mesma flag. Até o front novo entrar, o aceite grava a base sem a síntese
  (DEC-158). Confira no `/health` e no site que as duas versões são iguais (skill `deploy-checklist`).
- A Novidade (`2026-12-sintese-ia`, só para psicólogas) e a seção `sintese-ia` do guia da Faísquinha
  já ficam prontas atrás das mesmas flags (DEC-166) e entram automaticamente quando elas forem ligadas.
- Para o teste de qualidade local com dados fictícios antes de ligar: `npm run synthesis:eval` dentro
  de `backend/` (usa `AI_SYNTHESIS_OPENAI_API_KEY` ou `OPENAI_API_KEY` e `AI_SYNTHESIS_MODEL` do `.env`,
  sem tocar no banco).
- **Para desligar:** na ordem inversa, primeiro o front (Vercel, sem `VITE_AI_SYNTHESIS_ENABLED`) e
  depois a API. Com a API desligada e o front ainda ligado, o app manda a variação com a síntese, a
  API a recusa (409) e o cadastro e os aceites param até o front novo entrar. As sínteses guardadas
  e os consentimentos ficam no banco, sem aparecer, e o job para de gerar. Quem aceitou uma variação
  sem os vídeos que a base atual mostra vê a faixa e, ao aceitar, passa à variação com os vídeos
  (DEC-158).

## Revisão leve opcional com IA (#422, DEC-160)

- Começa desligada nos dois lados: `AI_TEXT_REVIEW_ENABLED=false` e
  `AI_TEXT_REVIEW_RETENTION_CONFIRMED=false` na API (Railway), e `VITE_AI_TEXT_REVIEW_ENABLED=false`
  no front (Vercel, PR das telas).
- **Antes de ligar em produção:** validar exemplos fictícios de antes e depois com a psicóloga,
  confirmar o contrato e a retenção da OpenAI para dados de saúde (`store: false` não equivale a
  retenção zero) e a revisão jurídica já previstos na DEC-152.
- **Configuração no Railway:** usar projeto e chave dedicados na OpenAI
  (`AI_TEXT_REVIEW_OPENAI_API_KEY`, separados da ajuda e da síntese), definir
  `AI_TEXT_REVIEW_MODEL`, confirmar `AI_TEXT_REVIEW_RETENTION_CONFIRMED=true`, revisar
  `AI_TEXT_REVIEW_DAILY_LIMIT` (padrão 15) e `AI_TEXT_REVIEW_MONTHLY_LIMIT` (padrão 1000) e manter
  teto de cobrança obrigatório (hard limit) no painel da OpenAI.
- **Ordem para ligar/desligar:** aplicar a migration `20261204212000_ai_text_review_usage` no
  pre-deploy com `faisca_migrator`; ligar primeiro a API e depois o front; para desligar, desligar
  primeiro o front e depois a API. Mesmo com a API desligada, todos os formulários de registro
  continuam funcionando normalmente.
