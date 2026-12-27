import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import { AppError } from '../errors/app-error.js';
import { logger } from './logger.js';

// Base dos PDFs do Faísca (DEC-199, DEC-201): fontes locais, cores, logo, texto com emoji, limites, cabeçalho
// e rodapé. O que entra em cada documento fica no módulo dele.

const require = createRequire(import.meta.url);
type Font = {
  unitsPerEm: number;
  hasGlyphForCodePoint(codePoint: number): boolean;
  glyphForCodePoint(codePoint: number): { advanceWidth: number };
  layout(text: string, features?: Record<string, boolean>): unknown;
};
const fontkit = require('fontkit') as { openSync(path: string): Font };

// Cada fonte abre uma vez por processo. Sem os ajustes automáticos da Inter (calt), que trocam "->" por uma seta: o
// texto sai como foi escrito, e cada palavra nova custa menos da metade do tempo.
function openFont(file: string) {
  const font = fontkit.openSync(require.resolve(`@expo-google-fonts/${file}`));
  const layout = font.layout.bind(font);
  font.layout = (text) => layout(text, { calt: false });
  return font;
}
const fonts = {
  Body: openFont('inter/400Regular/Inter_400Regular.ttf'),
  Bold: openFont('inter/600SemiBold/Inter_600SemiBold.ttf'),
  Heading: openFont('nunito/700Bold/Nunito_700Bold.ttf'),
  Emoji: openFont('noto-emoji/400Regular/NotoEmoji_400Regular.ttf'),
};
export type FontName = keyof typeof fonts;
type TextRun = { font: FontName | 'Code'; value: string };
const graphemes = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });

// O que junta ou varia emojis e a quebra de linha fazem parte do texto, sem glifo próprio.
const WITHOUT_GLYPH = /[\ufe0e\ufe0f\n\u200d]/;

function supports(font: FontName, value: string) {
  for (const character of value) {
    if (!fonts[font].hasGlyphForCodePoint(character.codePointAt(0)!) && !WITHOUT_GLYPH.test(character)) return false;
  }
  return true;
}

// Deixa só o que o PDFKit e as fontes sabem desenhar: toda quebra vira '\n', a tabulação e o espaço que não quebra
// viram espaço comum, e sai o que é invisível também no app (como o hífen opcional), menos o que compõe emojis.
function plainText(value: string) {
  return value
    .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n')
    .replaceAll('\t', '    ')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/(?![\ufe0e\ufe0f\u{e0020}-\u{e007f}\u200d])\p{Default_Ignorable_Code_Point}/gu, '');
}

// Cada caractere conta como 1, ou como a largura dele em relação ao tamanho da letra, se ele for mais largo.
function weigh(value: string, font: FontName) {
  let total = 0;
  for (const character of value) {
    total += Math.max(character.length, fonts[font].glyphForCodePoint(character.codePointAt(0)!).advanceWidth / fonts[font].unitsPerEm);
  }
  return total;
}

// Palavras longas vão em pedaços de até 40 caracteres, contando os espaços que as seguem, e nunca mais largos do que a
// linha: quebram no fim dela, e o trabalho de medir acompanha o tamanho do texto. Os códigos já têm onde quebrar.
function splitLongWords({ font, value }: TextRun, lineWidth: number) {
  if (font === 'Code') return [value];
  const max = Math.min(40, lineWidth);
  const pieces = [''];
  for (const word of value.split(/(?<= )(?! )/)) {
    // O corte respeita acentos e emojis compostos, que ocupam vários códigos.
    const parts = weigh(word, font) <= max ? [word]
      : [...graphemes.segment(word)].flatMap(({ segment }) => (weigh(segment, font) > max ? [...segment] : segment));
    let used = 0;
    for (const part of parts) {
      const weight = weigh(part, font);
      if (used > 0 && used + weight > max) {
        pieces.push('');
        used = 0;
      }
      pieces[pieces.length - 1] += part;
      used += weight;
    }
  }
  return pieces;
}

