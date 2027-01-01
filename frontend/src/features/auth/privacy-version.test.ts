import { afterEach, describe, expect, it, vi } from 'vitest';

// O resumo da faixa acompanha a versão que o app mostra (#351, DEC-207): ele não pode citar algo que o
// aviso daquela versão não diz.
// Todas desligadas por padrão, para o resultado não depender do .env de quem roda.
const ALL_OFF = {
  VITE_HELP_ASSISTANT_ENABLED: 'false',
  VITE_ACTIVITY_VIDEOS_ENABLED: 'false',
  VITE_ACTION_VIDEOS_ENABLED: 'false',
  VITE_AI_SYNTHESIS_ENABLED: 'false',
  VITE_AI_JOURNEY_ENABLED: 'false',
  VITE_RECORD_ATTACHMENTS_ENABLED: 'false',
};

async function load(flags: Partial<typeof ALL_OFF> = {}) {
  vi.resetModules();
  for (const [name, value] of Object.entries({ ...ALL_OFF, ...flags })) vi.stubEnv(name, value);
  return import('./privacy-version');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('o que mudou na versão do aviso', () => {
  it('sem imagens em Pensamentos e Tensão, fala só das atividades', async () => {
    const { PRIVACY_CHANGE, SHOWN_PRIVACY_VERSION } = await load();

    expect(SHOWN_PRIVACY_VERSION).toBe('2026-12.40');
    expect(PRIVACY_CHANGE.summary).toContain('fotos e GIFs das atividades');
    expect(PRIVACY_CHANGE.summary).not.toContain('Pensamentos');
  });

  it('com todas as áreas ligadas, como em produção, cita também Pensamentos e Tensão', async () => {
    const { PRIVACY_CHANGE, SHOWN_PRIVACY_VERSION } = await load({
      VITE_RECORD_ATTACHMENTS_ENABLED: 'true',
      VITE_AI_JOURNEY_ENABLED: 'true',
    });

    expect(SHOWN_PRIVACY_VERSION).toBe('2026-12.55');
    expect(PRIVACY_CHANGE.summary).toContain('fotos e GIFs das atividades');
    expect(PRIVACY_CHANGE.summary).toContain('Pensamentos e Tensão aceitam até dez imagens ou GIFs');
  });
});
