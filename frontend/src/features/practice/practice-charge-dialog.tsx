import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { choiceCardClasses, fieldClasses } from '../../components/ui/field-styles';
import { FieldError } from '../../components/ui/field-error';
import { TextField } from '../../components/ui/text-field';
import { addDays, formatDayHeading, nowTimeInAppZone, todayInAppZone } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import { useUnsavedDialog } from '../unsaved-changes/unsaved-changes-context';
import { practiceKey } from './practice-api';
import {
  amountError, centsToInput, chargeStatusLabel, parseAmount, paymentMethodLabel, savePracticeCharge,
  type PracticeChargeInput, type PracticeChargeStatus, type PracticeFinanceEntry, type PracticePaymentMethod,
} from './practice-finance-api';

const statuses = Object.keys(chargeStatusLabel) as PracticeChargeStatus[];
const methods = Object.keys(paymentMethodLabel) as PracticePaymentMethod[];
const statusHint: Record<PracticeChargeStatus, string> = {
  PENDING: 'Entra no total a receber.',
  PAID: 'Valor, data e forma do pagamento.',
  WAIVED: 'Cortesia ou sessão que não será cobrada: fica fora das somas.',
};

export function ChargeDialog({ entry, userId, onClose, onSaved }: {
  entry: PracticeFinanceEntry;
  userId: string;
  onClose: () => void;
  onSaved: (label: string) => void;
}) {
  const today = todayInAppZone();
  const consultationDay = todayInAppZone(new Date(entry.startsAt));
  const [status, setStatus] = useState<PracticeChargeStatus>(entry.status === 'PENDING' ? 'PAID' : entry.status);
  // A receber começa em branco (vale o valor da ficha); pago começa com o valor que já aparece.
  const [amount, setAmount] = useState(centsToInput(entry.amountCents));
  const [pendingAmount, setPendingAmount] = useState('');
  const [paidOn, setPaidOn] = useState(entry.paidOn ?? today);
  const [method, setMethod] = useState<PracticePaymentMethod | ''>(entry.method ?? '');
  const [submitted, setSubmitted] = useState(false);
  const dialog = useUnsavedDialog([status, amount, pendingAmount, paidOn, method], onClose);
  const paidOnId = useId();
  const paidOnErrorId = useId();
  const methodErrorId = useId();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (input: PracticeChargeInput) => savePracticeCharge(entry.consultationId, input),
    onSettled: () => client.invalidateQueries({ queryKey: practiceKey(userId) }),
  });
  const earliest = addDays(consultationDay, -365);
  const paidAmount = parseAmount(amount);
  const ownAmount = parseAmount(pendingAmount);
  const errors = {
    amount: status === 'PAID' && (paidAmount === null || paidAmount === undefined) ? amountError : undefined,
    pendingAmount: status === 'PENDING' && ownAmount === undefined ? amountError : undefined,
    paidOn: status === 'PAID' && (!paidOn || paidOn > today || paidOn < earliest)
      ? 'Escolha uma data até hoje e no máximo um ano antes da consulta.' : undefined,
    method: status === 'PAID' && !method ? 'Escolha a forma de pagamento.' : undefined,
  };
  const apiError = save.isError ? getApiError(save.error) : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || save.isPending) return;
    const input: PracticeChargeInput = status === 'PAID'
      ? { status, amountCents: paidAmount!, paidOn, method: method as PracticePaymentMethod }
      : status === 'PENDING' ? { status, amountCents: ownAmount ?? null } : { status };
    const label = status === 'PAID' ? 'Pagamento registrado.' : status === 'WAIVED' ? 'Consulta marcada sem cobrança.' : 'Consulta a receber.';
    save.mutate(input, { onSuccess: () => onSaved(label) });
  }

  const shown = (key: keyof typeof errors) => (submitted ? errors[key] : undefined);
  const paidOnError = shown('paidOn') ?? apiError?.fields.paidOn;
  return (
    <Dialog title="Pagamento da consulta" {...dialog}
      description={<span className="[overflow-wrap:anywhere]">{entry.name} · {formatDayHeading(consultationDay)}, {nowTimeInAppZone(new Date(entry.startsAt))}</span>}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        {apiError && <Alert tone="attention">{apiError.message}</Alert>}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-medium">Situação</legend>
          {statuses.map((value) => (
            <label key={value} className={`flex min-h-11 items-start gap-3 p-3 ${choiceCardClasses}`}>
              <input type="radio" name="status" value={value} checked={status === value} onChange={() => setStatus(value)} className="mt-1" />
              <span className="flex flex-col">
                <span className="font-medium">{chargeStatusLabel[value]}</span>
                <span className="text-sm text-muted">{statusHint[value]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {status === 'PAID' && (
          <>
            <TextField label="Valor pago (R$)" inputMode="decimal" autoComplete="off" value={amount} placeholder="150,00"
              onChange={(event) => setAmount(event.target.value)} error={shown('amount') ?? apiError?.fields.amountCents} />
            <div className="flex flex-col gap-1.5">
              <label htmlFor={paidOnId} className="font-medium">Data do pagamento</label>
              <input id={paidOnId} type="date" className={`${fieldClasses} min-h-11`} value={paidOn} min={earliest} max={today}
                aria-invalid={!!paidOnError} aria-describedby={paidOnError ? paidOnErrorId : undefined}
                onChange={(event) => setPaidOn(event.target.value)} />
              {paidOnError && <FieldError id={paidOnErrorId}>{paidOnError}</FieldError>}
            </div>
            <fieldset className="flex flex-col gap-2" aria-describedby={shown('method') ? methodErrorId : undefined}>
              <legend className="mb-2 font-medium">Forma de pagamento</legend>
              <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
                {methods.map((value) => (
                  <label key={value} className={`flex min-h-11 min-w-0 items-center gap-3 px-3 ${choiceCardClasses}`}>
                    <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{paymentMethodLabel[value]}</span>
                  </label>
                ))}
              </div>
              {shown('method') && <FieldError id={methodErrorId}>{shown('method')!}</FieldError>}
            </fieldset>
          </>
        )}
        {status === 'PENDING' && (
          <TextField label="Valor desta consulta (opcional)" inputMode="decimal" autoComplete="off" value={pendingAmount}
            placeholder="150,00" hint="Em branco, vale o valor da sessão da ficha."
            onChange={(event) => setPendingAmount(event.target.value)} error={shown('pendingAmount') ?? apiError?.fields.amountCents} />
        )}
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={dialog.onClose} disabled={save.isPending}>Cancelar</Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar'}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
