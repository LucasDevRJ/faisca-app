import { useId, useState, type CSSProperties } from 'react';
import { FieldError } from './field-error';

type ScoreFieldProps = {
  label: string;
  // null = ainda não escolhida. O slider não "sugere" um valor: a pessoa precisa mexer.
  value: number | null;
  onChange: (value: number) => void;
  minLabel: string;
  maxLabel: string;
  // Explicação curta embaixo do rótulo (ex.: o que a nota cobre).
  hint?: string;
  error?: string;
};

// Nota inteira de 0 a 10 (SPEC). Slider grande com legendas nos extremos (frontend/CLAUDE.md).
// A cor do número varia só em intensidade, na escala de sálvia; nunca vermelho/verde.
export function ScoreField({ label, value, onChange, minLabel, maxLabel, hint, error }: ScoreFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const legendId = `${id}-legend`;
  const hintId = `${id}-hint`;
  // Só depois que a pessoa mexe: abrir um formulário com nota já salva não dá a mola (#356).
  const [touched, setTouched] = useState(false);
  const choose = (next: number) => {
    setTouched(true);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="min-w-0 font-medium break-words">
          {label}
        </label>
        <output htmlFor={id} className="font-heading text-2xl font-bold tabular-nums" aria-live="polite">
          {/* A chave troca a cada nota e recomeça a mola do nível Vivas (#356, DEC-146): o número
              cresce, encolhe e assenta, igual para qualquer nota. O <output> fica montado, então o
              leitor de tela continua anunciando o valor normalmente. */}
          {/* origin-right: o número encosta na borda direita e cresce para dentro, sem ser cortado
              numa janela ou cartão com rolagem. */}
          <span
            key={value ?? 'vazio'}
            className={`inline-block origin-right ${touched && value !== null ? 'score-pop' : ''}`}
          >
            {value ?? '—'}
          </span>
        </output>
      </div>
      {hint && (
        <p id={hintId} className="-mt-2 text-sm text-muted">
          {hint}
        </p>
      )}
      <input
        id={id}
        type="range"
        min={0}
        max={10}
        step={1}
        // Sem valor escolhido, o polegar fica no meio, mas a tela mostra "—" até a pessoa mexer.
        value={value ?? 5}
        onChange={(e) => choose(Number(e.target.value))}
        // Clicar no polegar sem arrastar também conta como escolha do valor do meio.
        // (No teclado, as setas já disparam o onChange.)
        onPointerUp={(e) => value === null && choose(Number(e.currentTarget.value))}
        aria-valuetext={value === null ? 'ainda não escolhida' : `${value} de 10`}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint && hintId, legendId, error && errorId].filter(Boolean).join(' ')}
        data-empty={value === null ? '' : undefined}
        // Quanto do trilho aparece preenchido (ver .score-range no index.css).
        style={{ '--fill': `${(value ?? 0) * 10}%` } as CSSProperties}
        className="score-range"
      />
      <div id={legendId} className="flex justify-between text-sm text-muted">
        <span>0 · {minLabel}</span>
        <span>10 · {maxLabel}</span>
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
