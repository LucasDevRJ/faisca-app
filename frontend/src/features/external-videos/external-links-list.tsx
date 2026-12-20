import { ExternalVideoCard } from './external-video-card';
import { linksSummary, type ExternalLink } from './external-video';

// Os links do registro no cartão (DEC-185), na ordem da pessoa. Com mais de um, um resumo diz
// quantos são e quantos têm aviso, antes de abrir algum. Cada aviso esconde só o próprio link.
export function ExternalLinksList({ links }: { links: ExternalLink[] }) {
  if (links.length === 0) return null;
  if (links.length === 1) {
    const [link] = links;
    return (
      <ExternalVideoCard
        url={link!.url}
        kind={link!.kind}
        sensitive={link!.sensitive}
        sensitiveReason={link!.sensitiveReason}
      />
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-muted">{linksSummary(links)}</p>
      <ul className="flex flex-col gap-2" aria-label="Links do registro">
        {links.map((link) => (
          <li key={link.url}>
            <ExternalVideoCard
              url={link.url}
              kind={link.kind}
              sensitive={link.sensitive}
              sensitiveReason={link.sensitiveReason}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
