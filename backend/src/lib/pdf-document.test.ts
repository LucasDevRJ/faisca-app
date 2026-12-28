import PDFDocument from 'pdfkit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../errors/app-error.js';
import { renderCycleReport } from '../modules/cycle-report/cycle-report-pdf.js';
import { renderNotesPdf } from '../modules/practice/practice-notes-pdf.js';
import { INK, MARGIN, openPdf, withPdfSlot } from './pdf-document.js';

const open = () => openPdf('Documento fictício', () => new AppError(413, 'REPORT_TOO_LARGE', 'Este PDF é muito grande.'));

afterEach(() => { vi.restoreAllMocks(); });

// O que pesa num PDF é a fonte calcular cada palavra. Conta quanto texto chega a esse cálculo.
function countCalculated(doc: PDFKit.PDFDocument) {
  type Source = { layout(text: string): unknown };
  const { _registeredFonts: registered } = doc as unknown as { _registeredFonts: Record<string, { src: string | Source }> };
  const sources = Object.values(registered).flatMap(({ src }) => (typeof src === 'string' ? [] : [src]));
  const spies = sources.map((source) => vi.spyOn(source, 'layout'));
  return () => spies.flatMap(({ mock }) => mock.calls).reduce((total, [text]) => total + text.length, 0);
}

describe('texto nos PDFs', () => {
  it('põe cada linha no lugar dela, também com emoji no meio, no começo ou no fim', () => {
    const { doc, writeText } = open();
    // O que o PDFKit desenha, com a posição na página.
    const draw = vi.spyOn(PDFDocument.prototype as unknown as { _fragment(text: string, x: number, y: number): void }, '_fragment');
    writeText('Rótulo · ', 'Bold', 10, INK, { continued: true, lineGap: 2 }, MARGIN, 200);
    writeText('primeira 😊 no meio\nsegunda\nterceira 😊\nquarta 漢 com código\n😊 quinta 🌻 sexta\n\nsétima', 'Body', 10, INK, { lineGap: 2 });

    const lines = new Map<number, [x: number, text: string][]>();
    for (const [text, x, y] of draw.mock.calls) if (text.trim()) lines.set(y, [...(lines.get(y) ?? []), [x, text]]);
    const inOrder = [...lines].sort(([above], [below]) => above - below).map(([, parts]) => parts.sort(([left], [right]) => left - right));
    expect(inOrder.map((parts) => parts.map(([, text]) => text).join(''))).toEqual([
      'Rótulo · primeira 😊 no meio', 'segunda', 'terceira 😊', 'quarta [U+6F22] com código', '😊 quinta 🌻 sexta', 'sétima',
    ]);
    expect(inOrder.map(([first]) => first![0])).toEqual(Array(6).fill(MARGIN));
    const heights = [...lines.keys()].sort((above, below) => above - below);
    // A linha em branco também ocupa o lugar dela.
    expect(heights[5]! - heights[4]!).toBeCloseTo(2 * (heights[4]! - heights[3]!));
    // O código de uma letra sem fonte não muda a altura da linha.
    const [text, code] = ['Body', 'Code'].map((font) => doc.font(font).currentLineHeight(true));
    expect(code).toBe(text);
  });

  it('troca o que as fontes não desenham e tira o que é invisível, sem mexer no resto', () => {
    const { text } = open();
    const write = vi.spyOn(PDFDocument.prototype, 'text');
    text('a\tb\u00a0c\u200e\r\nhí\u00adfen -> 10x20\u2028fim');
    expect(write.mock.calls.map(([value]) => value)).toEqual(['a    b c', 'hífen -> 10x20', 'fim']);
  });

  it.each([
    ['sem espaços', 'a'.repeat(5_000)],
    ['com espaços que não quebram', 'palavra\u00a0'.repeat(600)],
    ['com junções invisíveis', `${'\u200d'.repeat(1_000)}${'W'.repeat(100)}`],
    ['com emojis colados', '😀\u200d'.repeat(1_500)],
    ['com letras que as fontes não têm', Array.from({ length: 2_000 }, (_, index) => String.fromCodePoint(0x4e00 + index)).join('')],
    // As letras estreitas mudam a cada linha: repetidas, elas já estariam calculadas e esconderiam o custo.
    ['com setas largas e letras estreitas', Array.from({ length: 60 }, (_, index) => '\ue1d4'.repeat(18)
      + index.toString(2).padStart(6, '0').repeat(4).slice(0, 22).replaceAll('0', '.').replaceAll('1', ',')).join('\n')],
  ])('texto %s: as fontes calculam menos do que o tamanho dele', (_, value) => {
    const { doc, text } = open();
    const calculated = countCalculated(doc);
    text(value);
    expect(calculated()).toBeLessThan(value.length);
  });

  it('não deixa letras largas sem espaços passarem da margem, nem da coluna', () => {
    const { doc, text, infoBox } = open();
    const drawn: { value: string; start: number; end: number }[] = [];
    vi.spyOn(PDFDocument.prototype as unknown as { _fragment(text: string, x: number): void }, '_fragment')
      .mockImplementation(function (this: PDFKit.PDFDocument, value, x) {
        drawn.push({ value, start: x, end: x + this.widthOfString(value.trimEnd()) });
      });
    text('\u2b1b'.repeat(200));
    // A fonte dos títulos não tem esta seta, que sai na do texto e é bem mais larga.
    text('\ue1d4'.repeat(200), 'Heading', 12.5);
    expect(Math.max(...drawn.map(({ end }) => end))).toBeLessThanOrEqual(doc.page.width - MARGIN);

    infoBox([['Paciente', '\ue1d4'.repeat(200)], ['Período', 'Tudo']]);
    const box = drawn.slice(drawn.findIndex(({ value }) => value === 'Paciente'));
    const second = box.find(({ value }) => value === 'Período')!.start;
    expect(Math.max(...box.filter(({ start }) => start < second).map(({ end }) => end))).toBeLessThan(second);
  });

  it('recusa um texto com palavras diferentes demais, antes de calcular qualquer uma', () => {
    const { text } = open();
    const write = vi.spyOn(PDFDocument.prototype, 'text');
    const words = Array.from({ length: 60_000 }, (_, index) => `p${index}`).join(' ');
    expect(() => text(words)).toThrow(expect.objectContaining({ statusCode: 413, code: 'REPORT_TOO_LARGE' }));
    expect(write).not.toHaveBeenCalled();
  });
});

