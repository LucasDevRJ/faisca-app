import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ScoreField } from './score-field';

// Nota de 0 a 10 com mola no nível Vivas (#356, DEC-146). O jsdom não roda animação: o teste confere
// quando a classe da mola entra, e que o valor continua legível para o leitor de tela.
function Field({ initial = null }: { initial?: number | null }) {
  const [value, setValue] = useState<number | null>(initial);
  return <ScoreField label="Prazer" value={value} onChange={setValue} minLabel="Nenhum" maxLabel="Muito" />;
}

const number = () => screen.getByRole('status').firstElementChild as HTMLElement;

describe('ScoreField: mola da nota (#356)', () => {
  it('abrir sem nota não dá a mola, e o número mostra "—"', () => {
    render(<Field />);
    expect(number()).toHaveTextContent('—');
    expect(number()).not.toHaveClass('score-pop');
  });

  it('abrir com nota já salva (edição) também não dá a mola', () => {
    render(<Field initial={7} />);
    expect(number()).toHaveTextContent('7');
    expect(number()).not.toHaveClass('score-pop');
  });

  it('a cada nota escolhida, o número troca de elemento (recomeça a mola), igual para 0 e para 10', () => {
    render(<Field />);
    const slider = screen.getByRole('slider', { name: 'Prazer' });

    fireEvent.change(slider, { target: { value: '0' } });
    const first = number();
    expect(first).toHaveTextContent('0');
    expect(first).toHaveClass('score-pop', 'inline-block', 'origin-right');

    fireEvent.change(slider, { target: { value: '10' } });
    const second = number();
    expect(second).toHaveTextContent('10');
    expect(second).toHaveClass('score-pop');
    expect(second).not.toBe(first);
  });

  it('o leitor de tela continua com o valor: o <output> é o mesmo e o slider diz "N de 10"', () => {
    render(<Field />);
    const output = screen.getByRole('status');
    const slider = screen.getByRole('slider', { name: 'Prazer' });
    fireEvent.change(slider, { target: { value: '4' } });
    expect(screen.getByRole('status')).toBe(output);
    expect(output).toHaveAttribute('aria-live', 'polite');
    expect(output).toHaveTextContent('4');
    expect(slider).toHaveAttribute('aria-valuetext', '4 de 10');
  });
});
