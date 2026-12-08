import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env.js';
import { createOpenAiHelpProvider } from './help-provider.js';
import { activeHelpGuide, HELP_AI_SYNTHESIS_SECTION, HELP_GUIDE, HELP_PAGE_FINGERPRINT, HELP_REFERENCE_GUIDE } from './help-guide.js';
import { HELP_OFF_TOPICS, HELP_REASONS, HELP_SOCIAL, helpAnswerSchema } from './help-assistant.schema.js';
import { HELP_INTENT_EVAL, HELP_INTENT_EXAMPLES } from './help-intents.js';

const completed = (text: string) => Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text }] }] });
describe('integração limitada ao guia', () => {
  it('envia somente a pergunta e o guia, com armazenamento desligado e limite de saída', async () => {
    const fetcher = vi.fn(async () => completed(JSON.stringify({ answer: 'Consulte a seção de vínculo.', sources: ['vinculo'] })));
    const provider = createOpenAiHelpProvider('chave-ficticia', 'modelo-ficticio', fetcher);
    expect(await provider('Como liberar uma área?')).toEqual({ sources: ['vinculo'], reason: 'sem-guia', social: 'nenhum', topic: 'geral' });
    const [url, options] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/responses');
    const body = JSON.parse(options.body as string);
    expect(body.store).toBe(false);
    expect(body.max_output_tokens).toBe(1000);
    expect(body.input).toEqual([{ role: 'user', content: 'Como liberar uma área?' }]);
    expect(body.tools).toBeUndefined();
    expect(body.previous_response_id).toBeUndefined();
    const schema = body.text.format.schema;
    expect(schema.required).toEqual(['sources', 'reason', 'social', 'topic']);
    expect(schema.properties.social.enum).toEqual(['nenhum', 'saudacao', 'agradecimento']);
    expect(schema.properties.topic.enum).toEqual(['outro-app', 'tarefa', 'geral']);
    expect(body.instructions).toContain('Exemplos de classificação, com mensagens fictícias:');
    expect(body.instructions).toContain('Oi! Como ligo dois registros?');
    expect(body.instructions).toContain('Desabafos e relatos de como a pessoa está se sentindo são clinico');
    // As frases de avaliação nunca entram nas instruções: senão a avaliação mede o que já foi visto.
    for (const { message } of HELP_INTENT_EVAL) expect(body.instructions).not.toContain(message);
    expect(schema.properties.sources.items.enum).toEqual(expect.arrayContaining(['o-que-e', 'entre-consultas', 'funcionalidades', 'exemplo-pensamento', 'exemplo-uso-ligar-registros']));
    expect(body.instructions).toContain('Catálogo de exemplos:');
    expect(body.instructions).not.toContain('A ligação aparece nos dois registros.');
    expect(body.instructions).toContain('Perguntas sobre como o aplicativo ajuda a organizar o acompanhamento para a terapia são dúvidas sobre o app.');
    expect(body.instructions).toContain('saudacao para cumprimentos e perguntas sobre a própria Faísquinha');
    expect(schema.properties.reason.enum).toEqual(['guia', 'ambigua', 'sem-guia', 'clinico', 'fora-do-app', 'saudacao', 'agradecimento']);
  });
  it('mantém os exemplos de intenção coerentes com o guia e separados da avaliação (DEC-162)', () => {
    const ids = new Set(HELP_GUIDE.map(({ id }) => id));
    const all = [...HELP_INTENT_EXAMPLES, ...HELP_INTENT_EVAL];
    for (const intent of all) {
      expect(helpAnswerSchema.parse({ sources: intent.sources ?? [], reason: intent.reason, social: intent.social, topic: intent.topic })).toBeTruthy();
      for (const id of intent.sources ?? []) expect(ids).toContain(id);
      expect(intent.topic === undefined).toBe(intent.reason !== 'fora-do-app');
      if (intent.reason === 'guia') expect(intent.sources?.length).toBeGreaterThan(0);
      // Só cumprimento ou só agradecimento já é o motivo: a abertura fica para as intenções combinadas.
      if (intent.reason === 'saudacao' || intent.reason === 'agradecimento') expect(intent.social).toBe('nenhum');
    }
    const examples = new Set(HELP_INTENT_EXAMPLES.map(({ message }) => message.toLowerCase()));
    expect(HELP_INTENT_EVAL.filter(({ message }) => examples.has(message.toLowerCase()))).toEqual([]);
    // Cada motivo, abertura e tema aparece nos exemplos, para a IA ver todos os casos.
    for (const reason of HELP_REASONS) expect(HELP_INTENT_EXAMPLES.some((e) => e.reason === reason)).toBe(true);
    for (const social of HELP_SOCIAL) expect(HELP_INTENT_EXAMPLES.some((e) => e.social === social)).toBe(true);
    for (const topic of HELP_OFF_TOPICS) expect(HELP_INTENT_EXAMPLES.some((e) => e.topic === topic)).toBe(true);
  });
  it.each([
    new Response('detalhes privados', { status: 429 }),
    completed('resposta inválida'),
    Response.json({ status: 'incomplete' }),
    completed(JSON.stringify({ sources: [], reason: 'texto livre' })),
  ])('normaliza erro do provedor sem devolver conteúdo privado', async (response) => {
    const provider = createOpenAiHelpProvider('chave-ficticia', 'modelo-ficticio', async () => response);
    await expect(provider('Pergunta fictícia')).rejects.toMatchObject({
      code: 'HELP_UNAVAILABLE', statusCode: 503,
      message: 'Não consegui consultar o guia agora. Tente de novo daqui a pouco ou abra o guia Como funciona.',
    });
  });
  it('todas as fontes levam a seções existentes do guia público', () => {
    const page = readFileSync('../frontend/src/pages/how-it-works-page.tsx', 'utf8');
    expect(createHash('sha256').update(page.replace(/\r\n/g, '\n')).digest('hex')).toBe(HELP_PAGE_FINGERPRINT);
    for (const section of [...HELP_REFERENCE_GUIDE, HELP_AI_SYNTHESIS_SECTION]) {
      expect(page).toContain(`id="${section.id}"`);
    }
    expect(new Set(activeHelpGuide(true).map(({ id }) => id)).size).toBe(HELP_GUIDE.length + 1);
  });

  it('seção da síntese com IA só entra no guia da Faísquinha com AI_SYNTHESIS_ENABLED ligada (DEC-166)', async () => {
    const previous = env.AI_SYNTHESIS_ENABLED;
    try {
      env.AI_SYNTHESIS_ENABLED = 'false';
      const offFetcher = vi.fn(async () => completed(JSON.stringify({ sources: [], reason: 'sem-guia', social: 'nenhum', topic: 'geral' })));
      await createOpenAiHelpProvider('chave-ficticia', 'modelo-ficticio', offFetcher)('Como funciona a síntese?');
      const offBody = JSON.parse((offFetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
      expect(offBody.text.format.schema.properties.sources.items.enum).not.toContain('sintese-ia');
      expect(offBody.instructions).not.toContain('"id":"sintese-ia"');

      env.AI_SYNTHESIS_ENABLED = 'true';
      const onFetcher = vi.fn(async () => completed(JSON.stringify({ sources: ['sintese-ia'], reason: 'guia', social: 'nenhum', topic: 'geral' })));
      await createOpenAiHelpProvider('chave-ficticia', 'modelo-ficticio', onFetcher)('Como funciona a síntese?');
      const onBody = JSON.parse((onFetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
      expect(onBody.text.format.schema.properties.sources.items.enum).toContain('sintese-ia');
      expect(onBody.instructions).toContain('"id":"sintese-ia"');
    } finally {
      env.AI_SYNTHESIS_ENABLED = previous;
    }
  });
  it.each(['record-examples', 'feature-examples'])('mantém %s igual no site e nas respostas da Faísquinha', (catalog) => {
    const api = readFileSync(`src/modules/help-assistant/${catalog}.ts`, 'utf8').replace(/\r\n/g, '\n');
    const site = readFileSync(`../frontend/src/features/help-assistant/${catalog}.ts`, 'utf8').replace(/\r\n/g, '\n');
    expect(site).toBe(api);
  });
});