describe('montagem dos PDFs', () => {
  it('devolve a vez à API depois de cada texto, também dentro de um registro só', async () => {
    // Quantas vezes a API pôde atender outro pedido enquanto o PDF era montado.
    async function turnsDuring(build: () => Promise<Buffer>) {
      let turns = 0;
      const tick = () => { turns += 1; next = setImmediate(tick); };
      let next = setImmediate(tick);
      await build();
      clearImmediate(next);
      return turns;
    }
    const version = { version: 1, kind: 'EVOLUCAO' as const, occurredOn: '2026-12-10', text: 'Linha fictícia.', finalizedAt: new Date(), voidedAt: null };
    expect(await turnsDuring(() => renderNotesPdf({
      forPatient: false, patientName: 'Ana Fictícia', professional: { name: 'Paula Fictícia', councilNumber: null },
      notes: [{ ...version, version: 11, previous: Array.from({ length: 10 }, () => version) }],
    }))).toBeGreaterThanOrEqual(11);
    const period = { from: '2026-12-01', to: '2026-12-10', sessionDate: null, sessionTime: null, truncated: false };
    const record = { area: 'PLANS' as const, date: '2026-12-10', title: 'Plano fictício', fields: [], related: [] };
    const others = Array.from({ length: 10 }, (_, index) => ({ ...record, key: `outro-${index}` }));
    // Dez respostas e dez registros relacionados num registro, além dos outros dez.
    expect(await turnsDuring(() => renderCycleReport(period, 'Ana', [{
      ...record, key: '1', related: others.map(({ key }) => key),
      fields: Array.from({ length: 10 }, (_, index): [string, string] => [`Pergunta ${index + 1}`, 'Resposta fictícia.']),
    }, ...others]))).toBeGreaterThanOrEqual(30);
  });

  it('são duas na API e uma por conta, devolvidas também depois de um erro', async () => {
    const done: (() => void)[] = [];
    const hold = (accountId: string) => withPdfSlot(accountId, () => new Promise<void>((resolve) => { done.push(resolve); }));
    const build = (accountId: string) => withPdfSlot(accountId, async () => accountId);
    const busy = { statusCode: 429, code: 'REPORT_BUSY' };

    const held = [hold('ana')];
    await expect(build('ana')).rejects.toMatchObject(busy);
    await expect(build('bia')).resolves.toBe('bia');
    held.push(hold('bia'));
    await expect(build('caio')).rejects.toMatchObject(busy);
    for (const finish of done) finish();
    await Promise.all(held);

    await expect(withPdfSlot('ana', async () => { throw new Error('falhou'); })).rejects.toThrow('falhou');
    await expect(build('ana')).resolves.toBe('ana');
  });
});
