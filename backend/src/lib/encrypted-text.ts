import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

// Texto cifrado no banco (DEC-193), com AES-256-GCM. O primeiro uso são os registros de sessão do
// Consultório. Este arquivo não lê o ambiente: quem chama entrega o chaveiro.
//
// Chaveiro: uma ou mais chaves de 32 bytes em hexadecimal, separadas por vírgula. A primeira cifra e
// todas decifram, então dá para trocar de chave sem perder o que já foi gravado. O id guardado em cada
// texto é calculado a partir da própria chave: ninguém numera chaves à mão, e dá para conferir a cópia
// em papel comparando o id, sem mostrar a chave.
//
// Formato guardado: "v1.<id da chave>.<iv>.<tag>.<texto cifrado>", com as três últimas em base64url.
//
// ATENÇÃO: mudar a derivação, o formato ou a ordem do contexto deixa ilegível tudo o que já está no
// banco. O teste do vetor fixo existe para acusar isso. Uma mudança de verdade é um "v2" ao lado do v1.

const VERSION = 'v1';
const KEY_PATTERN = /^[0-9a-f]{64}$/i;
const IV_BYTES = 12;
const TAG_BYTES = 16;

type TextKey = { id: string; master: Buffer };
export type KeyRing = { active: TextKey; byId: ReadonlyMap<string, TextKey> };

// Falta no chaveiro a chave deste texto: é configuração errada, e o texto continua inteiro no banco.
export class UnknownTextKeyError extends Error {
  constructor(readonly keyId: string) {
    super('A chave deste texto não está configurada');
    this.name = 'UnknownTextKeyError';
  }
}

// O texto foi alterado, saiu do lugar ou está corrompido.
export class UnreadableTextError extends Error {
  constructor() {
    super('O texto cifrado não abriu');
    this.name = 'UnreadableTextError';
  }
}

function derive(master: Buffer, info: string, length: number): Buffer {
  return Buffer.from(hkdfSync('sha256', master, 'faisca-texto-cifrado', info, length));
}

// Os erros nunca repetem a chave: a mensagem pode ir para o log ou para o terminal.
export function parseKeyRing(value: string): KeyRing {
  const keys = value.split(',').map((item) => {
    const hex = item.trim();
    if (!KEY_PATTERN.test(hex)) throw new Error('Cada chave precisa ter 64 caracteres hexadecimais');
    const master = Buffer.from(hex, 'hex');
    return { id: derive(master, 'id-da-chave', 4).toString('hex'), master };
  });
  const byId = new Map(keys.map((key) => [key.id, key]));
  if (byId.size !== keys.length) throw new Error('A mesma chave aparece duas vezes');
  return { active: keys[0]!, byId };
}

export function isKeyRing(value: string): boolean {
  try {
    parseKeyRing(value);
    return true;
  } catch {
    return false;
  }
}

export function generateTextKey(): string {
  return randomBytes(32).toString('hex');
}

// O contexto diz a que linha do banco o texto pertence e entra como dado associado (AAD): um texto
// copiado para outra linha não abre. As partes são ids, números e códigos, nunca texto livre. Um UUID pode
// chegar em maiúsculas pela URL e voltar em minúsculas do banco, por isso tudo vai em minúsculas.
function associatedData(purpose: string, keyId: string, context: readonly string[]): Buffer {
  const parts = [VERSION, keyId, purpose, ...context];
  if (parts.some((part) => !/^[\w-]+$/.test(part))) throw new Error('Contexto inválido para o texto cifrado');
  return Buffer.from(parts.join('|').toLowerCase(), 'utf8');
}

export function encryptText(ring: KeyRing, purpose: string, context: readonly string[], text: string): string {
  const { id, master } = ring.active;
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', derive(master, `texto:${purpose}`, 32), iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(associatedData(purpose, id, context));
  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return [VERSION, id, ...[iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url'))].join('.');
}

// Só diz qual chave cifrou o texto; não abre nada.
export function textKeyId(stored: string): string {
  return stored.split('.')[1] ?? '';
}

export function decryptText(ring: KeyRing, purpose: string, context: readonly string[], stored: string): string {
  const [version, keyId, ...encoded] = stored.split('.');
  if (version !== VERSION || !keyId || encoded.length !== 3) throw new UnreadableTextError();
  const key = ring.byId.get(keyId);
  if (!key) throw new UnknownTextKeyError(keyId);
  const [iv, tag, ciphertext] = encoded.map((part) => Buffer.from(part, 'base64url')) as [Buffer, Buffer, Buffer];
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new UnreadableTextError();
  const decipher = createDecipheriv('aes-256-gcm', derive(key.master, `texto:${purpose}`, 32), iv, { authTagLength: TAG_BYTES });
  decipher.setAAD(associatedData(purpose, keyId, context));
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new UnreadableTextError();
  }
}
