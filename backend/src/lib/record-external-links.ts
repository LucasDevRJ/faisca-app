import type { ExternalLinkKind, Prisma, RecordExternalLink } from '../generated/prisma/client.js';
import { applySingleLinkChange, type ExternalLink } from './external-video.js';

// Links de um registro de Pensamentos ou de Tensão na tabela própria (DEC-185).

// Para os findMany e findUnique dos registros: os links vêm na ordem da tela.
export const externalLinksInclude = { externalLinks: { orderBy: { position: 'asc' } } } as const;

type LegacyLinkColumns = {
  externalVideoUrl: string | null;
  externalLinkKind: ExternalLinkKind | null;
  externalLinkSensitive: boolean;
  externalLinkSensitiveReason: string | null;
};

// Só os 4 campos do link: nada do que vier junto (dono, posição, id) chega à gravação.
function linkOnly({ url, kind, sensitive, sensitiveReason }: ExternalLink): ExternalLink {
  return { url, kind, sensitive, sensitiveReason };
}

function legacyLink(record: LegacyLinkColumns): ExternalLink | null {
  if (record.externalVideoUrl === null) return null;
  return {
    url: record.externalVideoUrl,
    kind: record.externalLinkKind,
    sensitive: record.externalLinkSensitive,
    sensitiveReason: record.externalLinkSensitiveReason,
  };
}

function sameLink(a: ExternalLink | null, b: ExternalLink | null): boolean {
  if (a === null || b === null) return a === b;
  return a.url === b.url && a.kind === b.kind && a.sensitive === b.sensitive && a.sensitiveReason === b.sensitiveReason;
}

// Os links do registro. Até a limpeza, as colunas antigas espelham o primeiro link (a migration
// copia, e toda gravação nova repete). Se elas não batem com o primeiro, quem gravou foi a API
// antiga (durante o deploy ou numa volta de versão), e a mudança dela vale para o primeiro link,
// como no formato de um link só: apagar o link apaga o primeiro, e ligar o aviso esconde o primeiro.
export function recordLinks(record: LegacyLinkColumns & { externalLinks: RecordExternalLink[] }): ExternalLink[] {
  const rows = [...record.externalLinks].sort((a, b) => a.position - b.position).map(linkOnly);
  const legacy = legacyLink(record);
  const [first, ...rest] = rows;
  if (first === undefined) return legacy ? [legacy] : [];
  if (sameLink(legacy, first)) return rows;
  if (legacy === null) return rest;
  return [legacy, ...rest.filter((link) => link.url !== legacy.url)];
}

// Os campos de um link só, do primeiro da lista: na resposta, para o app que ainda não foi
// atualizado, e nas colunas antigas, que espelham o primeiro link até a limpeza.
export function singleLinkFields(links: ExternalLink[]): LegacyLinkColumns {
  const first = links[0];
  return {
    externalVideoUrl: first?.url ?? null,
    externalLinkKind: first?.kind ?? null,
    externalLinkSensitive: first?.sensitive ?? false,
    externalLinkSensitiveReason: first?.sensitiveReason ?? null,
  };
}

type LinkOwner = { thoughtRecordId: string } | { tensionEpisodeId: string };

const legacySelect = {
  externalVideoUrl: true,
  externalLinkKind: true,
  externalLinkSensitive: true,
  externalLinkSensitiveReason: true,
  externalLinks: { orderBy: { position: 'asc' } },
} as const;

// Grava a lista nova na edição: a que veio inteira ou, no formato de um link só, a guardada com o
// primeiro link mudado. As colunas antigas passam a espelhar o novo primeiro link. Chamar dentro
// da transação que já travou a linha do registro: duas edições ao mesmo tempo não se misturam, e a
// lista lida aqui é a que vale.
export async function saveRecordLinks(
  tx: Prisma.TransactionClient,
  owner: LinkOwner,
  externalLinks: ExternalLink[] | undefined,
  singleLink: Parameters<typeof applySingleLinkChange>[1],
) {
  if (externalLinks === undefined && Object.values(singleLink).every((value) => value === undefined)) return;
  const current =
    'thoughtRecordId' in owner
      ? await tx.thoughtRecord.findUniqueOrThrow({ where: { id: owner.thoughtRecordId }, select: legacySelect })
      : await tx.tensionEpisode.findUniqueOrThrow({ where: { id: owner.tensionEpisodeId }, select: legacySelect });
  const next = externalLinks ?? applySingleLinkChange(recordLinks(current), singleLink);
  if (next === undefined) return;

  await tx.recordExternalLink.deleteMany({ where: owner });
  if (next.length > 0) {
    await tx.recordExternalLink.createMany({
      data: next.map((link, position) => ({ ...linkOnly(link), ...owner, position })),
    });
  }
  const mirror = singleLinkFields(next);
  if ('thoughtRecordId' in owner) {
    await tx.thoughtRecord.update({ where: { id: owner.thoughtRecordId }, data: mirror });
  } else {
    await tx.tensionEpisode.update({ where: { id: owner.tensionEpisodeId }, data: mirror });
  }
}

// Para o create aninhado do registro, com as colunas antigas espelhando o primeiro link.
export function createLinkData(links: ExternalLink[]) {
  return {
    ...singleLinkFields(links),
    externalLinks: { create: links.map((link, position) => ({ ...linkOnly(link), position })) },
  };
}
