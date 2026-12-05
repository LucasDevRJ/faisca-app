// Avaliação local das intenções da Faísquinha (DEC-162), com frases novas e fictícias que nunca entram
// nas instruções da IA (HELP_INTENT_EVAL). Chama a OpenAI de verdade, com a chave e o modelo da ajuda,
// uma vez por frase, e mostra onde a escolha da IA diferiu da esperada. Não usa o banco.
//
// Uso (dentro de backend/):
//   npm run help:eval
import { env } from '../src/config/env.js';
import { HELP_INTENT_EVAL } from '../src/modules/help-assistant/help-intents.js';
import { createOpenAiHelpProvider } from '../src/modules/help-assistant/help-provider.js';
import { helpAnswerSchema } from '../src/modules/help-assistant/help-assistant.schema.js';

async function main() {
  const key = env.OPENAI_API_KEY;
  if (!key || key.startsWith('CHANGE_ME') || !env.HELP_ASSISTANT_MODEL) {
    process.stderr.write('Avaliação: faltam OPENAI_API_KEY ou HELP_ASSISTANT_MODEL no .env do backend.\n');
    process.exit(1);
  }
  const provider = createOpenAiHelpProvider(key, env.HELP_ASSISTANT_MODEL);
  // Um trecho opcional depois de "--" roda só as frases que o contêm: npm run help:eval -- "edito"
  const filter = process.argv[2]?.toLowerCase();
  const cases = filter ? HELP_INTENT_EVAL.filter((item) => item.message.toLowerCase().includes(filter)) : HELP_INTENT_EVAL;
  let hits = 0;
  for (const expected of cases) {
    let line: string;
    const started = Date.now();
    try {
      const got = helpAnswerSchema.parse(await provider(expected.message));
      const problems = [
        got.reason !== expected.reason && `motivo ${got.reason} (esperado ${expected.reason})`,
        got.social !== expected.social && `abertura ${got.social} (esperada ${expected.social})`,
        expected.reason === 'fora-do-app' && got.topic !== expected.topic && `tema ${got.topic} (esperado ${expected.topic})`,
        expected.reason === 'guia' &&
          expected.sources?.some((id) => !got.sources.includes(id)) &&
          `fontes ${JSON.stringify(got.sources)} (esperada ${JSON.stringify(expected.sources)})`,
      ].filter(Boolean);
      if (!problems.length) hits++;
      line = problems.length ? `ERRO  ${problems.join('; ')}` : `ok    ${got.reason}/${got.social}${got.sources.length ? ` ${got.sources.join(',')}` : ''}`;
    } catch {
      // O provedor esconde o erro (pode conter a pergunta); o tempo diz se foi o limite de 20 s.
      line = `FALHA o provedor não respondeu (${((Date.now() - started) / 1000).toFixed(1)} s)`;
    }
    process.stdout.write(`${line}  ←  "${expected.message}"\n`);
  }
  process.stdout.write(`\nAcertos: ${hits} de ${cases.length} (modelo ${env.HELP_ASSISTANT_MODEL}).\n`);
}

void main();
