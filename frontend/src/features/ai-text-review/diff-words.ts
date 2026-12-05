// Destaca trecho a trecho o que mudou entre o texto original e a sugestão da revisão leve.
// Produz apenas segmentos de texto puro (sem HTML nem dangerouslySetInnerHTML).

export type ReviewSegment = {
  text: string;
  changed: boolean;
};

const SEGMENT_REGEX = /\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]+/gu;

function tokenize(text: string): string[] {
  return text.match(SEGMENT_REGEX) ?? [];
}

// Alinhamento em banda para encontrar os tokens do texto revisado que coincidem exatamente com o
// original, mantendo complexidade O(N * banda) mesmo em relatos de 10.000 caracteres.
export function buildReviewHighlightSegments(original: string, reviewed: string): ReviewSegment[] {
  const origNorm = original.replace(/\r\n?/g, '\n').trim();
  const revNorm = reviewed.replace(/\r\n?/g, '\n').trim();
  if (!revNorm) return [];
  if (origNorm === revNorm) return [{ text: revNorm, changed: false }];

  const a = tokenize(origNorm);
  const b = tokenize(revNorm);
  const m = a.length;
  const n = b.length;

  // Banda confortável para alinhar pontuação, espaços e quebras de parágrafo adicionados.
  const band = Math.min(80, Math.max(24, Math.abs(m - n) + 24));
  const width = 2 * band + 1;

  // DP bottom-up em banda: lcs(i, j) só é armazenado quando |j - i| <= band.
  const stride = width;
  const table = new Int32Array((m + 1) * stride);
  const idx = (i: number, j: number) => i * stride + (j - i + band);
  const get = (i: number, j: number) => {
    if (i > m || j > n) return 0;
    const d = j - i;
    if (d < -band || d > band) return -1;
    return table[idx(i, j)]!;
  };

  for (let i = m - 1; i >= 0; i--) {
    const jMin = Math.max(0, i - band);
    const jMax = Math.min(n - 1, i + band);
    for (let j = jMax; j >= jMin; j--) {
      if (a[i] === b[j]) {
        const next = get(i + 1, j + 1);
        table[idx(i, j)] = (next < 0 ? 0 : next) + 1;
      } else {
        const down = get(i + 1, j);
        const right = get(i, j + 1);
        table[idx(i, j)] = Math.max(down < 0 ? 0 : down, right < 0 ? 0 : right);
      }
    }
  }

  // Reconstrução do caminho marcando quais tokens de `b` foram mantidos idênticos.
  const unchanged = new Array<boolean>(n).fill(false);
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      unchanged[j] = true;
      i++;
      j++;
    } else {
      const down = get(i + 1, j);
      const right = get(i, j + 1);
      if (down >= right && i + 1 <= m) {
        i++;
      } else {
        j++;
      }
    }
  }

  // Agrupa tokens adjacentes com o mesmo estado (evitando destacar espaços simples isolados).
  const raw: ReviewSegment[] = [];
  for (let k = 0; k < n; k++) {
    const token = b[k]!;
    const isWhitespaceOnly = /^[ \t]+$/.test(token);
    const isChanged = !unchanged[k] && !isWhitespaceOnly;
    const last = raw[raw.length - 1];
    if (last && last.changed === isChanged) {
      last.text += token;
    } else {
      raw.push({ text: token, changed: isChanged });
    }
  }

  return raw;
}
