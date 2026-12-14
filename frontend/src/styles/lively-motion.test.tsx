import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderRoute } from '../test/render';
import { fakeActivity, fakeThoughtRecord, loggedIn, server } from '../test/server';
import { http, HttpResponse } from 'msw';

// Efeitos do nível Vivas (DEC-146): listas em cascata (#355), mola da nota (#356) e gráficos,
// carregamento e estado vazio (#357). O jsdom não roda animação: os testes conferem as regras do CSS
// e que as telas usam as classes e os componentes.
// O Vitest do front roda com css: false (até o ?raw vem vazio), então o teste lê o arquivo do
// disco (o Vitest roda na pasta frontend/). O módulo vem por nome em variável porque o tsconfig do app não tem os tipos do Node.
const fsModule = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as {
  readFileSync: (path: string, encoding: 'utf8') => string;
};
const { cwd } = (globalThis as unknown as { process: { cwd: () => string } }).process;
// Sem \r: no Windows o arquivo pode vir com CRLF.
const css = readFileSync(`${cwd()}/src/styles/index.css`, 'utf8').replace(/\r\n/g, '\n');

describe('cascata das listas: regras do CSS', () => {
  const media = '@media (prefers-reduced-motion: no-preference) {';
  const start = css.indexOf(media);
  // Fecha o @media no primeiro "}" sozinho numa linha, sem recuo.
  const end = css.indexOf('\n}\n', start);
  const livelyBlock = css.slice(start, end);

  it('só existe no nível Vivas e dentro do @media de quem não pediu menos movimento', () => {
    expect(start).toBeGreaterThan(-1);
    const rules = css.match(/[^{}]*\.cascade-list[^{]*\{/g) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      expect(rule).toContain(":root[data-motion='lively'] .cascade-list > li");
      expect(livelyBlock).toContain(rule.trim());
    }
    expect(css.slice(0, start)).not.toContain('.cascade-list');
    expect(css.slice(end)).not.toContain('.cascade-list');
  });

  it('anima só os 12 primeiros itens, sem prender estado depois, e o atraso para no 6º', () => {
    expect(livelyBlock).toContain('.cascade-list > li:nth-child(-n + 12) {');
    expect(livelyBlock).toMatch(/faisca-cascade-in 360ms [^;]* backwards;/);
    expect(livelyBlock).toContain('.cascade-list > li:nth-child(n + 6) {\n    animation-delay: 300ms;');
  });

  it('o movimento usa só transform e opacity', () => {
    const keyframes = css.slice(css.indexOf('@keyframes faisca-cascade-in'));
    const block = keyframes.slice(0, keyframes.indexOf('\n}\n'));
    expect(block).toMatch(/opacity: 0;\s+transform: translateY\(8px\);/);
    expect(block).not.toMatch(/\b(top|left|height|width|margin)\s*:/);
  });

  it('com menos movimento (sistema ou Desligadas), o atraso também vai a zero (lição da #93)', () => {
    const reduced = css.match(/animation-duration: 0\.01ms !important;\s+animation-delay: 0ms !important;/g) ?? [];
    expect(reduced).toHaveLength(2);
  });
});

// Toda lista de registros (paciente e profissional) usa a classe. Lido do código, para que tirar a
// classe de qualquer uma delas falhe aqui.
describe('cascata das listas: onde é usada', () => {
  const expected: Record<string, number> = {
    'src/pages/records-page.tsx': 1,
    'src/pages/thoughts-page.tsx': 1,
    'src/pages/tension-page.tsx': 1,
    'src/pages/actions-page.tsx': 1,
    'src/pages/plans-page.tsx': 1,
    'src/pages/plan-page.tsx': 1,
    'src/features/plans/patient-plans-tab.tsx': 1,
    'src/pages/patient-page.tsx': 5,
  };

  it.each(Object.entries(expected))('%s usa a cascata (%i lista)', (file, count) => {
    const source = readFileSync(`${cwd()}/${file}`, 'utf8');
    expect(source.match(/className="cascade-list /g) ?? []).toHaveLength(count);
  });
});

describe('cascata das listas: telas', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-09-24T18:00:00Z'));
    server.use(loggedIn);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Meus registros: a lista dos dias da semana usa a cascata', async () => {
    server.use(
      http.get('*/api/activities', () =>
        HttpResponse.json({ activities: [fakeActivity({ activityDate: '2026-09-23', name: 'Caminhada fictícia' })] }),
      ),
    );
    renderRoute('/registros');
    const name = await screen.findByText('Caminhada fictícia');
    expect(name.closest('ol.cascade-list')).not.toBeNull();
  });

  it('Pensamentos: a lista usa a cascata', async () => {
    server.use(
      http.get('*/api/thought-records', () =>
        HttpResponse.json({ thoughtRecords: [fakeThoughtRecord({ situationDate: '2026-09-23', situation: 'Situação fictícia' })] }),
      ),
    );
    renderRoute('/pensamentos');
    const situation = await screen.findByText('Situação fictícia');
    expect(situation.closest('ol.cascade-list')).not.toBeNull();
  });
});