// Mantém os emojis comuns como caracteres monocrômicos na impressão. Se nenhuma fonte local
// conhece um caractere, preserva seu código em texto e avisa, em vez de imprimir um quadrado vazio.
export function reportFontRuns(value: string, font: FontName): { runs: TextRun[]; unsupported: boolean } {
  if (supports(font, value)) return { runs: [{ font, value }], unsupported: false };
  const runs: TextRun[] = [];
  let unsupported = false;
  for (const { segment } of graphemes.segment(value)) {
    const matching = supports(font, segment) ? font : supports('Body', segment) ? 'Body' : supports('Emoji', segment) ? 'Emoji' : null;
    const used = matching ?? 'Code';
    const part = matching ? segment : `[${[...segment].map((character) => `U+${character.codePointAt(0)!.toString(16).toUpperCase()}`).join(' ')}]`;
    if (!matching) unsupported = true;
    const previous = runs.at(-1);
    if (previous?.font === used) previous.value += part;
    else runs.push({ font: used, value: part });
  }
  return { runs, unsupported };
}

export const INK = '#23302e';
export const MUTED = '#5a6662';
export const GREEN = '#4f6f58';
export const BORDER = '#d9e3db';
const CREAM = '#fbf7f1';
const SPARK = '#e8a56b';
export const MARGIN = 48;
const TOP = 64;
const BOTTOM = 53;

// Logo vetorial do Faísca (frontend/public/icon.svg), sem arquivo externo nem carregamento remoto.
function drawLogo(doc: PDFKit.PDFDocument, x: number, y: number) {
  doc.save().translate(x, y).scale(28 / 512);
  doc.roundedRect(0, 0, 512, 512, 112).fill(GREEN);
  doc.path('M256 96 C270 196 316 242 416 256 C316 270 270 316 256 416 C242 316 196 270 96 256 C196 242 242 196 256 96 Z').fill(CREAM);
  doc.circle(366, 146, 26).fill(SPARK).restore();
}

