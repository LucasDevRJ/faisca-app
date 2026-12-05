import { useState } from 'react';
import { Alert } from '../../components/ui/alert';
import { choiceCardClasses } from '../../components/ui/field-styles';
import { getApiError } from '../auth/auth-api';
import { useSession } from '../auth/use-session';
import { useSetTipsDisabled } from './use-tips';

// Preferência "Não mostrar mais dicas" em Conta → Notificações (DEC-163, issue #153).
export function TipsPreferenceSetting() {
  const { data: user } = useSession();
  const update = useSetTipsDisabled();
  const [status, setStatus] = useState('');
  const disabled = Boolean(user?.tipsDisabled);
  const apiError = update.error ? getApiError(update.error) : null;

  return (
    <section id="dicas" tabIndex={-1} aria-labelledby="tips-preference-title" className="flex flex-col gap-3">
      <h2 id="tips-preference-title" className="text-2xl font-semibold">
        Dicas do app
      </h2>
      <p className="text-muted">
        Cartões discretos que apresentam recursos do Faísca no momento certo (no máximo um por dia, nunca no meio de um
        formulário).
      </p>
      {apiError && <Alert tone="attention">{apiError.message}</Alert>}
      <label
        className={`flex min-h-11 items-start gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft ${choiceCardClasses} ${update.isPending ? 'cursor-wait opacity-70' : ''}`}
      >
        <input
          type="checkbox"
          checked={disabled}
          disabled={update.isPending}
          aria-labelledby="tips-disabled-label"
          aria-describedby="tips-disabled-hint"
          className="mt-0.5"
          onChange={(event) => {
            if (update.isPending) return;
            const next = event.target.checked;
            setStatus('');
            update.mutate(next, {
              onSuccess: () =>
                setStatus(
                  next
                    ? 'Pronto, as dicas do app foram desligadas.'
                    : 'Pronto, as dicas do app voltaram a aparecer.',
                ),
            });
          }}
        />
        <span className="flex flex-col">
          <span id="tips-disabled-label" className="font-medium">
            Não mostrar mais dicas
          </span>
          <span id="tips-disabled-hint" className="text-sm text-muted">
            Desligado por padrão. Você pode mudar esta escolha quando quiser; isso não afeta o card de Novidades nem os
            avisos de privacidade.
          </span>
        </span>
      </label>
      <p role="status" className="text-sm text-muted">
        {status}
      </p>
    </section>
  );
}