// Mola da nota no nível Vivas (#356): a mesma régua da cascata.
describe('mola da nota: regras do CSS', () => {
  const start = css.indexOf('@media (prefers-reduced-motion: no-preference) {');
  const end = css.indexOf('\n}\n', start);
  const livelyBlock = css.slice(start, end);

  it('só no nível Vivas, dentro do @media de quem não pediu menos movimento', () => {
    const rules = css.match(/[^{}]*\.score-pop[^{]*\{/g) ?? [];
    expect(rules.length).toBe(1);
    const [rule = ''] = rules;
    expect(rule).toContain(":root[data-motion='lively'] .score-pop");
    expect(livelyBlock).toContain(rule.trim());
  });

  it('só mexe em transform, sem cor (igual para qualquer nota)', () => {
    const keyframes = css.slice(css.indexOf('@keyframes faisca-score-pop'));
    const block = keyframes.slice(0, keyframes.indexOf('\n}\n'));
    expect(block).toContain('transform: scale(1.28);');
    expect(block).not.toMatch(/\b(color|background|opacity|top|left|height|width)\s*:/);
  });
});

// Gráficos que se desenham, lista carregando que respira e estado vazio com faísca (#357).
describe('#357: regras do CSS', () => {
  const start = css.indexOf('@media (prefers-reduced-motion: no-preference) {');
  const end = css.indexOf('\n}\n', start);
  const livelyBlock = css.slice(start, end);
  const outside = css.slice(0, start) + css.slice(end);
  const classes = ['.chart-draw', '.chart-bar-list', '.list-skeleton', '.empty-spark'];

  it.each(classes)('%s só se mexe no nível Vivas, dentro do @media de quem não pediu menos movimento', (cls) => {
    const rules = livelyBlock.match(new RegExp(`[^{}]*\\${cls}[^{]*\\{`, 'g')) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) expect(rule).toContain(":root[data-motion='lively']");
    expect(outside).not.toContain(cls);
  });

  it('gráficos: uma vez (backwards, sem infinite), só os 16 primeiros, e o passo para no 8º', () => {
    const chart = livelyBlock.slice(livelyBlock.indexOf('.chart-draw .recharts-bar-rectangle:nth-child(-n + 16)'));
    const rules = chart.slice(0, chart.indexOf('/* Lista carregando'));
    expect(rules.match(/backwards;/g)).toHaveLength(4);
    expect(rules).not.toContain('infinite');
    expect(rules).toContain('transform-origin: bottom;');
    expect(rules).toMatch(/:nth-child\(n \+ 9\) \{\s+--chart-step: 8;/);
  });

  it('carregando: os 3 cartões respiram 3 vezes e param antes de 5 s (nada se repete sem parar)', () => {
    expect(css).not.toContain('infinite');
    expect(livelyBlock).toContain('.list-skeleton {\n    animation: faisca-breathe 1.5s ease-in-out 3;');
    expect(livelyBlock).toContain('.list-skeleton:nth-child(3) {\n    animation-delay: 240ms;');
    expect(livelyBlock).not.toContain('.list-skeleton:nth-child(4)');
    expect(1.5 * 3 + 0.24).toBeLessThan(5);
  });

  it.each(['faisca-bar-rise', 'faisca-bar-grow', 'faisca-fade-late', 'faisca-breathe', 'faisca-spark-float'])(
    '%s mexe só em transform e opacity',
    (name) => {
      const from = css.slice(css.indexOf(`@keyframes ${name} {`));
      const block = from.slice(0, from.indexOf('\n}\n'));
      expect(block.length).toBeGreaterThan(0);
      const props = [...block.matchAll(/^\s+([a-z-]+):/gm)].map((m) => m[1]);
      expect(props.length).toBeGreaterThan(0);
      for (const prop of props) expect(['transform', 'opacity']).toContain(prop);
    },
  );
});

describe('#357: onde é usado', () => {
  const read = (file: string) => readFileSync(`${cwd()}/${file}`, 'utf8');
  const loading: Record<string, number> = {
    'src/pages/records-page.tsx': 1,
    'src/pages/thoughts-page.tsx': 1,
    'src/pages/tension-page.tsx': 1,
    'src/pages/actions-page.tsx': 1,
  };
  const empty: Record<string, number> = { ...loading, 'src/pages/patient-page.tsx': 6 };

  it.each(Object.entries(loading))('%s mostra os cartões ao carregar a lista (%i)', (file, count) => {
    expect(read(file).match(/<ListLoading \/>/g) ?? []).toHaveLength(count);
  });

  it.each(Object.entries(empty))('%s usa o estado vazio com faísca (%i), sem a caixa antiga', (file, count) => {
    const source = read(file);
    expect(source.match(/<EmptyState>/g) ?? []).toHaveLength(count);
    expect(source).not.toContain('border-dashed border-border px-4 py-6 text-center text-muted');
  });

  it('os três gráficos têm a classe que os desenha, e o de colunas não usa a animação do Recharts no Vivas', () => {
    expect(read('src/features/tension-episodes/tension-chart.tsx')).toContain('className="chart-draw h-64"');
    expect(read('src/features/daily-check-ins/sleep-mood-chart.tsx')).toContain('className="chart-draw h-56"');
    const score = read('src/components/score-chart.tsx');
    expect(score).toContain('className="chart-draw h-64"');
    expect(score).toContain('isAnimationActive={animate && !livelyMotion}');
    expect(score).toContain('className="chart-bar-list ');
    expect(score).toContain('className="chart-fill ');
  });
});

describe('#357: telas', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-09-24T18:00:00Z'));
    server.use(loggedIn);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Meus registros carregando: "Carregando…" na área ocupada, com os cartões escondidos do leitor de tela', async () => {
    // A lista nunca chega: a tela fica no carregamento.
    server.use(http.get('*/api/activities', () => new Promise<never>(() => {})));
    renderRoute('/registros');
    // O cabeçalho do período tem o próprio "Carregando…" enquanto carrega; a lista vem depois.
    const busy = await waitFor(() => {
      const region = screen.getAllByText('Carregando…').map((t) => t.closest('[aria-busy="true"]')).find((r) => r?.querySelector('.list-skeleton'));
      expect(region).toBeTruthy();
      return region as Element;
    });
    const cards = busy.querySelectorAll('.list-skeleton');
    expect(cards).toHaveLength(3);
    expect(cards[0]?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('Meus registros sem nada na semana: o texto de sempre, com a faísca decorativa', async () => {
    server.use(http.get('*/api/activities', () => HttpResponse.json({ activities: [] })));
    renderRoute('/registros');
    const text = await screen.findByText(/Nada registrado .* ainda\. Que tal planejar algo pequeno\?/);
    const spark = text.parentElement?.querySelector('svg.empty-spark');
    expect(spark).toHaveAttribute('aria-hidden', 'true');
  });
});
