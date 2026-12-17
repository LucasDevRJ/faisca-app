import { Link, useSearchParams } from 'react-router';
import { Alert } from '../components/ui/alert';
import { buttonClasses } from '../components/ui/button-styles';
import { extractSharedLink } from '../features/external-videos/external-video';
import { useAccessibility } from '../features/profile/use-profile';

// Destino do Web Share Target no PWA (DEC-176): recebe um link compartilhado de qualquer app (vídeo,
// post, notícia, música…, DEC-180) e permite abrir um novo registro já com o link preenchido. O
// parâmetro continua ?video= para não quebrar atalhos antigos.
export function ShareTargetPage() {
  const [searchParams] = useSearchParams();
  const { directLanguage } = useAccessibility();

  const shared = extractSharedLink({
    url: searchParams.get('url'),
    text: searchParams.get('text'),
    title: searchParams.get('title'),
  });

  const encoded = shared ? encodeURIComponent(shared.normalizedUrl) : '';

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold sm:text-4xl">Registrar com link</h1>

      {shared ? (
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-soft">
          <div className="flex flex-col gap-1">
            <span className="self-start rounded-full border border-border bg-bg px-2.5 py-0.5 text-xs font-medium text-text">
              {shared.provider === 'site' ? 'Link' : shared.providerLabel}
            </span>
            <p className="break-all text-sm text-muted">{shared.displayUrl}</p>
          </div>
          <p className="text-sm text-muted">
            {directLanguage
              ? 'Escolha onde deseja registrar este link. Nada dele carrega sozinho.'
              : 'Onde você quer guardar este link? Ele fica guardado no registro, e nada carrega sozinho.'}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link to={`/pensamentos/novo?video=${encoded}`} className={buttonClasses('primary')}>
              Novo registro de pensamento
            </Link>
            <Link to={`/tensao/novo?video=${encoded}`} className={buttonClasses('secondary')}>
              Novo episódio de tensão
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Alert tone="attention">
            Não encontramos um link de site no conteúdo compartilhado. Você pode começar o registro e colar o link depois.
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Link to="/pensamentos/novo" className={buttonClasses('primary')}>
              Novo registro de pensamento
            </Link>
            <Link to="/tensao/novo" className={buttonClasses('secondary')}>
              Novo episódio de tensão
            </Link>
            <Link to="/registros" className={buttonClasses('ghost')}>
              Voltar ao início
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
