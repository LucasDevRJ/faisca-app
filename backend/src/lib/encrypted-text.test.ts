import { describe, expect, it } from 'vitest';
import {
  decryptText, encryptText, generateTextKey, isKeyRing, parseKeyRing, UnknownTextKeyError, UnreadableTextError,
} from './encrypted-text.js';

// Chaves, ids e textos fictícios (regra 5).
const KEY_A = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
const KEY_B = 'ff0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
const PURPOSE = 'registro-de-teste';
const RECORD = '11111111-1111-4111-8111-111111111111';
const OTHER_RECORD = '22222222-2222-4222-8222-222222222222';
const CONTEXT = [RECORD, '7'];
const TEXT = 'Texto fictício: ação, coração e 🌱\nsegunda linha';
const ring = parseKeyRing(KEY_A);

describe('texto cifrado (DEC-193)', () => {
  it('devolve o mesmo texto, com acento, emoji e quebra de linha, e nunca guarda o texto aberto', () => {
    const stored = encryptText(ring, PURPOSE, CONTEXT, TEXT);
    expect(stored).toMatch(/^v1\.[0-9a-f]{8}\.[\w-]{16}\.[\w-]{22}\.[\w-]+$/);
    expect(stored).not.toContain('fictício');
    expect(Buffer.from(stored.split('.')[4]!, 'base64url').toString('utf8')).not.toContain('Texto');
    expect(decryptText(ring, PURPOSE, CONTEXT, stored)).toBe(TEXT);
  });

  it('o mesmo texto cifrado duas vezes sai diferente', () => {
    const [first, second] = [encryptText(ring, PURPOSE, CONTEXT, TEXT), encryptText(ring, PURPOSE, CONTEXT, TEXT)];
    expect(first).not.toBe(second);
    expect(first.split('.')[2]).not.toBe(second.split('.')[2]);
  });

  // Se este teste falhar, o que já está no banco deixou de abrir. Não atualize o vetor: desfaça a
  // mudança, ou crie um formato v2 que continue lendo o v1.
  it('continua abrindo um texto gravado antes (vetor fixo)', () => {
    const stored = 'v1.536fc9ca.0_fZyDipYifhOvk1.Ps25OgOMSLvlCTQuQNdYjA.tT2FUAGwxlf_rCkbH_YtIc1A4EunbAKJF02MlN9w8gkN5iwqOOpExMbedjpMSFGl2kZM46LAww';
    expect(ring.active.id).toBe('536fc9ca');
    expect(decryptText(ring, PURPOSE, CONTEXT, stored)).toBe(TEXT);
  });

  it('não abre se qualquer parte guardada for alterada', () => {
    const parts = encryptText(ring, PURPOSE, CONTEXT, TEXT).split('.');
    for (const index of [2, 3, 4]) {
      const changed = [...parts];
      const bytes = Buffer.from(changed[index]!, 'base64url');
      bytes[0]! ^= 1;
      changed[index] = bytes.toString('base64url');
      expect(() => decryptText(ring, PURPOSE, CONTEXT, changed.join('.')), `parte ${index}`).toThrow(UnreadableTextError);
    }
    const shortTag = [...parts];
    shortTag[3] = Buffer.from(shortTag[3]!, 'base64url').subarray(0, 4).toString('base64url');
    for (const stored of [shortTag.join('.'), ['v2', ...parts.slice(1)].join('.'), parts.slice(0, 4).join('.'), `${parts.join('.')}.x`, 'texto aberto', '']) {
      expect(() => decryptText(ring, PURPOSE, CONTEXT, stored), stored.slice(0, 20)).toThrow(UnreadableTextError);
    }
  });

  it('não abre em outro registro, em outra versão nem para outra finalidade', () => {
    const stored = encryptText(ring, PURPOSE, CONTEXT, TEXT);
    expect(() => decryptText(ring, PURPOSE, [OTHER_RECORD, '7'], stored)).toThrow(UnreadableTextError);
    expect(() => decryptText(ring, PURPOSE, [RECORD, '8'], stored)).toThrow(UnreadableTextError);
    expect(() => decryptText(ring, PURPOSE, [RECORD], stored)).toThrow(UnreadableTextError);
    expect(() => decryptText(ring, 'outra-finalidade', CONTEXT, stored)).toThrow(UnreadableTextError);
  });

  it('um id em maiúsculas é o mesmo registro', () => {
    const id = 'abcdefab-cdef-4abc-8def-abcdefabcdef';
    const stored = encryptText(ring, PURPOSE, [id.toUpperCase()], TEXT);
    expect(decryptText(ring, PURPOSE, [id], stored)).toBe(TEXT);
  });

  it('recusa um contexto com texto livre, que poderia imitar o de outro registro', () => {
    for (const part of ['a|b', 'com espaço', '']) {
      expect(() => encryptText(ring, PURPOSE, [part], TEXT)).toThrow('Contexto inválido');
    }
  });
});

