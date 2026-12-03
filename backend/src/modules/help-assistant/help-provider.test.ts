import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createOpenAiHelpProvider } from './help-provider.js';
import { HELP_GUIDE, HELP_PAGE_FINGERPRINT, HELP_REFERENCE_GUIDE } from './help-guide.js';

const completed = (text: string) => Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text }] }] });
describe('integração limitada ao guia', () => {
  it('envia somente a pergunta e o guia, com armazenamento desligado e limite de saída', async () => {
    const fetcher = vi.fn(async () => completed(JSON.stringify({ answer: 'Consulte a seção de vínculo.', sources: ['vinculo'] })));
    const provider = createOpenAiHelpProvider('chave-ficticia', 'modelo-ficticio', fetcher);
    expect(await provider('Como liberar uma área?')).toEqual({ sources: ['vinculo'], reason: 'sem-guia' });
    const [url, options] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/responses');
    const body = JSON.parse(options.body as string);
    expect(body.store).toBe(false);
    expect(body.max_output_tokens).toBe(300);
    expect(body.input).toEqual([{ role: 'user', content: 'Como liberar uma área?' }]);
    expect(body.tools).toBeUndefined();
    expect(body.previous_response_id).toBeUndefined();
    const schema = body.text.format.schema;
    expect(schema.required).toEqual(['sources', 'reason']);
    expect(schema.properties.sources.items.enum).toEqual(expect.arrayContaining(['o-que-e', 'entre-consultas', 'funcionalidades', 'exemplo-pensamento', 'exemplo-uso-ligar-registros']));
    expect(body.instructions).toContain('Catálogo de exemplos:');
    expect(body.instructions).not.toContain('A ligação aparece nos dois registros.');
    expect(body.instructions).toContain('Perguntas sobre como o aplicativo ajuda a organizar o acompanhamento para a terapia são dúvidas sobre o app.');
    expect(body.instructions).toContain('saudacao para cumprimentos e perguntas sobre a própria Faísquinha');
    expect(schema.properties.reason.enum).toEqual(['guia', 'sem-guia', 'clinico', 'fora-do-app', 'saudacao', 'agradecimento']);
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
    for (const section of HELP_REFERENCE_GUIDE) expect(page).toContain(`id="${section.id}"`);
    expect(new Set(HELP_GUIDE.map(({ id }) => id)).size).toBe(HELP_GUIDE.length);
  });
  it.each(['record-examples', 'feature-examples'])('mantém %s igual no site e nas respostas da Faísquinha', (catalog) => {
    const api = readFileSync(`src/modules/help-assistant/${catalog}.ts`, 'utf8').replace(/\r\n/g, '\n');
    const site = readFileSync(`../frontend/src/features/help-assistant/${catalog}.ts`, 'utf8').replace(/\r\n/g, '\n');
    expect(site).toBe(api);
  });
});