// Um A4 já aberto na primeira página, com a marca. tooLarge é o erro de quem passa do limite: nada é cortado.
export function openPdf(title: string, tooLarge: () => AppError) {
  const doc = new PDFDocument({ size: 'A4', margins: { top: TOP, bottom: BOTTOM, left: MARGIN, right: MARGIN },
    autoFirstPage: false, bufferPages: true, lang: 'pt-BR', info: { Title: title, Author: 'Faísca' } });
  // O PDFKit aceita a fonte já aberta, mas os tipos dele só conhecem o arquivo.
  for (const [name, font] of Object.entries(fonts)) doc.registerFont(name, font as unknown as PDFKit.Mixins.PDFFontSource);
  // A Courier já vem em todo leitor de PDF e não pede cálculo. Com as medidas da Inter, fica na linha do texto em volta.
  doc.registerFont('Code', 'Courier');
  const metricsOf = (name: string) => (doc.font(name) as unknown as { _font: Record<'ascender' | 'descender' | 'lineGap', number> })._font;
  const { ascender, descender, lineGap } = metricsOf('Body');
  Object.assign(metricsOf('Code'), { ascender, descender, lineGap });
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.once('end', () => resolve(Buffer.concat(chunks)));
    doc.once('error', reject);
  });
  const refuse = () => {
    doc.destroy();
    throw tooLarge();
  };
  let pageCount = 0;
  doc.on('pageAdded', () => { if (++pageCount > 300) refuse(); });

  const width = () => doc.page.width - 2 * MARGIN;
  const line = (color = BORDER) => {
    doc.save().strokeColor(color).lineWidth(0.7).moveTo(MARGIN, doc.y).lineTo(doc.page.width - MARGIN, doc.y).stroke().restore();
    doc.y += 6;
  };
  const ensureSpace = (height: number) => { if (doc.y + height > doc.page.height - BOTTOM) doc.addPage(); };
  let containsUnsupported = false;
  let drawnRuns = 0;
  // O que mais pesa é calcular cada palavra na primeira vez que aparece. Um texto comum de 300 páginas não chega a
  // este teto, em caracteres.
  const words = new Set<string>();
  let calculated = 0;
  const countNewWords = (value: string) => {
    for (const word of value.split(' ')) {
      if (words.has(word)) continue;
      words.add(word);
      calculated += word.length + 1;
    }
    if (calculated > 400_000) refuse();
  };
  const writeText = (value: string, font: FontName, size: number, color: string, options: PDFKit.Mixins.TextOptions, x?: number, y?: number) => {
    if (x !== undefined && y !== undefined) Object.assign(doc, { x, y });
    const lineWidth = (options.width ?? width()) / size;
    const paragraphs = plainText(value).split('\n');
    paragraphs.forEach((paragraph, index) => {
      // Um parágrafo por vez: numa linha com mais de um trecho, o PDFKit repetiria nos parágrafos seguintes o recuo dela.
      const report = reportFontRuns(paragraph || '\n', font);
      containsUnsupported ||= report.unsupported;
      const runs = report.runs.flatMap((run) => splitLongWords(run, lineWidth).map((piece) => ({ font: run.font, value: piece })));
      for (const run of runs) if (run.font !== 'Code') countNewWords(run.value);
      drawnRuns += runs.length;
      if (drawnRuns > 40_000) refuse();
      const continues = options.continued && index === paragraphs.length - 1;
      runs.forEach((run, position) => {
        doc.font(run.font).fontSize(size).fillColor(color).text(run.value, { ...options, continued: position < runs.length - 1 || continues });
      });
    });
  };
  const text = (value: string, font: FontName = 'Body', size = 10.5, color = INK, indent = 0) => {
    writeText(value, font, size, color, { width: width() - indent, lineGap: 2 }, MARGIN + indent, doc.y);
  };

  // Uma linha só, alinhada à direita e cortada com reticências quando não cabe.
  const fitted = (content: string, font: FontName, size: number, max: number) => {
    const value = plainText(content).replaceAll('\n', ' ');
    const measure = (candidate: string) => {
      const runs = reportFontRuns(candidate, font).runs.map((run) => ({ ...run, width: doc.font(run.font).fontSize(size).widthOfString(run.value) }));
      return { runs, width: runs.reduce((total, run) => total + run.width, 0) };
    };
    const letters = [...graphemes.segment(value)].map(({ segment }) => segment);
    let line = measure(value);
    while (line.width > max && letters.length > 0) {
      letters.pop();
      line = measure(`${letters.join('').trimEnd()}…`);
    }
    return line;
  };

  doc.addPage();
  drawLogo(doc, MARGIN, TOP);
  doc.font('Heading').fontSize(19).fillColor(INK).text('Faísca', MARGIN + 36, TOP + 2, { lineBreak: false });
  doc.x = MARGIN;
  doc.y = TOP + 37;
  line();

  // Colunas com rótulo e valor numa caixa que cresce com o texto mais longo.
  const infoBox = (columns: [label: string, value: string][]) => {
    const top = doc.y;
    const columnWidth = (width() - 24) / columns.length;
    let bottom = top;
    columns.forEach(([label, value], index) => {
      const x = MARGIN + 10 + index * columnWidth;
      writeText(label, 'Body', 8.5, MUTED, { width: columnWidth - 6 }, x, top + 8);
      writeText(value, 'Bold', 9.5, INK, { width: columnWidth - 6 }, x, doc.y + 2);
      bottom = Math.max(bottom, doc.y);
    });
    doc.roundedRect(MARGIN, top, width(), bottom + 8 - top, 7).lineWidth(0.7).strokeColor(BORDER).stroke();
    doc.x = MARGIN;
    doc.y = bottom + 15;
  };

  // Aviso curto, de texto fixo, com o traço laranja do Faísca.
  const callout = (strong: string, rest: string) => {
    const options = { width: width() - 24, lineGap: 2 };
    const height = doc.font('Bold').fontSize(10).heightOfString(`${strong} ${rest}`, options) + 10;
    ensureSpace(height);
    const top = doc.y;
    doc.rect(MARGIN, top, width(), height).fill(CREAM).rect(MARGIN, top, 3, height).fill(SPARK);
    writeText(`${strong} `, 'Bold', 10, INK, { ...options, continued: true }, MARGIN + 13, top + 6);
    writeText(rest, 'Body', 10, INK, { ...options, continued: false });
    doc.x = MARGIN;
    doc.y = top + height + 8;
  };

  // Trecho com um traço à esquerda, que acompanha o texto mesmo quando ele passa para outras páginas.
  const quote = (draw: (indent: number) => void) => {
    const first = pageCount - 1;
    const top = doc.y;
    draw(12);
    const last = pageCount - 1;
    const bottom = doc.y;
    for (let index = first; index <= last; index += 1) {
      doc.switchToPage(index);
      doc.save().strokeColor(BORDER).lineWidth(2)
        .moveTo(MARGIN + 3, index === first ? top : TOP)
        .lineTo(MARGIN + 3, index === last ? bottom : doc.page.height - BOTTOM)
        .stroke().restore();
    }
    doc.x = MARGIN;
    doc.y = bottom;
  };

  return {
    doc, width, line, ensureSpace, writeText, text, infoBox, callout, quote,
    pageNumber: () => pageCount,
    // Avisa quando algum caractere saiu como código, por falta de fonte.
    noteUnsupported() {
      if (containsUnsupported) text('Alguns caracteres sem fonte disponível aparecem com seu código Unicode (U+…).', 'Body', 9, MUTED);
    },
    finish({ header, detail, footer }: { header: string; detail: string; footer: string }): Promise<Buffer> {
      // O rodapé é desenhado após a paginação para incluir o total correto, inclusive com textos longos.
      const pages = doc.bufferedPageRange();
      const reference = fitted(detail, 'Body', 9, width() - doc.font('Heading').fontSize(12).widthOfString(header) - 16);
      for (let index = pages.start; index < pages.start + pages.count; index += 1) {
        doc.switchToPage(index);
        doc.page.margins.bottom = 0;
        // O cabeçalho é desenhado fora do fluxo, para não interferir numa frase que atravessa páginas.
        if (index > pages.start) {
          doc.font('Heading').fontSize(12).fillColor(INK).text(header, MARGIN, 28, { lineBreak: false });
          let x = doc.page.width - MARGIN - reference.width;
          for (const run of reference.runs) {
            doc.font(run.font).fontSize(9).fillColor(MUTED).text(run.value, x, 33, { lineBreak: false });
            x += run.width;
          }
          doc.strokeColor(BORDER).lineWidth(0.6).moveTo(MARGIN, 49).lineTo(doc.page.width - MARGIN, 49).stroke();
        }
        const y = doc.page.height - 34;
        doc.strokeColor(BORDER).lineWidth(0.6).moveTo(MARGIN, y - 6).lineTo(doc.page.width - MARGIN, y - 6).stroke();
        doc.font('Body').fontSize(8).fillColor(MUTED).text(footer, MARGIN, y, { width: width() / 2, lineBreak: false });
        doc.text(`Página ${index + 1} de ${pages.count}`, MARGIN + width() / 2, y, { width: width() / 2, align: 'right', lineBreak: false });
      }
      doc.end();
      return result;
    },
  };
}

// Um erro da biblioteca de PDF pode levar parte do texto. A resposta traz uma mensagem fixa, e o log, só o nome e o
// código do erro (regra 7).
export function pdfFailure(error: unknown) {
  if (error instanceof AppError) return error;
  const { name, code } = (error ?? {}) as { name?: unknown; code?: unknown };
  logger.error({ errName: name, errCode: code }, 'Falha ao montar um PDF');
  return new AppError(500, 'REPORT_GENERATION_FAILED', 'Não foi possível gerar o PDF. Tente novamente.');
}

const running = new Set<string>();

// O PDFKit pagina em memória: a API monta dois PDFs por vez, somando todos os tipos, e só um por conta. Assim,
// ninguém ocupa sozinho as duas vagas.
export async function withPdfSlot<T>(accountId: string, build: () => Promise<T>): Promise<T> {
  if (running.size >= 2 || running.has(accountId)) {
    throw new AppError(429, 'REPORT_BUSY', 'Há outros PDFs sendo gerados agora. Tente novamente daqui a pouco.');
  }
  running.add(accountId);
  try {
    return await build();
  } finally {
    running.delete(accountId);
  }
}
