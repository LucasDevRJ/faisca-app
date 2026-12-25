import { createContext, useContext, useEffect, useId, useState } from 'react';
import { useNavigate, type NavigateOptions } from 'react-router';

export type UnsavedChanges = {
  // Cada formulário aberto informa aqui se tem algo ainda não salvo.
  report: (id: string, dirty: boolean) => void;
  // Roda a ação na hora ou, com algo não salvo, só depois do "Sair sem salvar".
  confirmLeave: (leave: () => void) => void;
  // Deixa passar a próxima navegação sem perguntar.
  allowNext: () => void;
};

// Fora da moldura do app (ex.: um formulário sozinho num teste), nada é bloqueado.
export const UnsavedChangesContext = createContext<UnsavedChanges>({
  report: () => undefined,
  confirmLeave: (leave) => leave(),
  allowNext: () => undefined,
});

// Compara sem os espaços das pontas: escrever e apagar tudo volta a "nada mudou".
function snapshotOf(values: unknown) {
  return JSON.stringify(values, (_key, value: unknown) => (typeof value === 'string' ? value.trim() : value));
}

// Avisa que o formulário mudou desde que abriu (DEC-190). Passe só o que a pessoa preenche, sempre na
// mesma ordem; nada disso é guardado no aparelho.
export function useUnsavedChanges(values: unknown): boolean {
  const current = snapshotOf(values);
  const [initial] = useState(current);
  const dirty = current !== initial;
  useReportUnsaved(dirty);
  return dirty;
}

// Para um texto que já se sabe não estar salvo, sem comparar com o começo.
export function useReportUnsaved(dirty: boolean) {
  const id = useId();
  const { report } = useContext(UnsavedChangesContext);

  useEffect(() => {
    report(id, dirty);
    return () => report(id, false);
  }, [id, dirty, report]);

  // Fechar ou recarregar a aba: só o navegador pode perguntar, com o texto dele.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}

// Uma janela com formulário (DEC-191): passe o resultado para o Dialog e use o mesmo onClose no
// Cancelar. Só olha o próprio formulário: um texto na página de trás não faz esta janela perguntar.
export function useGuardedDialog(unsaved: boolean, onClose: () => void) {
  const confirmLeave = useConfirmLeave();
  // Quem abriu a janela. O navegador só devolve o foco quando o próprio <dialog> se fecha.
  const [opener] = useState(() => document.activeElement);

  function close() {
    onClose();
    requestAnimationFrame(() => {
      if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    });
  }

  return { unsaved, onClose: () => (unsaved ? confirmLeave(close) : close()) };
}

export function useUnsavedDialog(values: unknown, onClose: () => void) {
  return useGuardedDialog(useUnsavedChanges(values), onClose);
}

export function useConfirmLeave() {
  return useContext(UnsavedChangesContext).confirmLeave;
}

// Para ir a outra tela depois de salvar ou de sair da conta: o formulário ainda está montado e
// preenchido nessa hora, e a pergunta não faria sentido.
export function useNavigateWithoutAsking() {
  const navigate = useNavigate();
  const { allowNext } = useContext(UnsavedChangesContext);
  return (to: string, options?: NavigateOptions) => {
    allowNext();
    void navigate(to, options);
  };
}
