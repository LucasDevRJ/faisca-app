import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { choiceCardClasses } from '../../components/ui/field-styles';
import { todayInAppZone } from '../activities/week';
import { useAccessibility } from '../profile/use-profile';
import { dailyPhrase, readPhrasesEnabled, savePhrase, savePhrasesEnabled } from './phrases';

// Frase do dia no início do paciente (DEC-167). Um respiro, e não uma resposta ao que a pessoa
// registrou: não olha humor nem registros. Some na hora ao tocar em "Não mostrar frases".
export function DailyPhraseCard({ userId }: { userId: string }) {
  const { directLanguage } = useAccessibility();
  const [enabled, setEnabled] = useState(() => readPhrasesEnabled(userId));
  const [hidden, setHidden] = useState(false);
  const notice = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (hidden) notice.current?.focus();
  }, [hidden]);

  if (hidden) {
    return (
      // O botão some: o foco vai para a confirmação, que diz onde ligar de novo.
      <p ref={notice} tabIndex={-1} role="status" className="text-sm text-muted">
        Pronto, as frases não aparecem mais. Para ver de novo, ligue em{' '}
        <Link to="/conta/personalizacao#frases" className="text-primary-text underline underline-offset-4">
          Conta › Personalização
        </Link>
        .
      </p>
    );
  }
  if (!enabled) return null;

  return (
    <section aria-labelledby="daily-phrase-title" className="flex flex-col gap-2 rounded-lg bg-primary/15 p-4">
      <h2 id="daily-phrase-title" className="text-sm font-medium text-primary-text">
        Para hoje
      </h2>
      <p className="font-heading text-lg leading-relaxed">
        {dailyPhrase(todayInAppZone(), directLanguage)}
      </p>
      <button
        type="button"
        className="inline-flex min-h-11 self-start items-center text-sm text-primary-text underline underline-offset-4"
        onClick={() => {
          if (savePhrasesEnabled(userId, false)) {
            setEnabled(false);
            setHidden(true);
          }
        }}
      >
        Não mostrar frases
      </button>
    </section>
  );
}

// Frase curta ao salvar (DEC-167, no lugar da #301). Sorteada uma vez quando aparece.
// Fora da região viva de propósito: o leitor de tela ouve só "Registro guardado.", com menos ruído.
export function SavePhrase({ userId }: { userId: string }) {
  const { directLanguage } = useAccessibility();
  const [text] = useState(() => (readPhrasesEnabled(userId) ? savePhrase(directLanguage) : ''));
  if (!text) return null;
  return <p className="mt-2 font-heading text-base text-muted">{text}</p>;
}

// Interruptor em Conta → Personalização. Só deste aparelho, como o som ao salvar.
export function PhrasesSetting({ userId }: { userId: string }) {
  const [enabled, setEnabled] = useState(() => readPhrasesEnabled(userId));
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);

  return (
    <section id="frases" tabIndex={-1} aria-labelledby="phrases-setting-title" className="flex flex-col gap-3">
      <h2 id="phrases-setting-title" className="text-2xl font-semibold">
        Frases de acolhimento
      </h2>
      <label className={`flex min-h-11 items-start gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft ${choiceCardClasses}`}>
        <input
          type="checkbox"
          checked={enabled}
          aria-labelledby="phrases-setting-label"
          aria-describedby="phrases-setting-hint"
          className="mt-0.5"
          onChange={(event) => {
            const next = event.target.checked;
            if (!savePhrasesEnabled(userId, next)) {
              setFailed(true);
              setStatus('');
              return;
            }
            setFailed(false);
            setEnabled(next);
            setStatus(next ? 'Pronto, as frases voltaram a aparecer.' : 'Pronto, as frases não aparecem mais.');
          }}
        />
        <span className="flex flex-col">
          <span id="phrases-setting-label" className="font-medium">
            Mostrar frases de acolhimento
          </span>
          <span id="phrases-setting-hint" className="text-sm text-muted">
            Uma frase por dia no início e uma frase curta ao salvar. A escolha não usa seus registros. Vale só neste
            aparelho.
          </span>
        </span>
      </label>
      {failed && <Alert tone="attention">Não foi possível guardar a escolha neste navegador.</Alert>}
      <p role="status" className="text-sm text-muted">
        {status}
      </p>
    </section>
  );
}
