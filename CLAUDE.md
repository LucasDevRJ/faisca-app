@AGENTS.md

# Regras para o Claude

## Comunicação
- Responda em pt-BR, de forma didática e prática.
- Ao refatorar, preserve a lógica e explique as mudanças importantes.

## Antes de agir
- No começo de toda sessão, siga "Antes de começar" do AGENTS.md: veja o que entrou na `main`,
  os PRs abertos e as regras novas antes da tarefa pedida.
- No começo de cada etapa, recomende o modelo e o nível da conversa (tabela do AGENTS.md, DEC-144),
  sempre a versão mais recente de cada família: Sonnet para texto, documentação e ajustes pequenos;
  Opus para código, no nível máximo quando for desenho de segurança ou mudança crítica (ex.: 2FA,
  criptografia no banco; DEC-194). O Fable é cobrado à parte: só sugira se o usuário pedir. Diga a
  versão atual e avise quando sair uma nova. Quem troca é o usuário, no seletor de modelo do app;
  espere ele confirmar a troca antes de começar. Os revisores usam
  apelidos no próprio arquivo, que seguem a versão mais nova sozinhos (`revisor-regras` e
  `revisor-seguranca` com `opus`, `revisor-telas` com `sonnet`); cite no relatório do PR qual
  modelo eles usaram.
- Se algo não está definido em `docs/SPEC.md` ou `docs/DECISIONS.md`, pergunte antes de decidir.
- Em etapas grandes, proponha o conteúdo e espere aprovação antes de criar arquivos.
- Nunca leia nem exiba o conteúdo de arquivos `.env`.

## Git
- Mostre a mensagem de commit e peça confirmação antes de push, PR ou merge.
- Nunca use `--no-verify` nem force push na `main`.
- Todo commit termina com `Modelo:` e `Nivel:` (DEC-144). Como eu não vejo o nível escolhido no
  seletor, escrevo `Nivel: não informado`, a menos que o usuário diga o nível na sessão. O PR mostra
  o usado e o recomendado na linha `**IA:**`.

## Ao terminar uma mudança
- Siga a skill `finalizar-mudanca` (passo a passo e armadilhas conhecidas).
- Rode lint, typecheck e os testes relevantes e relate o resultado como ele foi, inclusive falhas.
- Mantenha os documentos do projeto em dia no mesmo PR: SPEC, DECISIONS, BRIEFING-IA (divulgação),
  IDEIAS-TCC, DEPLOY e os CLAUDE.md/AGENTS.md (tabela na skill `finalizar-mudanca`).
- Antes de abrir PR que toque em `backend/`, rode o subagente `revisor-regras` e relate o veredito.
- Antes de abrir PR que toque em `frontend/src` ou nos textos de e-mail, rode o subagente
  `revisor-telas` e relate o veredito.
- Antes de abrir PR que toque em login, sessão, senha, verificação em duas etapas, passkey,
  vínculo, envio de arquivo, cabeçalhos de segurança (CSP, CORS, cookies), criptografia ou
  dependências (`package.json`), rode o subagente `revisor-seguranca` no modo diff e relate o
  veredito. Achado sério se corrige antes do PR; o resto vira issue, combinado com o usuário.

## Consultório profissional
- Aplique a regra 1 do `AGENTS.md` às rotas `/practice` (DEC-170). Confira convite, 2FA e aceite
  próprio. Use a dona da sessão para autorizar o acesso a cada recurso do Consultório. Consultar
  registros da conta do paciente continua sujeito à autorização de leitura de `/therapist/patients`.
  Só ler e baixar os registros de sessão que a própria conta escreveu dispensa o convite (DEC-201).
