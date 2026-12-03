import { AppError } from '../../errors/app-error.js';
import { Prisma, type TeamNotice } from '../../generated/prisma/client.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import type { TeamNoticeBody } from './team-notices.schema.js';

// Mural da equipe do Faísca (SPEC, "Mural da equipe"; DEC-155, #183/#400).
// Avisos de mão única publicados pela equipe autorizada (com 2FA) para todas as profissionais
// (psicólogas e psiquiatras). A equipe nunca vê quem leu nem acessa dados clínicos de pacientes.

function notFound() {
  return new AppError(404, 'TEAM_NOTICE_NOT_FOUND', 'Aviso da equipe não encontrado.');
}

// Nunca devolve authorId nem qualquer lista de visualizações.
function toPublicTeamNotice(notice: TeamNotice) {
  return {
    id: notice.id,
    body: notice.body,
    createdAt: notice.createdAt.toISOString(),
    updatedAt: notice.updatedAt.toISOString(),
  };
}

export type PublicTeamNotice = ReturnType<typeof toPublicTeamNotice>;

async function listForTherapist(therapistId: string) {
  const notices = await prisma.teamNotice.findMany({
    orderBy: { createdAt: 'desc' },
    include: { seenBy: { where: { therapistId }, select: { seenAt: true } } },
  });
  const result = notices.map(({ seenBy, ...notice }) => ({
    ...toPublicTeamNotice(notice),
    seen: seenBy.length > 0,
  }));
  return { notices: result, unseenCount: result.filter((notice) => !notice.seen).length };
}

export function createTeamNoticesService() {
  return {
    // ——— Equipe autorizada (2FA obrigatório): gerencia os avisos do mural da equipe ———

    async listForTeam() {
      const notices = await prisma.teamNotice.findMany({ orderBy: { createdAt: 'desc' } });
      return { notices: notices.map(toPublicTeamNotice) };
    },

    async create(authorId: string, input: TeamNoticeBody) {
      const notice = await prisma.teamNotice.create({ data: { authorId, body: input.body } });
      // Só ids (regra 7): o texto do aviso nunca vai para o log.
      logger.info({ noticeId: notice.id, authorId }, 'Aviso do mural da equipe publicado');
      return { notice: toPublicTeamNotice(notice) };
    },

    // Editar mantém TeamNoticeSeen: o aviso não volta a ser "Novo" para quem já leu (DEC-155).
    async update(authorId: string, id: string, input: TeamNoticeBody) {
      try {
        const notice = await prisma.teamNotice.update({ where: { id }, data: { body: input.body } });
        logger.info({ noticeId: notice.id, authorId }, 'Aviso do mural da equipe editado');
        return { notice: toPublicTeamNotice(notice) };
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') throw notFound();
        throw err;
      }
    },

    async remove(authorId: string, id: string) {
      const { count } = await prisma.teamNotice.deleteMany({ where: { id } });
      if (count === 0) throw notFound();
      logger.info({ noticeId: id, authorId }, 'Aviso do mural da equipe apagado');
    },

    // ——— Profissional (psicóloga ou psiquiatra): lê avisos e marca o próprio "já vi" ———

    listForTherapist,

    // Marca como vistos. Se qualquer aviso não existir, recusa o pedido inteiro (404) e não grava nada.
    async markSeen(therapistId: string, ids: string[]) {
      const found = await prisma.teamNotice.count({ where: { id: { in: ids } } });
      if (found !== ids.length) throw notFound();

      try {
        await prisma.teamNoticeSeen.createMany({
          data: ids.map((noticeId) => ({ noticeId, therapistId })),
          skipDuplicates: true,
        });
      } catch (err) {
        // Se a equipe apagou o aviso entre a conferência e a gravação, a FK recusa como 404.
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') throw notFound();
        throw err;
      }
      return listForTherapist(therapistId);
    },
  };
}

export type TeamNoticesService = ReturnType<typeof createTeamNoticesService>;
