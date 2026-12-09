import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { choiceCardClasses } from '../../components/ui/field-styles';
import { todayInAppZone } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import { useAccessibility } from '../profile/use-profile';
import { useSession } from '../auth/use-session';
import {
  dailyPhrase,
  phraseById,
  readPhrasesEnabled,
  savePhrase,
  savePhrasesEnabled,
  type PhraseAudience,
} from './phrases';
import { useFavoritePhrases, useToggleFavoritePhrase } from './use-favorite-phrases';

// Frase do dia no início do paciente (DEC-167) e da profissional (DEC-171). Um respiro, e não uma
// resposta ao que a pessoa registrou: não olha humor, registros nem pacientes. Some na hora ao tocar
// em "Não mostrar frases".
export function DailyPhraseCard({ userId, audience = 'patient' }: { userId: string; audience?: PhraseAudience }) {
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
  const phrase = dailyPhrase(todayInAppZone(), directLanguage, audience);

  return (
    // Estilo de citação (DEC-167): aspas grandes ao fundo, só decorativas, no canto direito para não
    // passar atrás do rótulo pequeno (contraste), e um traço pêssego.
    <section
      aria-labelledby="daily-phrase-title"
      className="relative flex flex-col gap-3 overflow-hidden rounded-lg bg-primary/15 p-4"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-4 right-3 font-heading text-8xl leading-none text-primary-text opacity-15 select-none"
      >
        &ldquo;
      </span>
      <h2 id="daily-phrase-title" className="relative text-xs font-semibold tracking-wider text-primary-text uppercase">
        Para hoje
      </h2>
      <p className="phrase-quote phrase-reveal relative font-heading text-xl leading-relaxed font-medium">{phrase.text}</p>
      <span aria-hidden="true" className="block h-0.5 w-10 rounded-full bg-accent" />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <SaveToDrawerButton phraseId={phrase.id} />
        <button
          type="button"
          className="inline-flex min-h-11 items-center text-sm text-primary-text underline underline-offset-4"
          onClick={() => {
            if (savePhrasesEnabled(userId, false)) {
              setEnabled(false);
              setHidden(true);
            }
          }}
        >
          Não mostrar frases
        </button>
      </div>
    </section>
  );
}

// Onde fica o cartão Para hoje para esta conta (DEC-171): Meus registros, Meus pacientes ou os dois.
function cardPlace(profiles: { patient: boolean; therapist: boolean } | undefined) {
  if (profiles?.patient && profiles.therapist) return 'em Meus registros ou em Meus pacientes';
  return profiles?.therapist ? 'em Meus pacientes' : 'em Meus registros';
}

// Textos da gaveta. Com Linguagem direta (DEC-076), sem a metáfora da gaveta nem "tocar você".
function drawerTexts(directLanguage: boolean, place: string) {
  return directLanguage
    ? {
        remove: 'Remover das minhas frases',
        removed: 'Frase removida das minhas frases.',
        empty: `Para guardar uma frase, use o botão Guardar frase no cartão Para hoje, ${place}.`,
      }
    : {
        remove: 'Tirar da gaveta',
        removed: 'Frase tirada da gaveta.',
        empty: `Quando uma frase fizer sentido para você, use Guardar frase no cartão Para hoje, ${place}.`,
      };
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
    </svg>
  );
}

