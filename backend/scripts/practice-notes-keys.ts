// Chaves dos registros de sessão do Consultório (DEC-193). Passo a passo no DEPLOY.
// Rode no seu terminal, fora da conversa com a IA: "gerar" mostra a chave na tela.
//
// npm run notes:keys -- gerar            cria uma chave e mostra o id dela
// npm run notes:keys -- id               pede uma chave (escondida) e mostra só o id, para conferir a cópia
// npm run notes:keys -- conferir         abre todos os registros do banco com a PRACTICE_NOTES_KEYS
// npm run notes:keys -- conferir-copia   igual, com a chave digitada: prova que a cópia guardada funciona
// npm run notes:keys -- trocar <id>      passa todos os registros para a chave nova, a primeira da lista
import { stdin, stdout } from 'node:process';
import { generateTextKey, isKeyRing, parseKeyRing, type KeyRing } from '../src/lib/encrypted-text.js';

function say(text: string, stream: NodeJS.WriteStream = stdout) {
  stream.write(`${text}\n`);
}

function fail(text: string): never {
  say(text, process.stderr);
  process.exit(1);
}

// Lê do terminal sem ecoar. Só aceita um terminal de verdade: uma chave passada por argumento ou por
// "echo" ficaria no histórico.
function askHidden(question: string): Promise<string> {
  if (!stdin.isTTY) fail('Rode num terminal de verdade, para a chave ficar escondida.');
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  stdin.resume();
  return new Promise((resolve) => {
    let value = '';
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\u0003') fail('\nCancelado.');
        if (char === '\r' || char === '\n') {
          stdin.off('data', onData);
          stdin.setRawMode(false);
          stdin.pause();
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else if (char >= ' ') value += char;
      }
    };
    stdin.on('data', onData);
  });
}

async function askKeys(): Promise<KeyRing> {
  // A cópia em papel tem espaços entre os grupos.
  const value = (await askHidden('Chave (não aparece enquanto você digita): ')).replace(/\s/g, '');
  if (!isKeyRing(value)) fail('Chave inválida: são 64 caracteres, de 0 a 9 e de a até f.');
  return parseKeyRing(value);
}

function generate() {
  // Redirecionada ou lida por uma IA, a saída levaria a chave para um arquivo ou uma conversa.
  if (!stdout.isTTY) fail('Rode numa janela de terminal sua: a chave aparece na tela e não pode ir para arquivo nem conversa.');
  const key = generateTextKey();
  say(`Chave nova, com id ${parseKeyRing(key).active.id}. Ela aparece só agora.\n`);
  say('Para a variável PRACTICE_NOTES_KEYS e para o cofre de senhas:');
  say(`${key}\n`);
  say('Para o papel, junto com o id:');
  say(`${key.match(/.{8}/g)!.join(' ')}\n`);
  say('Confira as duas cópias com "npm run notes:keys -- id": o id precisa ser o mesmo.');
}

const summary = (counts: Record<string, number>) =>
  Object.entries(counts).map(([keyId, count]) => `${count} com a chave ${keyId}`).join(', ');

function reportFailures({ missingKeys, unreadable }: { missingKeys: Record<string, number>; unreadable: { noteId: string; version: number }[] }) {
  if (Object.keys(missingKeys).length > 0) say(`Falta a chave de: ${summary(missingKeys)}.`, process.stderr);
  for (const { noteId, version } of unreadable) say(`Não abriu: registro ${noteId}, versão ${version}.`, process.stderr);
  if (Object.keys(missingKeys).length > 0 || unreadable.length > 0) process.exitCode = 1;
}

// Sem a DATABASE_URL na janela, vale a do .env. Diz em que banco está, sem usuário nem senha, antes de
// pedir qualquer chave.
async function showDatabase() {
  const { env } = await import('../src/config/env.js');
  const { host, pathname } = new URL(env.DATABASE_URL);
  say(`Banco: ${host}${pathname}`);
}

// O banco só é carregado aqui: "gerar" e "id" funcionam sem .env.
async function withDatabase(run: (keys: typeof import('../src/modules/practice/practice-notes-keys.js')) => Promise<void>) {
  const { prisma } = await import('../src/lib/prisma.js');
  try {
    await run(await import('../src/modules/practice/practice-notes-keys.js'));
  } finally {
    await prisma.$disconnect();
  }
}

async function configuredKeys(): Promise<KeyRing> {
  const { noteKeyRing } = await import('../src/modules/practice/practice-notes-crypto.js');
  return noteKeyRing() ?? fail('Falta a variável PRACTICE_NOTES_KEYS.');
}

async function check(ring: KeyRing) {
  await withDatabase(async ({ checkPracticeNotes }) => {
    const result = await checkPracticeNotes(ring);
    if (result.total === 0) return say('Nenhum registro de sessão no banco: ainda não há o que conferir.');
    say(`Registros abertos: ${summary(result.opened) || 'nenhum'}. Total no banco: ${result.total}.`);
    reportFailures(result);
  });
}

async function rotate(newKeyId: string) {
  const ring = await configuredKeys();
  await withDatabase(async ({ reencryptPracticeNotes }) => {
    const result = await reencryptPracticeNotes(ring, newKeyId);
    say(`Passados para a chave ${ring.active.id}: ${result.updated}. Total no banco: ${result.total}.`);
    if (result.changed > 0) {
      say(`${result.changed} mudaram durante a troca. Rode de novo.`, process.stderr);
      process.exitCode = 1;
    }
    reportFailures(result);
  });
}

// O erro do Prisma traz trechos do código e pode repetir valores: mostra só o código dele.
function explain(error: unknown): string {
  if (error instanceof Error && 'code' in error) {
    return `Não deu certo (${String(error.code)}). Confira a DATABASE_URL e se o banco está no ar.`;
  }
  return error instanceof Error ? error.message : 'Não deu certo.';
}

// Só "trocar" recebe algo na linha: o id da chave nova, que não é segredo.
const [command, ...args] = process.argv.slice(2);
const newKeyId = command === 'trocar' ? args.shift()?.toLowerCase() : undefined;
if (args.length > 0 || (newKeyId && !/^[0-9a-f]{8}$/.test(newKeyId))) {
  fail('A chave nunca vai na linha do comando. Se você escreveu uma, ela ficou no histórico do terminal: gere outra.');
}

try {
  switch (command) {
    case 'gerar': generate(); break;
    case 'id': say(`Id da chave: ${(await askKeys()).active.id}`); break;
    case 'conferir': await showDatabase(); await check(await configuredKeys()); break;
    case 'conferir-copia': await showDatabase(); await check(await askKeys()); break;
    case 'trocar':
      if (!newKeyId) fail('Diga o id da chave nova: npm run notes:keys -- trocar <id>');
      await showDatabase();
      await rotate(newKeyId);
      break;
    default: fail('Use: npm run notes:keys -- gerar | id | conferir | conferir-copia | trocar <id>');
  }
} catch (error) {
  fail(explain(error));
}
