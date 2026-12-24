import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import { Button } from '../components/ui/button';
import { choiceCardClasses } from '../components/ui/field-styles';
import { useAccessibility } from '../features/profile/use-profile';
import { shuffleExamples, type PracticeExample } from '../features/thinking-practice/practice-examples';
import {
  PRACTICE_SOURCES,
  THINKING_PATTERNS,
  patternById,
  type ThinkingPatternId,
} from '../features/thinking-practice/thinking-patterns';

type Phase = 'question' | 'explanation' | 'paused' | 'done';
type FocusTarget = 'card' | 'explanation' | 'paused' | 'done' | null;

const cardClasses = 'flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-soft sm:p-7';
const headingFocus = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

// Nos exemplos sem padrão forte, não dizemos que o padrão "aparece": só explicamos o que é.
function extrasIntro(count: number, reasonable: boolean) {
  const one = count === 1;
  if (reasonable) return one ? 'Este é o padrão que você marcou.' : 'Estes são os padrões que você marcou.';
  return one ? 'Este padrão aparece pouco neste exemplo.' : 'Estes padrões aparecem pouco neste exemplo.';
}

function joinNames(ids: readonly ThinkingPatternId[]) {
  const names = ids.map((id) => patternById(id).name);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

// "Praticar" (#531, DEC-188): treino de reconhecer padrões de pensamento com exemplos inventados.
// Para qualquer perfil com sessão. Sem placar, sem contador e sem gravar nada: a ordem sorteada e
// as escolhas vivem só no estado desta tela e somem ao sair.
export function ThinkingPracticePage() {
  const { directLanguage } = useAccessibility();
  const [order, setOrder] = useState<PracticeExample[]>(() => shuffleExamples());
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<ThinkingPatternId[]>([]);
  const [unsure, setUnsure] = useState(false);
  const [phase, setPhase] = useState<Phase>('question');
  const [focusTarget, setFocusTarget] = useState<FocusTarget>(null);
  const cardHeading = useRef<HTMLHeadingElement>(null);
  const explanationHeading = useRef<HTMLHeadingElement>(null);
  const pausedHeading = useRef<HTMLHeadingElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);

  // Foco no lugar certo depois de cada passo (o botão que a pessoa tocou some da tela).
  useEffect(() => {
    const target = {
      card: cardHeading,
      explanation: explanationHeading,
      paused: pausedHeading,
      done: doneHeading,
    }[focusTarget ?? 'card'];
    if (focusTarget) target.current?.focus();
  }, [focusTarget, index, phase]);

  const example = order[index];
  const previous = index > 0 ? order[index - 1] : undefined;
  const pairIntro = example?.after && previous?.id === example.after;

  function toggle(id: ThinkingPatternId, checked: boolean) {
    setUnsure(false);
    setSelected((current) => (checked ? [...current, id] : current.filter((item) => item !== id)));
  }

  function toggleUnsure(checked: boolean) {
    setUnsure(checked);
    if (checked) setSelected([]);
  }

  function showCard(nextIndex: number, nextOrder = order) {
    setOrder(nextOrder);
    setIndex(nextIndex);
    setSelected([]);
    setUnsure(false);
    setPhase('question');
    setFocusTarget('card');
  }

  function next() {
    if (index + 1 >= order.length) {
      setPhase('done');
      setFocusTarget('done');
      return;
    }
    showCard(index + 1);
  }

  function restart() {
    showCard(0, shuffleExamples());
  }

  const intro = directLanguage
    ? 'Treino com exemplos inventados. Não tem nota, não tem certo ou errado e nada do que você escolher fica guardado.'
    : 'Um treino curto, com exemplos inventados. Não vale nota, não tem certo ou errado e não guarda nada do que você escolher. Serve para conhecer alguns padrões de pensamento que quase todo mundo tem.';

  return (
    <>
      <section className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold sm:text-4xl">Aprender e praticar</h1>
        <p className="text-muted sm:text-lg">{intro}</p>
        <p className="text-sm text-muted">Material educativo. Não substitui a terapia.</p>
      </section>

      {phase === 'paused' && (
        <section aria-labelledby="practice-paused" className={cardClasses}>
          <h2 id="practice-paused" ref={pausedHeading} tabIndex={-1} className={`text-2xl font-semibold ${headingFocus}`}>
            {directLanguage ? 'Treino encerrado' : 'Combinado'}
          </h2>
          <p className="text-muted">
            {directLanguage
              ? 'Você pode voltar em Praticar quando quiser.'
              : 'Os exemplos ficam aqui, em Praticar, para quando você quiser voltar.'}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap">
            <Button onClick={next}>Mais um exemplo</Button>
            <Link to="/" className="inline-flex min-h-11 items-center justify-center font-medium text-primary-text underline underline-offset-4">
              Voltar ao início
            </Link>
          </div>
        </section>
      )}

      {phase === 'done' && (
        <section aria-labelledby="practice-done" className={cardClasses}>
          <h2 id="practice-done" ref={doneHeading} tabIndex={-1} className={`text-2xl font-semibold ${headingFocus}`}>
            {directLanguage ? 'Fim dos exemplos' : 'Esses foram todos os exemplos por enquanto'}
          </h2>
          <p className="text-muted">
            {directLanguage ? 'Você pode ver os exemplos de novo, em outra ordem.' : 'Quer ver de novo? Eles vêm em outra ordem.'}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap">
            <Button onClick={restart}>Ver de novo</Button>
            <Link to="/" className="inline-flex min-h-11 items-center justify-center font-medium text-primary-text underline underline-offset-4">
              Voltar ao início
            </Link>
          </div>
        </section>
      )}

      {(phase === 'question' || phase === 'explanation') && example && (
        <section aria-labelledby="practice-card" className={cardClasses}>
          <h2 id="practice-card" ref={cardHeading} tabIndex={-1} className={`text-2xl font-semibold ${headingFocus}`}>
            Que pensamento é esse?
          </h2>
          {pairIntro && (
            <p className="text-sm font-medium text-primary-text">
              {directLanguage ? 'A situação é a mesma do exemplo anterior. O pensamento é outro.' : 'Mesma situação, outro pensamento.'}
            </p>
          )}
          <div className="flex flex-col gap-2 rounded-md bg-bg p-4">
            <p className="break-words">
              <span className="font-semibold">Situação: </span>
              {example.situation}
            </p>
            <p className="break-words">
              <span className="font-semibold">Pensamento: </span>
              {example.thought}
            </p>
          </div>

          {phase === 'question' && (
            <>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 font-semibold">Que padrões podem aparecer nesse pensamento?</legend>
                <p className="mb-1 text-sm text-muted">Pode marcar mais de um, nenhum ou "Não tenho certeza".</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {THINKING_PATTERNS.map((pattern) => (
                    <label
                      key={pattern.id}
                      className={`flex min-h-11 items-center gap-3 p-3 has-focus-visible:outline-2 has-focus-visible:outline-primary ${choiceCardClasses}`}
                    >
                      <input
                        type="checkbox"
                        checked={selected.includes(pattern.id)}
                        onChange={(event) => toggle(pattern.id, event.target.checked)}
                      />
                      <span>{pattern.name}</span>
                    </label>
                  ))}
                  <label
                    className={`flex min-h-11 items-center gap-3 p-3 has-focus-visible:outline-2 has-focus-visible:outline-primary ${choiceCardClasses}`}
                  >
                    <input type="checkbox" checked={unsure} onChange={(event) => toggleUnsure(event.target.checked)} />
                    <span>Não tenho certeza</span>
                  </label>
                </div>
              </fieldset>
              <div className="grid grid-cols-1 sm:flex">
                <Button
                  onClick={() => {
                    setPhase('explanation');
                    setFocusTarget('explanation');
                  }}
                >
                  Ver explicação
                </Button>
              </div>
            </>
          )}

          {phase === 'explanation' && (
            <Explanation
              example={example}
              selected={selected}
              unsure={unsure}
              directLanguage={directLanguage}
              headingRef={explanationHeading}
              onNext={next}
              onPause={() => {
                setPhase('paused');
                setFocusTarget('paused');
              }}
            />
          )}
        </section>
      )}

      <details className="text-sm text-muted">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium">De onde vêm esses textos</summary>
        <p className="mt-1">
          Os padrões e as explicações seguem fontes da Terapia Cognitivo-Comportamental, escritos com palavras do Faísca:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {PRACTICE_SOURCES.map((source) => (
            <li key={source}>{source}</li>
          ))}
        </ul>
      </details>
    </>
  );
}

