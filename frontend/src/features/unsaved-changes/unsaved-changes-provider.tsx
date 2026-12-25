import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { useBlocker, type BlockerFunction } from 'react-router';
import { ConfirmDiscardDialog } from './confirm-discard-dialog';
import { UnsavedChangesContext, type UnsavedChanges } from './unsaved-changes-context';

// Guardião único das saídas com algo não salvo (DEC-190): o React Router aceita um bloqueio por vez,
// então ele mora na moldura do app, e os formulários só informam se mudaram. Quando a sessão termina,
// a moldura sai junto e a ida para a tela de entrar não é barrada.
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const dirtyForms = useRef(new Set<string>());
  const skipNext = useRef(false);
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);

  const shouldBlock = useCallback<BlockerFunction>(({ currentLocation, nextLocation }) => {
    if (skipNext.current) {
      skipNext.current = false;
      return false;
    }
    // Só o # mudou: a tela, e o formulário, continuam os mesmos.
    const sameScreen = currentLocation.pathname === nextLocation.pathname && currentLocation.search === nextLocation.search;
    return !sameScreen && dirtyForms.current.size > 0;
  }, []);
  const blocker = useBlocker(shouldBlock);

  const value = useMemo<UnsavedChanges>(
    () => ({
      report: (id, dirty) => {
        if (dirty) dirtyForms.current.add(id);
        else dirtyForms.current.delete(id);
        // O salvamento terminou com a pergunta aberta: não há mais o que perder.
        if (dirtyForms.current.size === 0) setPendingLeave(null);
      },
      confirmLeave: (leave) => {
        if (dirtyForms.current.size > 0) setPendingLeave(() => leave);
        else leave();
      },
      allowNext: () => {
        skipNext.current = true;
      },
    }),
    [],
  );

  const blocked = blocker.state === 'blocked';

  function stay() {
    setPendingLeave(null);
    if (blocker.state === 'blocked') blocker.reset();
  }

  function leave() {
    setPendingLeave(null);
    if (blocker.state === 'blocked') blocker.proceed();
    else pendingLeave?.();
  }

  return (
    <UnsavedChangesContext value={value}>
      {children}
      {(blocked || pendingLeave) && <ConfirmDiscardDialog onStay={stay} onLeave={leave} />}
    </UnsavedChangesContext>
  );
}
