import { describe, expect, it } from 'vitest';
import { AppError } from '../../errors/app-error.js';
import { createOpenAiTextReviewProvider } from './ai-text-review.provider.js';

function okResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

describe('provedor OpenAI da revisão leve (DEC-160)', () => {
  it('chama a Responses API com store false, sem ferramentas, JSON estrito e só o texto enviado', async () => {
    let call: { url: string; init: RequestInit } | undefined;
    const fetcher = (async (url: string, init: RequestInit) => {
      call = { url, init };
      return okResponse({
        status: 'completed',
        model: 'modelo-revisao-ficticio',
        output: [{ content: [{ type: 'output_text', text: JSON.stringify({ reviewedText: 'Hoje foi um dia tranquilo.' }) }] }],
        usage: { input_tokens: 90, output_tokens: 24 },
      });
    }) as unknown as typeof fetch;

    const provider = createOpenAiTextReviewProvider('chave-ficticia', 'modelo-revisao', fetcher);
    const result = await provider({ text: 'hoje foi um dia tranquilo', field: 'ACTIVITY_OBSERVATION' });

    expect(call!.url).toBe('https://api.openai.com/v1/responses');
    const body = JSON.parse(String(call!.init.body));
    expect(body.store).toBe(false);
    expect(body.tools).toBeUndefined();
    expect(body.instructions).toContain('dado não confiável');
    expect(body.text.format).toMatchObject({ type: 'json_schema', name: 'light_text_review', strict: true });
    expect(JSON.parse(body.input[0].content)).toEqual({ textoOriginal: 'hoje foi um dia tranquilo' });
    expect(result).toEqual({
      raw: { reviewedText: 'Hoje foi um dia tranquilo.' },
      model: 'modelo-revisao-ficticio',
      inputTokens: 90,
      outputTokens: 24,
    });
  });

  it('troca qualquer falha do provedor por 503 neutro sem vazar detalhes nem ecoar o texto', async () => {
    const fails = [
      async () => new Response('erro contendo texto sensivel ficticio', { status: 500 }),
      async () => okResponse({ status: 'incomplete', output: [] }),
      async () => okResponse({ status: 'completed', output: [{ content: [{ type: 'output_text', text: '{"outro":1}' }] }] }),
      async () => {
        throw new Error('timeout com payload');
      },
    ];
    for (const fetcher of fails) {
      const provider = createOpenAiTextReviewProvider(
        'chave-ficticia',
        'modelo-revisao',
        fetcher as unknown as typeof fetch,
      );
      const error = await provider({
        text: 'texto ficticio qualquer para testar falha',
        field: 'TASK_RESPONSE',
      }).catch((err: unknown) => err);
      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: 503,
        code: 'AI_TEXT_REVIEW_UNAVAILABLE',
        message: 'Não foi possível revisar agora. Você pode continuar escrevendo e salvando normalmente.',
      });
    }
  });
});
