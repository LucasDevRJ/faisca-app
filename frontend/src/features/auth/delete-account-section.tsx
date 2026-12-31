import { useId, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter, DialogForm } from '../../components/ui/dialog';
import { FieldError } from '../../components/ui/field-error';
import { choiceCardClasses } from '../../components/ui/field-styles';
import { PasswordField } from '../../components/ui/text-field';
import { accountDeletedState } from './account-deleted';
import { getApiError } from './auth-api';
import { useLinkStatus } from '../links/use-links';
import { PRACTICE_PATIENTS_PATH } from '../practice/practice-api';
import { useDeleteAccount, useSession } from './use-session';

// SPEC ("Privacidade"), DEC-035: excluir a conta apaga tudo (as cópias de segurança expiram em até 5 semanas,
// DEC-078). Fica no fim de "Conta", discreto,
// e só acontece depois de confirmar com a senha.
export function DeleteAccountSection({ isPatient }: { isPatient: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="delete-account-title" className="flex flex-col gap-3 border-t border-border pt-6">
      <h2 id="delete-account-title" className="text-2xl font-semibold">
        Excluir conta
      </h2>
      <p className="text-muted">
        Apaga sua conta e tudo o que está nela. Não dá para desfazer. Veja também o{' '}
        <Link to="/privacidade" className="font-medium text-primary-text underline underline-offset-4">
          aviso de privacidade
        </Link>
        .
      </p>
      <div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Excluir minha conta
        </Button>
      </div>
      {open && <DeleteAccountDialog isPatient={isPatient} onClose={() => setOpen(false)} />}
    </section>
  );
}

function DeleteAccountDialog({ isPatient, onClose }: { isPatient: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const deleteAccount = useDeleteAccount();
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const { data: user } = useSession();
  // Os registros de sessão são prontuário: guardar continua com ela, e a API não apaga sem esta confirmação (DEC-201).
  const notePatients = user?.practiceNotePatients ?? 0;
  // Vale para o número de fichas que ela viu: se ele mudar com a janela aberta, a confirmação é pedida de novo.
  const [keptFor, setKeptFor] = useState<number | null>(null);
  const notesKept = keptFor === notePatients;
  const [notesUnconfirmed, setNotesUnconfirmed] = useState(false);
  const keptRef = useRef<HTMLInputElement>(null);
  const keptErrorId = useId();

  const apiError = deleteAccount.error ? getApiError(deleteAccount.error) : null;
  // Senha errada aparece no campo; outros erros (conexão, muitas tentativas), no topo.
  const wrongPassword = apiError?.code === 'INVALID_PASSWORD';

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missingKept = notePatients > 0 && !notesKept;
    setNotesUnconfirmed(missingKept);
    setFieldError(password ? undefined : 'Digite sua senha para confirmar.');
    // Depois de o erro entrar na tela, para o leitor de tela ler os dois juntos.
    if (missingKept) requestAnimationFrame(() => keptRef.current?.focus());
    if (missingKept || !password) return;
    deleteAccount.mutate({ password, ...(notePatients > 0 && { practiceNotesKept: true }) }, {
      onSuccess: () => navigate('/entrar', { replace: true, state: accountDeletedState }),
    });
  }

  return (
    <Dialog
      title="Excluir sua conta?"
      description={
        <div className="flex flex-col gap-2">
          <p>Tudo isto some de vez, e não dá para recuperar:</p>
          <ul className="list-disc pl-5">
            {isPatient && <li>suas atividades, notas e observações;</li>}
            {isPatient && <li>seu Registro de Pensamentos;</li>}
            {isPatient && <li>seus Episódios de tensão;</li>}
            {isPatient && <li>suas ações;</li>}
            {isPatient && <li>sua agenda de consultas, com as pausas e os motivos;</li>}
            {(user?.isPracticeInvited || notePatients > 0) && <li>as fichas, a agenda, o financeiro e os registros do seu Consultório;</li>}
            <li>seus vínculos: quem acompanha você, ou quem você acompanha, perde o acesso na hora.</li>
          </ul>
          <p>
            As cópias de segurança, criptografadas e que não são abertas, expiram em até 5 semanas. Mandamos um e-mail
            avisando que a conta foi excluída.
          </p>
          {isPatient && <TakeABreak />}
        </div>
      }
      onClose={onClose}
    >
      <DialogForm onSubmit={handleSubmit} error={apiError && !wrongPassword ? apiError.message : null}>
        {notePatients > 0 && (
          <section aria-labelledby={`${keptErrorId}-title`} className="flex flex-col gap-3 rounded-lg border border-border bg-bg p-4">
            <h3 id={`${keptErrorId}-title`} className="font-semibold">
              Você tem registros de sessão em {notePatients} {notePatients === 1 ? 'ficha' : 'fichas'}
            </h3>
            <p>
              Guardar esses registros continua com você: o CFP pede no mínimo 5 anos, e a lei pode pedir mais. Baixe os
              PDFs antes de excluir.
            </p>
            <Link to={PRACTICE_PATIENTS_PATH}
              className="inline-flex min-h-11 items-center self-start font-medium text-primary-text underline underline-offset-4">
              Abrir o Consultório
            </Link>
            <label className={`flex min-h-11 items-center gap-3 px-3 py-2 ${choiceCardClasses}`}>
              <input ref={keptRef} type="checkbox" checked={notesKept} className="size-5 shrink-0 scroll-mb-44"
                aria-invalid={notesUnconfirmed ? true : undefined} aria-describedby={notesUnconfirmed ? keptErrorId : undefined}
                onChange={(event) => { setKeptFor(event.target.checked ? notePatients : null); setNotesUnconfirmed(false); }} />
              <span>Já guardei os registros que preciso manter</span>
            </label>
            {notesUnconfirmed && <FieldError id={keptErrorId}>Marque a caixa para confirmar que já guardou os registros.</FieldError>}
          </section>
        )}
        <PasswordField
          label="Sua senha"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldError ?? (wrongPassword ? apiError.message : undefined)}
        />
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={deleteAccount.isPending}>
            {deleteAccount.isPending ? 'Excluindo…' : 'Excluir minha conta'}
          </Button>
        </DialogFooter>
      </DialogForm>
    </Dialog>
  );
}

// Para o paciente com vínculo ativo (DEC-078): quem só quer uma pausa não precisa apagar tudo. Sem
// vínculo, não há o que desfazer, e a frase não aparece.
function TakeABreak() {
  const status = useLinkStatus();
  if (!status.data?.link) return null;
  return (
    <p>Se quiser só dar um tempo, desfaça o vínculo em Conta e volte quando quiser. Seus registros continuam aqui.</p>
  );
}
