import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { TextAreaField, TextField } from '../../components/ui/text-field';
import { getApiError } from '../auth/auth-api';
import { useConfirmLeave, useUnsavedChanges } from '../unsaved-changes/unsaved-changes-context';
import { practiceKey, savePracticePatient, type PracticePatient, type PracticePatientInput } from './practice-api';
import { amountError, centsToInput, parseAmount } from './practice-finance-api';

export function PracticePatientForm({ patient, userId, onCancel, onSaved }: {
  patient?: PracticePatient;
  userId: string;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const [name, setName] = useState(patient?.name ?? '');
  const [contact, setContact] = useState(patient?.contact ?? '');
  const [observation, setObservation] = useState(patient?.observation ?? '');
  const [fee, setFee] = useState(centsToInput(patient?.sessionFeeCents ?? null));
  const [submitted, setSubmitted] = useState(false);
  useUnsavedChanges([name, contact, observation, fee]);
  const confirmLeave = useConfirmLeave();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { form.current?.querySelector('input')?.focus(); }, []);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (input: PracticePatientInput) => savePracticePatient(input, patient?.id),
    gcTime: 0,
    onSettled: () => client.invalidateQueries({ queryKey: practiceKey(userId) }),
  });
  const nameError = !name.trim() ? 'Informe o nome ou apelido.'
    : name.trim().length > 120 ? 'Use até 120 caracteres.' : undefined;
  const contactError = contact.trim().length > 160 ? 'Use até 160 caracteres.' : undefined;
  const observationError = observation.trim().length > 300 ? 'Use até 300 caracteres.' : undefined;
  const feeCents = parseAmount(fee);
  const feeError = feeCents === undefined ? amountError : undefined;
  const apiError = save.isError ? getApiError(save.error) : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (nameError || contactError || observationError || feeError || save.isPending) return;
    save.mutate({
      name: name.trim(), contact: contact.trim() || null, observation: observation.trim() || null, sessionFeeCents: feeCents ?? null,
    }, { onSuccess: onSaved });
  }

  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-5">
      <h2 className="text-2xl font-semibold">{patient ? 'Editar ficha' : 'Nova ficha'}</h2>
      <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-4">
        {apiError && <Alert tone="attention">{apiError.message}</Alert>}
        <TextField label="Nome ou apelido" required value={name} onChange={(event) => setName(event.target.value)}
          error={(submitted ? nameError : undefined) ?? apiError?.fields.name} autoComplete="off" />
        <TextField label="Contato (opcional)" placeholder="Telefone ou e-mail" value={contact} autoComplete="off"
          onChange={(event) => setContact(event.target.value)}
          error={(submitted ? contactError : undefined) ?? apiError?.fields.contact} />
        <TextAreaField label="Observação curta (opcional)" value={observation} rows={3} limit={300}
          hint="Por exemplo, como a pessoa prefere confirmar um horário."
          onChange={(event) => setObservation(event.target.value)}
          error={(submitted ? observationError : undefined) ?? apiError?.fields.observation} />
        <TextField label="Valor da sessão (opcional)" inputMode="decimal" placeholder="150,00" value={fee} autoComplete="off"
          hint="Em reais. Vale para as consultas a receber desta ficha no Financeiro."
          onChange={(event) => setFee(event.target.value)}
          error={(submitted ? feeError : undefined) ?? apiError?.fields.sessionFeeCents} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar ficha'}</Button>
          <Button type="button" variant="secondary" onClick={() => confirmLeave(onCancel)} disabled={save.isPending}>Cancelar</Button>
        </div>
      </form>
    </section>
  );
}
