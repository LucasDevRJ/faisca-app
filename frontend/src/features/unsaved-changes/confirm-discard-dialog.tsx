import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { useAccessibility } from '../profile/use-profile';

const TEXT = {
  title: 'Sair sem salvar?',
  description: 'O que você preencheu ainda não foi guardado. Se sair agora, vai se perder.',
  stay: 'Continuar preenchendo',
  leave: 'Sair sem salvar',
};

// Literal: "descartar o registro" pareceria apagar o que já estava salvo.
const DIRECT_TEXT = {
  title: 'Sair sem salvar?',
  description: 'As mudanças não foram salvas. Se você sair, elas serão perdidas.',
  stay: 'Voltar ao formulário',
  leave: 'Sair sem salvar',
};

// Pergunta antes de descartar o que foi preenchido (DEC-190). O foco e o destaque ficam no botão que
// mantém o registro, e o Esc faz o mesmo que ele.
export function ConfirmDiscardDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const { directLanguage } = useAccessibility();
  const text = directLanguage ? DIRECT_TEXT : TEXT;
  const stayRef = useRef<HTMLButtonElement>(null);
  // Onde a pessoa estava (o campo ou o botão que tocou), para o foco voltar ao continuar.
  const [previousFocus] = useState(() => document.activeElement);

  useEffect(() => {
    stayRef.current?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [previousFocus]);

  return (
    <Dialog title={text.title} description={text.description} onClose={onStay}>
      {/* No celular, um embaixo do outro: "Continuar preenchendo" não cabe bem em meia tela. */}
      <div className="flex flex-col gap-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:flex-row-reverse sm:pb-6">
        <Button ref={stayRef} onClick={onStay}>
          {text.stay}
        </Button>
        <Button variant="secondary" onClick={onLeave}>
          {text.leave}
        </Button>
      </div>
    </Dialog>
  );
}