describe('chaveiro (DEC-193)', () => {
  it('a primeira chave cifra e as outras continuam abrindo o que cifraram', () => {
    const old = encryptText(ring, PURPOSE, CONTEXT, TEXT);
    const rotated = parseKeyRing(`${KEY_B}, ${KEY_A}`);
    expect(decryptText(rotated, PURPOSE, CONTEXT, old)).toBe(TEXT);
    const recent = encryptText(rotated, PURPOSE, CONTEXT, TEXT);
    expect(recent.split('.')[1]).toBe(parseKeyRing(KEY_B).active.id);
    expect(recent.split('.')[1]).not.toBe(old.split('.')[1]);
    expect(decryptText(parseKeyRing(KEY_B), PURPOSE, CONTEXT, recent)).toBe(TEXT);
  });

  it('sem a chave certa, avisa qual id falta e não mostra a chave nem o texto', () => {
    const stored = encryptText(ring, PURPOSE, CONTEXT, TEXT);
    try {
      decryptText(parseKeyRing(KEY_B), PURPOSE, CONTEXT, stored);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(UnknownTextKeyError);
      expect((error as UnknownTextKeyError).keyId).toBe(ring.active.id);
      expect(String(error)).not.toContain(KEY_A.slice(0, 12));
      expect(String(error)).not.toContain('Texto fictício');
    }
  });

  it('trocar o id guardado pelo de outra chave do chaveiro também não abre', () => {
    const both = parseKeyRing(`${KEY_A},${KEY_B}`);
    const parts = encryptText(both, PURPOSE, CONTEXT, TEXT).split('.');
    parts[1] = parseKeyRing(KEY_B).active.id;
    expect(() => decryptText(both, PURPOSE, CONTEXT, parts.join('.'))).toThrow(UnreadableTextError);
  });

  it('o id é sempre o mesmo para a mesma chave, em maiúsculas ou não', () => {
    expect(parseKeyRing(KEY_B.toUpperCase()).active.id).toBe(parseKeyRing(KEY_B).active.id);
    expect(KEY_A).not.toContain(ring.active.id);
  });

  it('gera chaves válidas e diferentes', () => {
    const [first, second] = [generateTextKey(), generateTextKey()];
    expect(isKeyRing(`${first},${second}`)).toBe(true);
    expect(first).not.toBe(second);
  });

  it('recusa chave curta, longa, fora do formato, vazia ou repetida, sem repetir o valor no erro', () => {
    for (const value of ['', KEY_A.slice(1), `${KEY_A}0`, `${KEY_A},`, `${KEY_A},${KEY_A}`, `${KEY_A},${KEY_A.toUpperCase()}`, KEY_A.replace('0', 'g')]) {
      expect(isKeyRing(value), value.slice(-6)).toBe(false);
    }
    expect(() => parseKeyRing(KEY_A.slice(1))).toThrow(/^((?!0001|0203).)*$/);
  });
});