type ExplanationProps = {
  example: PracticeExample;
  selected: ThinkingPatternId[];
  unsure: boolean;
  directLanguage: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onNext: () => void;
  onPause: () => void;
};

function Explanation({ example, selected, unsure, directLanguage, headingRef, onNext, onPause }: ExplanationProps) {
  const reasonable = example.main.length === 0;
  const firstPattern = example.main[0];
  const question = example.question ?? (firstPattern ? patternById(firstPattern).question : undefined);
  // Marcados que a explicação não cita (DEC-189): ganham a definição, sem certo nem errado.
  const extras = selected.filter((id) => !example.main.includes(id) && !example.also.includes(id));
  const describe = (id: ThinkingPatternId) => {
    const pattern = patternById(id);
    return directLanguage ? pattern.directExplanation : pattern.explanation;
  };

  return (
    <div className="flex flex-col gap-4 border-t border-border pt-4">
      <h3 ref={headingRef} tabIndex={-1} className={`text-xl font-semibold ${headingFocus}`}>
        Explicação
      </h3>

      {/* O que a pessoa marcou aparece em tom neutro: sem certo, errado ou cor de acerto. */}
      <p className="text-sm text-muted">
        {unsure
          ? directLanguage
            ? 'Você marcou: Não tenho certeza. Isso é normal: um pensamento pode ter mais de um padrão, ou nenhum.'
            : 'Tudo bem não ter certeza. Muitas vezes um mesmo pensamento mistura mais de um padrão, ou nenhum.'
          : selected.length > 0
            ? `Você marcou: ${joinNames(selected)}.`
            : 'Você não marcou nenhum padrão.'}
      </p>

      {reasonable ? (
        <div className="flex flex-col gap-2">
          <h4 className="font-semibold">Nem todo pensamento difícil é um padrão</h4>
          <p>{directLanguage ? example.directExplanation : example.explanation}</p>
          {!directLanguage && (
            <p className="text-muted">Às vezes um pensamento difícil mostra que algo importa para você ou pede um passo prático.</p>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <h4 className="font-semibold">Padrões que aparecem</h4>
            <p>{directLanguage ? example.directExplanation : example.explanation}</p>
            <dl className="flex flex-col gap-2">
              {example.main.map((id) => (
                <div key={id}>
                  <dt className="font-medium">{patternById(id).name}</dt>
                  <dd className="text-muted">{describe(id)}</dd>
                </div>
              ))}
            </dl>
          </div>
          {example.also.length > 0 && (
            <div className="flex flex-col gap-2">
              <h4 className="font-semibold">Também faz sentido</h4>
              <dl className="flex flex-col gap-2">
                {example.also.map((id) => (
                  <div key={id}>
                    <dt className="font-medium">{patternById(id).name}</dt>
                    <dd className="text-muted">{describe(id)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </>
      )}

      {extras.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="font-semibold">Sobre o que mais você marcou</h4>
          <p>{extrasIntro(extras.length, reasonable)}</p>
          <dl className="flex flex-col gap-2">
            {extras.map((id) => (
              <div key={id}>
                <dt className="font-medium">{patternById(id).name}</dt>
                <dd className="text-muted">{describe(id)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {question && (
        <div className="flex flex-col gap-1">
          <h4 className="font-semibold">{directLanguage ? 'Pergunta' : 'Para pensar'}</h4>
          <p>{question}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap">
        <Button onClick={onNext}>Mais um exemplo</Button>
        <Button variant="secondary" onClick={onPause}>
          {directLanguage ? 'Encerrar' : 'Por hoje é só'}
        </Button>
      </div>
    </div>
  );
}
