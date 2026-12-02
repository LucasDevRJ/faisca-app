# Frontend — regras específicas

## Segurança
- A interface não é barreira de segurança: esconder um botão não substitui o 403 do backend.
- Autenticação via cookie httpOnly (`withCredentials` no Axios). Nunca guarde token em
  localStorage ou sessionStorage.
- O service worker guarda em cache apenas o shell do app; **nunca** respostas da API.

## Visual
- Cores, fontes e raios definidos como tokens no `@theme` do Tailwind v4; não use cores soltas.
- Base off-white quente (claro) / azul-petróleo escuro (dark); principal verde-sálvia;
  âmbar/pêssego só como destaque pontual.
- Notas 0–10 em uma única cor com intensidade variável. Nunca vermelho/verde.
- Títulos em Nunito, texto em Inter. Muito espaço, cantos arredondados, sombras leves.
- Sliders grandes com legendas nos extremos. Animações em três níveis, escolhidos em Conta (DEC-146):
  **Calmas** (padrão, sutis), **Vivas** (só com `data-motion="lively"` no `<html>`, dentro de
  `@media (prefers-reduced-motion: no-preference)`) e **Desligadas** (o "Menos movimento"). Só
  `transform` e `opacity`; nada de placar, sequência, confete ou movimento que se repita sem parar perto
  de texto. `prefers-reduced-motion` do sistema sempre vence.
- Contraste mínimo WCAG AA nos dois temas.
- Campos e opções usam `fieldClasses` e `choiceCardClasses` (`components/ui/field-styles.ts`) e o
  erro usa `FieldError`; a borda de campo é `border-field-border` (3:1), nunca a dos cartões (DEC-059).

## Passo a passo
- Tela nova ou alterada: siga a skill `nova-tela` (quem vê, aceite, dados, visual,
  acessibilidade, celular, testes e conferência no navegador).
- Comunidade (DEC-113): explique antes da entrada quem verá apelido e conteúdo, deixe explícito que
  publicações e comentários aguardam revisão humana e que o histórico anterior fica visível. A saída
  deve ser reversível por novo pedido; não exponha nome/e-mail da conta para outros pacientes.

## Tom
- Por padrão, textos acolhedores: "Conta como foi?" em vez de "Tarefa pendente";
  "Tudo bem, quer contar o que aconteceu?" para atividade não realizada.
- Quando a pessoa liga **Linguagem direta** em Conta (`useAccessibility().directLanguage`, DEC-076),
  os textos ficam literais e objetivos, sem expressões figuradas ("Avaliar atividade", "Registrar
  que não realizou", "O que você pensou naquele momento?"). Nos dois modos, nada de sequências,
  pontos, streaks ou mensagens que gerem culpa.
