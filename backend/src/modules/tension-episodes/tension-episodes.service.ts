import { AppError } from '../../errors/app-error.js';
import type { Prisma, RecordExternalLink, TensionEpisode } from '../../generated/prisma/client.js';
import {
  dateOnlyToDate,
  dateToDateOnly,
  dateToTimeOnly,
  nowTimeInAppZone,
  startOfDayInAppZone,
  timeOnlyToDate,
  todayInAppZone,
} from '../../lib/dates.js';
import { singleLinkToList, type ExternalLink, type ExternalLinkKind } from '../../lib/external-video.js';
import { prisma } from '../../lib/prisma.js';
import {
  createLinkData,
  externalLinksInclude,
  recordLinks,
  saveRecordLinks,
  singleLinkFields,
} from '../../lib/record-external-links.js';
import { lockRecordLinksForPatient, removeRecordLinks } from '../record-links/record-links.cleanup.js';
import { saveRecordMentions } from '../record-links/record-mentions.service.js';
import {
  TENSION_EPISODES_MAX,
  type CreateTensionEpisodeInput,
  type ListTensionEpisodesQuery,
  type UpdateTensionEpisodeInput,
} from './tension-episodes.schema.js';

// Episódios de tensão (SPEC, "Episódios de tensão"; DEC-042).

export type PublicTensionEpisode = {
  id: string;
  episodeDate: string;
  // 'HH:MM' no relógio de São Paulo, ou null quando a pessoa não informou.
  episodeTime: string | null;
  situation: string;
  // Até 3 links, na ordem da tela, cada um com tipo e aviso próprios (DEC-185).
  externalLinks: ExternalLink[];
  // O primeiro link nos campos de um link só, para o app ainda não atualizado (DEC-180, DEC-181).
  externalVideoUrl: string | null;
  externalLinkKind: ExternalLinkKind | null;
  externalLinkSensitive: boolean;
  externalLinkSensitiveReason: string | null;
  tensionLevel: number;
  vocalizeUrge: number;
  behavior: string;
  consequence: string;
  // Ainda dá para editar ou excluir: foi registrado hoje (São Paulo). O "hoje" fica na API.
  editable: boolean;
  createdAt: string;
  updatedAt: string;
};

// Editar e excluir só no dia em que o registro foi feito, como no RPD. Função pura para os testes.
export function isEditable(createdAt: Date, now: Date = new Date()): boolean {
  return todayInAppZone(createdAt) === todayInAppZone(now);
}

// O episódio já aconteceu: dia até hoje e, se for hoje, hora até agora. Devolve o erro, ou null.
// 'AAAA-MM-DD' e 'HH:MM' comparam certo como texto.
export function futureMoment(
  episodeDate: string,
  episodeTime: string | null,
  now: Date = new Date(),
): 'DATE_IN_FUTURE' | 'TIME_IN_FUTURE' | null {
  const today = todayInAppZone(now);
  if (episodeDate > today) return 'DATE_IN_FUTURE';
  if (episodeDate === today && episodeTime !== null && episodeTime > nowTimeInAppZone(now)) return 'TIME_IN_FUTURE';
  return null;
}

type EpisodeWithLinks = TensionEpisode & { externalLinks: RecordExternalLink[] };

// Sem o userId: quem pede já é o dono, ou a terapeuta, que sabe de quem pediu.
export function toPublicTensionEpisode(episode: EpisodeWithLinks, now: Date = new Date()): PublicTensionEpisode {
  const externalLinks = recordLinks(episode);
  return {
    id: episode.id,
    episodeDate: dateToDateOnly(episode.episodeDate),
    episodeTime: episode.episodeTime ? dateToTimeOnly(episode.episodeTime) : null,
    situation: episode.situation,
    externalLinks,
    ...singleLinkFields(externalLinks),
    tensionLevel: episode.tensionLevel,
    vocalizeUrge: episode.vocalizeUrge,
    behavior: episode.behavior,
    consequence: episode.consequence,
    editable: isEditable(episode.createdAt, now),
    createdAt: episode.createdAt.toISOString(),
    updatedAt: episode.updatedAt.toISOString(),
  };
}

function notFound() {
  return new AppError(404, 'TENSION_EPISODE_NOT_FOUND', 'Registro não encontrado.');
}

