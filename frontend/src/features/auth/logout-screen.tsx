import { useEffect, useRef } from 'react';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { useAccessibility } from '../profile/use-profile';
import { AuthLayout } from './auth-layout';

// Cobre o app enquanto a saída não termina (DEC-198).
export function LogoutScreen({
  stuck,
  retry,
  onRetry,
  onBack,
}: {
  stuck: boolean;
  retry: 'idle' | 'trying' | 'failed';
  onRetry: () => void;
  onBack: () => void;
}) {
  const { directLanguage } = useAccessibility();
  const titleRef = useRef<HTMLHeadingElement>(null);

  // O botão Sair sumiu com a tela: o foco vai para o título, e o leitor de tela diz o que aconteceu. As
  // `key` diferentes criam outro título quando a saída falha; no mesmo, já focado, nada seria dito.
  useEffect(() => {
    titleRef.current?.focus();
  }, [stuck]);

  if (!stuck) {
    return (
      <AuthLayout
        key="leaving"
        titleRef={titleRef}
        title="Saindo…"
        description={directLanguage ? 'Encerrando a sessão neste aparelho.' : 'Só um instante.'}
      />
    );
  }

  const copy = directLanguage
    ? {
        title: 'A saída não foi concluída',
        description:
          'O app não conseguiu se conectar ao servidor. Os registros não estão mais na tela, mas sua conta continua aberta neste aparelho.',
        next: 'Quando a conexão voltar, o app termina a saída sozinho. Se você fechar o app, isso acontece na próxima vez que ele abrir com internet.',
        failed: 'A nova tentativa não funcionou. Sua conta continua aberta neste aparelho.',
      }
    : {
        title: 'Ainda não deu para sair',
        description:
          'Não conseguimos falar com o Faísca agora. Seus registros já saíram da tela, mas sua conta continua aberta neste aparelho.',
        next: 'Quando a conexão voltar, terminamos de sair por você. Se fechar o app, isso acontece na próxima vez que ele abrir com internet.',
        failed: 'Ainda sem resposta. Sua conta continua aberta neste aparelho.',
      };

  return (
    <AuthLayout key="stuck" titleRef={titleRef} title={copy.title} description={copy.description}>
      <Alert announce={false}>{copy.next}</Alert>
      <div className="flex flex-col gap-3">
        {/* Sem `disabled`, que tiraria o foco do botão: um toque a mais durante a tentativa não faz nada. */}
        <Button aria-disabled={retry === 'trying'} onClick={onRetry}>
          {retry === 'trying' ? 'Tentando…' : 'Tentar de novo'}
        </Button>
        <p role="status" className="text-sm empty:sr-only">
          {retry === 'failed' && copy.failed}
        </p>
        <Button variant="secondary" onClick={onBack}>
          Voltar para a conta
        </Button>
      </div>
      <p className="text-sm text-muted">
        Outras pessoas usam este aparelho? Espere a saída terminar antes de entregá-lo. Se não der para esperar, entre
        no Faísca em outro aparelho e use “Sair de todos os aparelhos”, em Conta.
      </p>
    </AuthLayout>
  );
}
