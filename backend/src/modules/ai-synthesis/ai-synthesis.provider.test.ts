import { describe, expect, it } from 'vitest';
import { fitForProvider, type PeriodRecord } from './ai-synthesis.records.js';
import { buildProviderInput, createOpenAiSynthesisProvider, SynthesisProviderError } from './ai-synthesis.provider.js';

// O envio à OpenAI (DEC-152), com um fetch falso: nenhuma chamada real. Dados fictícios (regra 5).
const RECORDS: PeriodRecord[] = [
  {
    area: 'THOUGHT_RECORDS',
    id: '11111111-1111-4111-8111-111111111111',
    date: '2026-10-13',
    beforeAfter: true,
    fields: { situacao: 'Reunião fictícia', pensamentoAutomatico: 'Vou errar', crencaNoPensamento: 7 },
    text: 'Reunião fictícia',
  },
  {
    area: 'SLEEP_MOOD',
    id: '22222222-2222-4222-8222-222222222222',
    date: '2026-12-07',
    beforeAfter: false,
    fields: { qualidadeDoSono: 6, humor: 5, palavraDoDia: 'cansaço' },
    text: 'cansaço',
  },
];
const REQUEST = { records: RECORDS, from: '2026-10-13', to: '2026-12-07' };
const RAW = { itens: [{ secao: 'MAIS_APARECE', tipo: 'TEMA', texto: 'Um tema.', fontes: ['r1'] }], sensiveis: [] };

function okResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

describe('limites do envio', () => {
  const many = (count: number, size = 10): PeriodRecord[] =>
    Array.from({ length: count }, (_, i) => ({ ...RECORDS[1]!, id: String(i), fields: { palavraDoDia: 'x'.repeat(size) } }));

  it('corta cada texto e manda no máximo os 400 registros mais recentes', () => {
    const cut = fitForProvider(many(1, 2000));
    expect(String(cut[0]!.fields.palavraDoDia)).toHaveLength(801);
    const kept = fitForProvider(many(450));
    expect(kept).toHaveLength(400);
    expect(kept[0]!.id).toBe('50');
  });

  it('acima do total de caracteres, tira os mais antigos', () => {
    const kept = fitForProvider(many(300, 800));
    const size = kept.reduce((sum, r) => sum + JSON.stringify(r.fields).length, 0);
    expect(size).toBeLessThanOrEqual(150_000);
    expect(kept.at(-1)!.id).toBe('299');
  });
});

describe('envio à OpenAI', () => {
  it('manda só os registros com códigos curtos, sem ids nem datas do calendário', () => {
    const input = buildProviderInput(REQUEST);
    expect(input.periodo).toEqual({ dias: 56, semanas: 8 });
    expect(input.registros[0]).toMatchObject({ codigo: 'r1', area: 'Registro de Pensamentos', dia: 1, semana: 1, diaDaSemana: 'terça' });
    expect(input.registros[1]).toMatchObject({ codigo: 'r2', area: 'Sono e humor', dia: 56, semana: 8, diaDaSemana: 'segunda' });
    const sent = JSON.stringify(input);
    expect(sent).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    expect(sent).not.toMatch(/2026-/);
  });

  it('chama a API de respostas sem guardar, com formato estrito e fontes limitadas aos códigos', async () => {
    let call: { url: string; init: RequestInit } | undefined;
    const fetcher = (async (url: string, init: RequestInit) => {
      call = { url, init };
      return okResponse({
        status: 'completed',
        model: 'modelo-ficticio-2026',
        output: [{ content: [{ type: 'output_text', text: JSON.stringify(RAW) }] }],
        usage: { input_tokens: 1200, output_tokens: 300 },
      });
    }) as unknown as typeof fetch;
    const provider = createOpenAiSynthesisProvider('chave-ficticia', 'modelo-ficticio', fetcher);
    const result = await provider(REQUEST);

    expect(call!.url).toBe('https://api.openai.com/v1/responses');
    const body = JSON.parse(String(call!.init.body));
    expect(body.store).toBe(false);
    expect(body.tools).toBeUndefined();
    expect(body.text.format).toMatchObject({ type: 'json_schema', strict: true });
    expect(body.text.format.schema.properties.itens.items.properties.fontes.items.enum).toEqual(['r1', 'r2']);
    expect(body.text.format.schema.properties.sensiveis.items.enum).toEqual(['r1', 'r2']);
    expect(body.input[0].content).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    expect(result).toEqual({ raw: RAW, model: 'modelo-ficticio-2026', inputTokens: 1200, outputTokens: 300 });
  });

  it('troca qualquer falha por um erro sem detalhes', async () => {
    const fails = [
      async () => new Response('erro com o texto enviado', { status: 500 }),
      async () => okResponse({ status: 'incomplete', output: [] }),
      async () => okResponse({ status: 'completed', output: [{ content: [{ type: 'output_text', text: '{"itens":"x"}' }] }] }),
      async () => {
        throw new Error('rede com detalhes');
      },
    ];
    for (const fetcher of fails) {
      const provider = createOpenAiSynthesisProvider('chave-ficticia', 'modelo-ficticio', fetcher as unknown as typeof fetch);
      const error = await provider(REQUEST).catch((err: unknown) => err);
      expect(error).toBeInstanceOf(SynthesisProviderError);
      expect((error as Error).message).toBe('Falha no provedor da síntese');
    }
  });
});