// Guardar a frase do dia na gaveta (DEC-168). Botão de alternar: o nome fica o mesmo e o
// aria-pressed diz se ela já está guardada; o coração cheio repete isso para quem vê.
function SaveToDrawerButton({ phraseId }: { phraseId: string }) {
  const texts = drawerTexts(useAccessibility().directLanguage, '');
  const favorites = useFavoritePhrases();
  const toggle = useToggleFavoritePhrase();
  const [status, setStatus] = useState('');
  const saved = favorites.data?.phraseIds.includes(phraseId) ?? false;
  const error = toggle.error ? getApiError(toggle.error).message : null;

  return (
    <>
      <button
        type="button"
        aria-pressed={saved}
        aria-busy={toggle.isPending || undefined}
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm ${
          saved ? 'border-primary bg-primary text-on-primary' : 'border-field-border bg-surface text-text'
        }`}
        onClick={() => {
          if (toggle.isPending) return;
          setStatus('');
          toggle.mutate(
            { phraseId, save: !saved },
            {
              onSuccess: () =>
                setStatus(saved ? texts.removed : 'Guardada em Conta › Personalização › Minhas frases.'),
            },
          );
        }}
      >
        <HeartIcon filled={saved} />
        Guardar frase
      </button>
      {error && (
        <div className="basis-full">
          <Alert tone="attention">{error}</Alert>
        </div>
      )}
      <p role="status" className="basis-full text-sm text-muted empty:hidden">
        {status}
      </p>
    </>
  );
}

// Frase curta ao salvar (DEC-167, no lugar da #301). Sorteada uma vez quando aparece.
// Fora da região viva de propósito: o leitor de tela ouve só "Registro guardado.", com menos ruído.
export function SavePhrase({ userId }: { userId: string }) {
  const { directLanguage } = useAccessibility();
  const [text] = useState(() => (readPhrasesEnabled(userId) ? savePhrase(directLanguage) : ''));
  if (!text) return null;
  // O mesmo estilo de citação do cartão Para hoje, menor (DEC-167).
  return (
    <p className="phrase-reveal mt-2 flex items-start gap-1.5 font-heading text-base text-muted">
      <span aria-hidden="true" className="text-2xl leading-none text-primary-text opacity-60 select-none">
        &ldquo;
      </span>
      <span className="phrase-quote">{text}</span>
    </p>
  );
}

// Interruptor em Conta → Personalização. Só deste aparelho, como o som ao salvar. A frase ao salvar
// só existe nas telas do paciente (DEC-171): a profissional só tem a frase do dia.
export function PhrasesSetting({ userId, withSavePhrase = true }: { userId: string; withSavePhrase?: boolean }) {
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
            {withSavePhrase ? 'Uma frase por dia no início e uma frase curta ao salvar.' : 'Uma frase por dia no início.'} A
            escolha não usa seus registros. Vale só neste aparelho.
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

// Gaveta de frases em Conta › Personalização (DEC-168): só a própria pessoa vê, sem contador.
// Código que saiu da lista de frases some sem erro.
export function FavoritePhrasesSection() {
  const { data: user } = useSession();
  const texts = drawerTexts(useAccessibility().directLanguage, cardPlace(user?.profiles));
  const favorites = useFavoritePhrases();
  const toggle = useToggleFavoritePhrase();
  const [status, setStatus] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const saved = (favorites.data?.phraseIds ?? []).map(phraseById).filter((phrase) => phrase !== undefined);
  const error = toggle.error ? getApiError(toggle.error).message : null;

  return (
    <section id="minhas-frases" aria-labelledby="favorite-phrases-title" className="flex flex-col gap-3">
      <h2 ref={title} tabIndex={-1} id="favorite-phrases-title" className="text-2xl font-semibold">
        Minhas frases
      </h2>
      <p className="text-muted">As frases que você guardou no cartão Para hoje. Só você vê.</p>
      {favorites.isPending ? (
        <p className="text-muted" aria-busy="true">
          Carregando…
        </p>
      ) : favorites.isError ? (
        <Alert tone="attention">{getApiError(favorites.error).message}</Alert>
      ) : saved.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-4 text-muted">
          {texts.empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {saved.map((phrase) => (
            <li key={phrase.id} className="flex flex-col gap-1 rounded-lg border border-border bg-surface px-4 py-3">
              <p className="phrase-quote font-heading text-lg leading-relaxed">{phrase.text}</p>
              <button
                type="button"
                aria-label={`${texts.remove}: ${phrase.text}`}
                aria-busy={toggle.isPending || undefined}
                className="inline-flex min-h-11 self-start items-center text-sm text-primary-text underline underline-offset-4"
                onClick={() => {
                  if (toggle.isPending) return;
                  setStatus('');
                  toggle.mutate(
                    { phraseId: phrase.id, save: false },
                    {
                      onSuccess: () => {
                        setStatus(texts.removed);
                        // O botão some com a frase: o foco volta ao título da seção.
                        title.current?.focus();
                      },
                    },
                  );
                }}
              >
                {texts.remove}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <Alert tone="attention">{error}</Alert>}
      <p role="status" className="text-sm text-muted">
        {status}
      </p>
    </section>
  );
}
