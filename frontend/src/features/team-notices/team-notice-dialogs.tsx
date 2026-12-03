import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { Dialog, DialogActions, DialogFooter, DialogForm } from '../../components/ui/dialog';
import { TextAreaField } from '../../components/ui/text-field';
import { TEAM_NOTICE_MAX, teamNoticeApiMessage, teamNoticeBodyError, type TeamNotice } from './team-notices-api';
import { useDeleteTeamNotice, useUpdateTeamNotice } from './use-team-notices';

export function EditTeamNoticeDialog({
  notice,
  onClose,
}: {
  notice: TeamNotice;
  onClose: (saved: boolean) => void;
}) {
  const update = useUpdateTeamNotice();
  const [body, setBody] = useState(notice.body);
  const [fieldError, setFieldError] = useState<string>();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = teamNoticeBodyError(body);
    setFieldError(error);
    if (error) return;
    update.mutate({ id: notice.id, body: body.trim() }, { onSuccess: () => onClose(true) });
  }

  return (
    <Dialog
      title="Editar aviso da equipe"
      description="A mudança aparece para todas as profissionais."
      onClose={() => onClose(false)}
    >
      <DialogForm onSubmit={handleSubmit} error={update.error ? teamNoticeApiMessage(update.error) : null}>
        <TextAreaField
          label="Aviso"
          rows={6}
          limit={TEAM_NOTICE_MAX}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          error={fieldError}
        />
        <DialogActions submitLabel="Salvar" pending={update.isPending} onCancel={() => onClose(false)} />
      </DialogForm>
    </Dialog>
  );
}

export function DeleteTeamNoticeDialog({
  notice,
  onClose,
}: {
  notice: TeamNotice;
  onClose: (deleted: boolean) => void;
}) {
  const remove = useDeleteTeamNotice();

  return (
    <Dialog
      title="Apagar este aviso?"
      description="Ele some para todas as profissionais. Não dá para desfazer."
      onClose={() => onClose(false)}
    >
      <DialogForm
        onSubmit={(event) => {
          event.preventDefault();
          remove.mutate(notice.id, { onSuccess: () => onClose(true) });
        }}
        error={remove.error ? teamNoticeApiMessage(remove.error) : null}
      >
        <DialogFooter>
          <Button variant="secondary" onClick={() => onClose(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={remove.isPending}>
            {remove.isPending ? 'Apagando…' : 'Apagar aviso'}
          </Button>
        </DialogFooter>
      </DialogForm>
    </Dialog>
  );
}