// SPEC (Autorização): dado de outra pessoa é 403.
function forbidden() {
  return new AppError(403, 'FORBIDDEN', 'Você não tem acesso a este registro.');
}

// 409 e não 403, como na atividade finalizada: a pessoa tem permissão; é o prazo que acabou.
export function tensionEpisodeLocked() {
  return new AppError(409, 'TENSION_EPISODE_LOCKED', 'Este registro só podia ser alterado no dia em que foi feito.');
}

const FUTURE_MESSAGES = {
  DATE_IN_FUTURE: 'O episódio precisa ser de hoje ou de um dia anterior.',
  TIME_IN_FUTURE: 'O episódio de hoje precisa ter uma hora que já passou.',
} as const;

function assertNotFuture(episodeDate: string, episodeTime: string | null) {
  const code = futureMoment(episodeDate, episodeTime);
  if (code) throw new AppError(400, code, FUTURE_MESSAGES[code]);
}

function timeColumn(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  return value === null ? null : timeOnlyToDate(value);
}

async function findOwned(userId: string, id: string): Promise<EpisodeWithLinks> {
  const episode = await prisma.tensionEpisode.findUnique({ where: { id }, include: externalLinksInclude });
  if (!episode) throw notFound();
  if (episode.userId !== userId) throw forbidden();
  return episode;
}

// Escrita condicional (como na DEC-028): só vale se o registro ainda é de hoje no momento em que
// grava. O userId repete a conferência do findOwned: segunda linha de defesa da regra 1.
function stillEditable(userId: string, id: string): Prisma.TensionEpisodeWhereInput {
  return { id, userId, createdAt: { gte: startOfDayInAppZone(todayInAppZone()) } };
}

// Explica uma escrita condicional que não alterou nada.
async function conflictAfterRace(id: string, db: Prisma.TransactionClient = prisma): Promise<AppError> {
  const exists = await db.tensionEpisode.findUnique({ where: { id }, select: { id: true } });
  return exists ? tensionEpisodeLocked() : notFound();
}

