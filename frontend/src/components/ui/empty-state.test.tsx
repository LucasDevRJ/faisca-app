import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './empty-state';
import { ListLoading } from './list-loading';

// #357: a faísca e os cartões são só enfeite; o leitor de tela ouve o texto, como antes.
describe('EmptyState', () => {
  it('mostra o texto e uma faísca escondida do leitor de tela', () => {
    const { container } = render(<EmptyState>Nada registrado nesta semana ainda.</EmptyState>);
    expect(screen.getByText('Nada registrado nesta semana ainda.')).toBeInTheDocument();
    const spark = container.querySelector('svg.empty-spark');
    expect(spark).toHaveAttribute('aria-hidden', 'true');
    expect(spark).toHaveAttribute('focusable', 'false');
  });
});

describe('ListLoading', () => {
  it('diz "Carregando…", marca a área como ocupada e mostra três cartões escondidos do leitor de tela', () => {
    const { container } = render(<ListLoading />);
    const text = screen.getByText('Carregando…');
    expect(text.closest('[aria-busy="true"]')).not.toBeNull();
    const cards = container.querySelectorAll('.list-skeleton');
    expect(cards).toHaveLength(3);
    expect(cards[0]?.parentElement).toHaveAttribute('aria-hidden', 'true');
    for (const card of cards) expect(card).toBeEmptyDOMElement();
  });
});
