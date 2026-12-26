import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

// Valores fictícios, só para validar o formato.
const valid = {
  FRONTEND_URL: 'http://localhost:5173',
  DATABASE_URL: 'postgresql://faisca_app:ficticia@localhost:5434/faisca',
  JWT_SECRET: 'segredo-ficticio-com-mais-de-32-caracteres',
  LINK_CODE_SECRET: 'outro-segredo-ficticio-com-mais-de-32-caracteres',
  RESEND_API_KEY: 're_ficticia',
  EMAIL_FROM: 'Faísca <onboarding@resend.dev>',
};

describe('parseEnv', () => {
  it('aceita uma configuração válida', () => {
    expect(parseEnv(valid).EMAIL_FROM).toBe('Faísca <onboarding@resend.dev>');
    expect(parseEnv(valid).ANNOUNCEMENT_EMAIL_RELEASES).toBe('');
  });

  it('recusa o JWT_SECRET de exemplo do .env.example', () => {
    expect(() => parseEnv({ ...valid, JWT_SECRET: 'CHANGE_ME_gere_com_openssl_rand_base64_48' })).toThrow(
      'JWT_SECRET',
    );
  });

  it('recusa o LINK_CODE_SECRET de exemplo e o curto demais', () => {
    expect(() => parseEnv({ ...valid, LINK_CODE_SECRET: 'CHANGE_ME_gere_com_openssl_rand_base64_48' })).toThrow(
      'LINK_CODE_SECRET',
    );
    expect(() => parseEnv({ ...valid, LINK_CODE_SECRET: 'curto' })).toThrow('LINK_CODE_SECRET');
  });

  it('recusa o remetente de exemplo (seu-dominio.com)', () => {
    expect(() => parseEnv({ ...valid, EMAIL_FROM: 'Faísca <nao-responda@seu-dominio.com>' })).toThrow(
      'EMAIL_FROM',
    );
  });

  it('a mensagem de erro cita só o nome da variável, nunca o valor', () => {
    expect(() => parseEnv({ ...valid, JWT_SECRET: 'CHANGE_ME_valor_que_nao_pode_vazar_no_log' })).toThrow(
      /^((?!valor_que_nao_pode_vazar).)*$/,
    );
  });

  it('ignora VAPID quando todas estão vazias ou com o placeholder do .env.example', () => {
    const parsed = parseEnv({
      ...valid,
      VAPID_PUBLIC_KEY: 'CHANGE_ME',
      VAPID_PRIVATE_KEY: 'CHANGE_ME',
      VAPID_SUBJECT: 'mailto:contato@seu-dominio.com',
    });
    expect(parsed.VAPID_PUBLIC_KEY).toBeUndefined();
    expect(parsed.VAPID_PRIVATE_KEY).toBeUndefined();
    expect(parsed.VAPID_SUBJECT).toBeUndefined();
  });

  it('chaves dos registros de sessão: vazia ou de exemplo desliga; inválida impede a subida sem mostrar o valor (DEC-193)', () => {
    const [first, second] = ['a1'.repeat(32), 'b2'.repeat(32)];
    for (const value of [undefined, '', 'CHANGE_ME_gere_com_npm_run_notes_keys']) {
      expect(parseEnv({ ...valid, PRACTICE_NOTES_KEYS: value }).PRACTICE_NOTES_KEYS).toBeUndefined();
    }
    expect(parseEnv(valid).PRACTICE_NOTES_EMAILS).toBe('');
    expect(parseEnv({ ...valid, PRACTICE_NOTES_KEYS: `${second},${first}` }).PRACTICE_NOTES_KEYS).toBe(`${second},${first}`);
    // Chave cortada, com letra fora do hexadecimal, vírgula sobrando ou repetida.
    for (const value of [first.slice(1), `${first.slice(1)}z`, `${first},`, `${first},${first}`]) {
      expect(() => parseEnv({ ...valid, PRACTICE_NOTES_KEYS: value })).toThrow('PRACTICE_NOTES_KEYS');
      expect(() => parseEnv({ ...valid, PRACTICE_NOTES_KEYS: value })).toThrow(/^((?!a1a1a1).)*$/s);
    }
  });

  it('recusa VAPID configurado pela metade', () => {
    expect(() =>
      parseEnv({
        ...valid,
        VAPID_PUBLIC_KEY: 'B' + 'a'.repeat(86),
        VAPID_PRIVATE_KEY: 'CHANGE_ME',
        VAPID_SUBJECT: 'mailto:contato@minhafaisca.com.br',
      }),
    ).toThrow('VAPID_PRIVATE_KEY');
  });
});