export function createTensionEpisodesService() {
  async function list(userId: string, { from, to }: ListTensionEpisodesQuery) {
    const episodes = await prisma.tensionEpisode.findMany({
      where: { userId, episodeDate: { gte: dateOnlyToDate(from), lte: dateOnlyToDate(to) } },
      include: externalLinksInclude,
      // No dia, pela hora; os sem hora vão para o fim, na ordem em que foram registrados.
      orderBy: [{ episodeDate: 'asc' }, { episodeTime: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
    });
    const now = new Date();
    return episodes.map((episode) => toPublicTensionEpisode(episode, now));
  }

  // Um registro só, para a página de edição. Uma leitura só: se sumir no meio, é 404, e não 500.
  async function get(userId: string, id: string) {
    return toPublicTensionEpisode(await findOwned(userId, id));
  }

  async function create(userId: string, input: CreateTensionEpisodeInput) {
    const {
      episodeDate,
      episodeTime = null,
      repeatFromId,
      externalLinks,
      externalVideoUrl,
      externalLinkKind,
      externalLinkSensitive,
      externalLinkSensitiveReason,
      mentions,
      ...rest
    } = input;
    const links =
      externalLinks ??
      singleLinkToList({ externalVideoUrl, externalLinkKind, externalLinkSensitive, externalLinkSensitiveReason });
    assertNotFuture(episodeDate, episodeTime);
    const episode = await prisma.$transaction(async (tx) => {
      await lockRecordLinksForPatient(tx, userId);
      // Trava a conta antes de contar (DEC-123): pedidos concorrentes não passam juntos do teto.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
      if ((await tx.tensionEpisode.count({ where: { userId } })) >= TENSION_EPISODES_MAX) {
        throw new AppError(409, 'TENSION_EPISODES_LIMIT', 'Você chegou ao limite de episódios de tensão desta conta.');
      }
      const repeatSource = repeatFromId
        ? await tx.tensionEpisode.findFirst({ where: { id: repeatFromId, userId }, select: { id: true } })
        : null;
      if (repeatFromId && !repeatSource) throw notFound();
      const previous = repeatSource
        ? await tx.recordLink.findFirst({ where: { userId, kind: 'REPETITION', targetType: 'TENSION_EPISODE', targetId: repeatSource.id }, select: { sourceId: true } })
        : null;
      const rootId = previous?.sourceId ?? repeatSource?.id;
      const created = await tx.tensionEpisode.create({
        data: {
          ...rest,
          userId,
          episodeDate: dateOnlyToDate(episodeDate),
          episodeTime: timeColumn(episodeTime),
          ...createLinkData(links),
        },
        include: externalLinksInclude,
      });
      if (rootId) await tx.recordLink.create({ data: {
        userId, sourceType: 'TENSION_EPISODE', sourceId: rootId,
        targetType: 'TENSION_EPISODE', targetId: created.id, kind: 'REPETITION',
      } });
      await saveRecordMentions(tx, userId, 'TENSION_EPISODE', created.id, rest, mentions);
      return created;
    });
    return toPublicTensionEpisode(episode);
  }

  async function update(userId: string, id: string, input: UpdateTensionEpisodeInput) {
    const episode = await findOwned(userId, id);
    if (!isEditable(episode.createdAt)) throw tensionEpisodeLocked();

    const {
      episodeDate,
      episodeTime,
      externalLinks,
      externalVideoUrl,
      externalLinkKind,
      externalLinkSensitive,
      externalLinkSensitiveReason,
      mentions,
      ...rest
    } = input;
    const singleLink = { externalVideoUrl, externalLinkKind, externalLinkSensitive, externalLinkSensitiveReason };
    // Dia e hora valem juntos: mudar só um deles ainda não pode levar o episódio para o futuro.
    if (episodeDate !== undefined || episodeTime !== undefined) {
      const current = toPublicTensionEpisode(episode);
      assertNotFuture(
        episodeDate ?? current.episodeDate,
        episodeTime === undefined ? current.episodeTime : episodeTime,
      );
    }

    await prisma.$transaction(async (tx) => {
      await lockRecordLinksForPatient(tx, userId);
      // A escrita condicional também trava a linha: outra edição ao mesmo tempo espera esta terminar,
      // e os links lidos abaixo são os que valem.
      const { count } = await tx.tensionEpisode.updateMany({
        where: stillEditable(userId, id),
        data: {
          ...rest,
          episodeDate: episodeDate ? dateOnlyToDate(episodeDate) : undefined,
          episodeTime: timeColumn(episodeTime),
          // Explícito: os links ficam noutra tabela, e a marca de leitura depende dele (DEC-057).
          updatedAt: new Date(),
        },
      });
      if (count === 0) throw await conflictAfterRace(id, tx);
      await saveRecordLinks(tx, { tensionEpisodeId: id }, externalLinks, singleLink);
      await saveRecordMentions(tx, userId, 'TENSION_EPISODE', id, rest, mentions);
    });

    return toPublicTensionEpisode(
      await prisma.tensionEpisode.findUniqueOrThrow({ where: { id }, include: externalLinksInclude }),
    );
  }

  async function remove(userId: string, id: string) {
    const episode = await findOwned(userId, id);
    if (!isEditable(episode.createdAt)) throw tensionEpisodeLocked();

    await prisma.$transaction(async (tx) => {
      await lockRecordLinksForPatient(tx, userId);
      const { count } = await tx.tensionEpisode.deleteMany({ where: stillEditable(userId, id) });
      if (count === 0) throw await conflictAfterRace(id, tx);
      await removeRecordLinks(tx, userId, 'TENSION_EPISODE', id);
    });
  }

  // Episódios escolhidos por id, de qualquer data, na ordem da lista (visão "Não lidos", DEC-057).
  async function listByIds(userId: string, ids: string[]) {
    if (ids.length === 0) return [];
    const episodes = await prisma.tensionEpisode.findMany({
      where: { userId, id: { in: ids } },
      include: externalLinksInclude,
      orderBy: [{ episodeDate: 'asc' }, { episodeTime: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
    });
    const now = new Date();
    return episodes.map((episode) => toPublicTensionEpisode(episode, now));
  }

  return { list, listByIds, get, create, update, remove };
}

export type TensionEpisodesService = ReturnType<typeof createTensionEpisodesService>;
