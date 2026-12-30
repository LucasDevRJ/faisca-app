import { afterEach, describe, expect, it, vi } from 'vitest';

// Versões do aviso com a síntese com IA (DEC-158): uma sobre cada base da conversa com a equipe, e
// cada uma só libera o que o próprio texto mostra. O privacy.ts lê as chaves ao carregar, então cada
// caso carrega o módulo de novo com as chaves do ambiente trocadas.
type Flags = { ai?: boolean; help?: boolean; activityVideos?: boolean; actionVideos?: boolean; attachments?: boolean; journey?: boolean };

async function load(flags: Flags) {
  vi.resetModules();
  vi.stubEnv('AI_SYNTHESIS_ENABLED', flags.ai ? 'true' : 'false');
  vi.stubEnv('HELP_ASSISTANT_ENABLED', flags.help ? 'true' : 'false');
  vi.stubEnv('ACTIVITY_VIDEOS_ENABLED', flags.activityVideos ? 'true' : 'false');
  vi.stubEnv('ACTION_VIDEOS_ENABLED', flags.actionVideos ? 'true' : 'false');
  vi.stubEnv('RECORD_ATTACHMENTS_ENABLED', flags.attachments ? 'true' : 'false');
  vi.stubEnv('AI_JOURNEY_ENABLED', flags.journey ? 'true' : 'false');
  return import('./privacy.js');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('versão atual conforme as chaves', () => {
  it.each([
    [{}, '2026-12.2', '2026-12.40'],
    [{ actionVideos: true }, '2026-12.3', '2026-12.41'],
    [{ help: true }, '2026-12.4', '2026-12.42'],
    [{ ai: true }, '2026-12.1', '2026-12.43'],
    [{ ai: true, actionVideos: true }, '2026-12.5', '2026-12.44'],
    [{ ai: true, activityVideos: true }, '2026-12.6', '2026-12.45'],
    [{ ai: true, help: true }, '2026-12.6', '2026-12.45'],
  ] as const)('%o → vigente %s, galeria %s', async (flags, current, expected) => {
    const privacy = await load(flags);
    expect(privacy.PRIVACY_VERSION).toBe(current);
    expect(privacy.GALLERY_PRIVACY_VERSION).toBe(expected);
    expect(privacy.versionToRecord(expected)).toBe(expected);
    expect(privacy.privacyUpToDate(current)).toBe(true);
    expect(privacy.privacyAreas(current)).not.toHaveProperty('activityAttachmentMetadata');
    expect(privacy.privacyAreas(expected).activityAttachmentMetadata).toBe(true);
  });
});

describe('cada versão da síntese libera só o que o texto mostra', () => {
  it('2026-12.1 (sem vídeos): síntese e conversa com a equipe, sem nenhum vídeo', async () => {
    const { coversArea } = await load({ ai: true });
    expect(coversArea('2026-12.1', 'aiSynthesis')).toBe(true);
    expect(coversArea('2026-12.1', 'teamSupport')).toBe(true);
    expect(coversArea('2026-12.1', 'actionVideos')).toBe(false);
    expect(coversArea('2026-12.1', 'activityVideos')).toBe(false);
  });

  it('2026-12.5: síntese e vídeos da Ação, sem os vídeos das atividades', async () => {
    const { coversArea } = await load({ ai: true, actionVideos: true });
    expect(coversArea('2026-12.5', 'aiSynthesis')).toBe(true);
    expect(coversArea('2026-12.5', 'actionVideos')).toBe(true);
    expect(coversArea('2026-12.5', 'activityVideos')).toBe(false);
  });

  it('2026-12.6: tudo', async () => {
    const { coversArea } = await load({ ai: true, help: true });
    for (const area of ['aiSynthesis', 'teamSupport', 'actionVideos', 'activityVideos'] as const) {
      expect(coversArea('2026-12.6', area)).toBe(true);
    }
  });

  it('as versões sem a síntese nunca liberam a síntese', async () => {
    const { coversArea } = await load({ ai: true, help: true });
    for (const version of ['2026-12.2', '2026-12.3', '2026-12.4', '2026-11.16']) {
      expect(coversArea(version, 'aiSynthesis')).toBe(false);
    }
  });
});

describe('aceite com a síntese ligada', () => {
  it('grava a versão com a síntese que o app mostrou', async () => {
    const { versionToRecord } = await load({ ai: true, help: true });
    expect(versionToRecord('2026-12.6')).toBe('2026-12.6');
  });

  it('um app que ainda mostra o texto sem a síntese grava essa versão, sem liberar a síntese', async () => {
    const { versionToRecord, coversArea, privacyUpToDate } = await load({ ai: true, help: true });
    const recorded = versionToRecord('2026-12.4');
    expect(recorded).toBe('2026-12.4');
    expect(coversArea(recorded, 'aiSynthesis')).toBe(false);
    expect(privacyUpToDate(recorded)).toBe(false);
  });

  it('não aceita uma versão da síntese de outra combinação de chaves', async () => {
    const { versionToRecord } = await load({ ai: true, help: true });
    expect(() => versionToRecord('2026-12.1')).toThrow();
    expect(() => versionToRecord('2026-12.5')).toThrow();
  });

  it('com a síntese desligada, as versões dela não são aceitas', async () => {
    const { versionToRecord } = await load({ help: true });
    expect(() => versionToRecord('2026-12.6')).toThrow();
  });

  it('a lista de áreas só traz a síntese com ela ligada', async () => {
    expect((await load({ help: true })).privacyAreas('2026-12.4')).not.toHaveProperty('aiSynthesis');
    expect((await load({ ai: true, help: true })).privacyAreas('2026-12.6').aiSynthesis).toBe(true);
  });
});

// Síntese desligada depois de ligada, com os vídeos ligados (achado do revisor-regras): a 2026-12.1
// vem depois da 12.4 na lista, mas não cobre os vídeos. A faixa precisa aparecer, e o aceite da base
// junta os dois textos lidos, em vez de manter a 12.1 e deixar os vídeos fechados para sempre.
describe('variação da síntese já aceita, com a síntese desligada', () => {
  it('12.1 aceita e atual 12.4: não está em dia, e aceitar a 12.4 grava a 12.6', async () => {
    const { privacyUpToDate, versionToRecord, coversArea } = await load({ help: true });
    expect(privacyUpToDate('2026-12.1')).toBe(false);
    const recorded = versionToRecord('2026-12.4', '2026-12.1');
    expect(recorded).toBe('2026-12.6');
    expect(coversArea(recorded, 'activityVideos')).toBe(true);
    expect(privacyUpToDate(recorded)).toBe(true);
    expect(versionToRecord('2026-12.42', recorded)).toBe('2026-12.45');
    expect(privacyUpToDate('2026-12.45')).toBe(true);
  });

  it('12.1 aceita e atual 12.3: aceitar a 12.3 grava a 12.5, sem os vídeos das atividades', async () => {
    const { privacyUpToDate, versionToRecord, coversArea } = await load({ actionVideos: true });
    expect(privacyUpToDate('2026-12.1')).toBe(false);
    const recorded = versionToRecord('2026-12.3', '2026-12.1');
    expect(recorded).toBe('2026-12.5');
    expect(coversArea(recorded, 'actionVideos')).toBe(true);
    expect(coversArea(recorded, 'activityVideos')).toBe(false);
  });

  it('12.5 aceita e atual 12.4: grava a 12.6', async () => {
    const { versionToRecord } = await load({ help: true });
    expect(versionToRecord('2026-12.4', '2026-12.5')).toBe('2026-12.6');
  });

  it('variação com todos os vídeos continua em dia com qualquer base', async () => {
    const { privacyUpToDate } = await load({ help: true });
    expect(privacyUpToDate('2026-12.45')).toBe(true);
    expect((await load({})).privacyUpToDate('2026-12.43')).toBe(true);
  });

  it('nunca junta com uma versão de antes da conversa com a equipe', async () => {
    const { versionToRecord } = await load({ help: true });
    // 2026-11.16 é aceita (texto da ajuda com IA), mas não junta: vale a regra de sempre (a mais nova).
    expect(versionToRecord('2026-11.16', '2026-12.1')).toBe('2026-12.1');
  });

  it('sem variação da síntese no aceite, nada muda', async () => {
    const { versionToRecord } = await load({ help: true });
    expect(versionToRecord('2026-12.4', '2026-12.2')).toBe('2026-12.4');
    expect(versionToRecord('2026-12.4', null)).toBe('2026-12.4');
  });
});

describe('aviso de imagens e GIFs de Pensamentos e Tensão', () => {
  it.each([
    [{ attachments: true }, '2026-12.13', '2026-12.48', false, false, false],
    [{ attachments: true, actionVideos: true }, '2026-12.14', '2026-12.49', true, false, false],
    [{ attachments: true, help: true }, '2026-12.15', '2026-12.50', true, true, false],
    [{ attachments: true, ai: true }, '2026-12.16', '2026-12.51', false, false, true],
    [{ attachments: true, ai: true, actionVideos: true }, '2026-12.17', '2026-12.52', true, false, true],
    [{ attachments: true, ai: true, help: true }, '2026-12.18', '2026-12.53', true, true, true],
    [{ attachments: true, journey: true }, '2026-12.19', '2026-12.55', true, true, true],
  ] as const)('%o → vigente %s, galeria %s', async (flags, current, expected, action, activity, ai) => {
    const privacy = await load(flags);
    expect(privacy.PRIVACY_VERSION).toBe(current);
    expect(privacy.GALLERY_PRIVACY_VERSION).toBe(expected);
    expect(privacy.privacyUpToDate(current)).toBe(true);
    expect(privacy.privacyAreas(current)).not.toHaveProperty('activityAttachmentMetadata');
    expect(privacy.coversArea(expected, 'recordAttachments')).toBe(true);
    expect(privacy.coversArea(expected, 'activityAttachmentMetadata')).toBe(true);
    expect(privacy.coversArea('2026-12.19', 'activityAttachmentMetadata')).toBe(false);
    expect(privacy.coversArea(expected, 'actionVideos')).toBe(action);
    expect(privacy.coversArea(expected, 'activityVideos')).toBe(activity);
    expect(privacy.coversArea(expected, 'aiSynthesis')).toBe(ai);
    expect(privacy.coversArea('2026-12.10', 'recordAttachments')).toBe(false);
    expect(privacy.versionToRecord(expected)).toBe(expected);
  });
  it('combina apenas os aceites reais, inclusive o da jornada sem compartilhamento', async () => {
    const privacy = await load({ attachments: true });
    expect(privacy.versionToRecord('2026-12.13', '2026-12.6')).toBe('2026-12.18');
    expect(privacy.versionToRecord('2026-12.13', '2026-12.9')).toBe('2026-12.20');
    expect(privacy.coversArea('2026-12.20', 'aiJourneyShare')).toBe(false);
    expect(privacy.versionToRecord('2026-12.2', '2026-12.13')).toBe('2026-12.13');
    expect(privacy.versionToRecord('2026-12.48', '2026-12.9')).toBe('2026-12.54');
    expect(privacy.coversArea('2026-12.54', 'aiJourneyShare')).toBe(false);
  });
});
