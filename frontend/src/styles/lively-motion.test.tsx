import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderRoute } from '../test/render';
import { fakeActivity, fakeThoughtRecord, loggedIn, server } from '../test/server';
import { http, HttpResponse } from 'msw';

// Efeitos do nível Vivas (DEC-146): listas em cascata (#355) e mola da nota (#356). O jsdom não roda
// animação: os testes conferem as regras do CSS e que as listas usam a classe.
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
