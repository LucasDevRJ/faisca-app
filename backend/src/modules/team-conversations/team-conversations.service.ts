import { env } from '../../config/env.js';
import { AppError } from '../../errors/app-error.js';
import type { Prisma, TeamMessage, TeamMessageTopic } from '../../generated/prisma/client.js';
import { logger } from '../../lib/logger.js';
import type { Mailer } from '../../lib/mailer.js';
import { prisma } from '../../lib/prisma.js';
import type { PushSender } from '../../lib/web-push.js';
import { coversArea } from '../auth/privacy.js';
import type { TeamReplyMessageInput, TherapistTeamMessageInput } from './team-conversations.schema.js';

const PAGE_SIZE = 30;
const TEAM_INBOX_LIMIT = 50;
const PREVIEW_LENGTH = 80;

// Nunca expõe User.id da profissional nas rotas da equipe (Regra 1, revisor-regras).
const therapistPublicSelect = {
  name: true,
  email: true,
  professionalKind: true,
} as const;

function previewOf(body: string) {
  const text = body.replace(/\s+/g, ' ').trim();
  return text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH).trimEnd()}…` : text;
}

function toPublicMessage(row: TeamMessage, viewerIsTherapist: boolean) {
  return {
    id: row.id,
    mine: viewerIsTherapist ? row.senderRole === 'THERAPIST' : row.senderRole === 'TEAM',
    senderRole: row.senderRole,
    topic: row.topic,
    body: row.body,
    createdAt: row.createdAt,
  };
}

function conversationNotFound() {
  return new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversa não encontrada.');
}

function isPrismaError(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: unknown }).code === code;
}

async function hasUnreadForTherapist(
  db: Prisma.TransactionClient | typeof prisma,
  conversationId: string,
  therapistSeenAt: Date | null,
): Promise<boolean> {
  const count = await db.teamMessage.count({
    where: {
      conversationId,
      senderRole: 'TEAM',
      ...(therapistSeenAt ? { createdAt: { gt: therapistSeenAt } } : {}),
    },
  });
  return count > 0;
}

async function hasUnreadForTeam(
  db: Prisma.TransactionClient | typeof prisma,
  conversationId: string,
  teamSeenAt: Date | null,
): Promise<boolean> {
  const count = await db.teamMessage.count({
    where: {
      conversationId,
      senderRole: 'THERAPIST',
      ...(teamSeenAt ? { createdAt: { gt: teamSeenAt } } : {}),
    },
  });
  return count > 0;
}

// Conversa dentro do app entre profissional e equipe do Faísca (DEC-156, #183/#410).
// Nunca lê nem altera registros clínicos de pacientes (Regra 1).
// Avisos por e-mail e push são sempre neutros, sem texto, assunto ou nome (Regra 3).
export function createTeamConversationsService(mailer: Mailer, pushSender: PushSender) {
  return {
    // ——— Profissional ———

    async getForTherapist(therapistId: string, before?: string) {
      const conversation = await prisma.teamConversation.findUnique({ where: { therapistId } });
      if (!conversation) {
        if (before) throw new AppError(400, 'INVALID_CURSOR', 'Atualize a conversa e tente de novo.');
        return { conversationId: null, messages: [], next: null, unread: false, lastTopic: null as TeamMessageTopic | null };
      }

      const anchor = before
        ? await prisma.teamMessage.findFirst({
            where: { id: before, conversationId: conversation.id },
            select: { id: true, createdAt: true },
          })
        : null;
      if (before && !anchor) throw new AppError(400, 'INVALID_CURSOR', 'Atualize a conversa e tente de novo.');

      const [rows, latest, unread] = await Promise.all([
        prisma.teamMessage.findMany({
          where: {
            conversationId: conversation.id,
            ...(anchor
              ? {
                  OR: [
                    { createdAt: { lt: anchor.createdAt } },
                    { createdAt: anchor.createdAt, id: { lt: anchor.id } },
                  ],
                }
              : {}),
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: PAGE_SIZE + 1,
        }),
        prisma.teamMessage.findFirst({
          where: { conversationId: conversation.id },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { topic: true },
        }),
        hasUnreadForTherapist(prisma, conversation.id, conversation.therapistSeenAt),
      ]);

      const page = rows.slice(0, PAGE_SIZE);
      return {
        conversationId: conversation.id,
        messages: page.map((row) => toPublicMessage(row, true)),
        next: rows.length > PAGE_SIZE ? page.at(-1)!.id : null,
        unread,
        lastTopic: latest?.topic ?? null,
      };
    },

    async unreadForTherapist(therapistId: string) {
      const conversation = await prisma.teamConversation.findUnique({
        where: { therapistId },
        select: { id: true, therapistSeenAt: true },
      });
      if (!conversation) return { unread: false };
      return { unread: await hasUnreadForTherapist(prisma, conversation.id, conversation.therapistSeenAt) };
    },

    async sendFromTherapist(therapistId: string, input: TherapistTeamMessageInput) {
      const sendOnce = () =>
        prisma.$transaction(async (tx) => {
          const now = new Date();
          let conversation = await tx.teamConversation.findUnique({ where: { therapistId } });
          if (!conversation) {
            conversation = await tx.teamConversation.create({
              data: { therapistId, updatedAt: now },
            });
          } else {
            conversation = await tx.teamConversation.update({
              where: { id: conversation.id },
              data: { updatedAt: now },
            });
          }

          // Só dispara e-mail ao suporte quando a conversa passa de lida/nova para não lida para a
          // equipe, evitando inundar o Resend em sequências de mensagens (revisor-seguranca).
          const alreadyUnreadForTeam = await hasUnreadForTeam(tx, conversation.id, conversation.teamSeenAt);

          const row = await tx.teamMessage
            .create({
              data: {
                conversationId: conversation.id,
                senderRole: 'THERAPIST',
                senderId: therapistId,
                topic: input.topic,
                body: input.body,
              },
            })
            .catch((err: unknown) => {
              // O erro renderizado pelo Prisma pode citar o texto passado na gravação (Regra 7).
              const { name, code } = (err ?? {}) as { name?: string; code?: string };
              logger.error({ errName: name, errCode: code }, 'Falha ao gravar mensagem para a equipe');
              throw new AppError(500, 'MESSAGE_SAVE_FAILED', 'Não consegui enviar a mensagem. Tente de novo.');
            });
          logger.info({ conversationId: conversation.id, messageId: row.id, therapistId }, 'Mensagem enviada à equipe');
          return {
            conversationId: conversation.id,
            message: toPublicMessage(row, true),
            shouldNotifyTeam: !alreadyUnreadForTeam,
          };
        });

      try {
        return await sendOnce();
      } catch (err: unknown) {
        // Duas primeiras mensagens simultâneas da mesma profissional podem colidir no unique(therapistId).
        if (isPrismaError(err, 'P2002')) return sendOnce();
        throw err;
      }
    },

    // Marca até qual mensagem a profissional viu. Só avança, nunca altera updatedAt e nunca é
    // exposto à equipe (DEC-127, DEC-156, revisor-seguranca).
    async markSeenByTherapist(therapistId: string, lastMessageId: string) {
      await prisma.$transaction(async (tx) => {
        const conversation = await tx.teamConversation.findUnique({
          where: { therapistId },
          select: { id: true },
        });
        if (!conversation) throw new AppError(400, 'INVALID_MESSAGE', 'Atualize a conversa e tente de novo.');
        const message = await tx.teamMessage.findFirst({
          where: { id: lastMessageId, conversationId: conversation.id },
          select: { createdAt: true },
        });
        if (!message) throw new AppError(400, 'INVALID_MESSAGE', 'Atualize a conversa e tente de novo.');
        await tx.teamConversation.updateMany({
          where: {
            id: conversation.id,
            OR: [{ therapistSeenAt: null }, { therapistSeenAt: { lt: message.createdAt } }],
          },
          data: { therapistSeenAt: message.createdAt },
        });
      });
    },

    // Exclusão voluntária pela profissional: apaga a conversa e todas as mensagens em cascata.
    async deleteByTherapist(therapistId: string) {
      const result = await prisma.teamConversation.deleteMany({ where: { therapistId } });
      logger.info({ therapistId, deletedCount: result.count }, 'Conversa com a equipe apagada pela profissional');
    },

    // Alerta 100% neutro para o suporte (Regra 3): sem nome, sem e-mail, sem assunto e sem texto.
    async notifyTeam(messageId: string) {
      const exists = await prisma.teamMessage.findUnique({ where: { id: messageId }, select: { id: true } });
      if (!exists) return;
      const subject = 'Nova mensagem de uma profissional no Faísca';
      const body = 'Abra o Faísca para ver a mensagem na área da equipe.';
      const url = new URL('/equipe/conversas', env.FRONTEND_URL).toString();
      await mailer
        .send(
          {
            to: env.SUPPORT_EMAIL,
            subject,
            text: `${body}\n${url}`,
            html: `<p>${body}</p><p><a href="${url}">Abrir conversas da equipe</a></p>`,
          },
          { idempotencyKey: `team-conversation-support/${messageId}` },
        )
        .catch(() => logger.warn({ messageId }, 'Falha ao enviar aviso de nova mensagem à equipe'));
    },

    // ——— Equipe (exige TEAM_SUPPORT_EMAILS + 2FA ativo; zero acesso a dados de pacientes) ———

    async listForTeam() {
      const rows = await prisma.teamConversation.findMany({
        where: { messages: { some: {} } },
        include: {
          therapist: { select: therapistPublicSelect },
          messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        take: TEAM_INBOX_LIMIT,
      });

      const ids = rows.map((row) => row.id);
      const latestTherapistByConv = new Map<string, Date>();
      if (ids.length > 0) {
        // Uma única consulta agrupada para todas as conversas da caixa (sem N+1, revisor-seguranca).
        const grouped = await prisma.teamMessage.groupBy({
          by: ['conversationId'],
          where: { conversationId: { in: ids }, senderRole: 'THERAPIST' },
          _max: { createdAt: true },
        });
        for (const item of grouped) {
          if (item._max.createdAt) latestTherapistByConv.set(item.conversationId, item._max.createdAt);
        }
      }

      const conversations = rows.map((row) => {
        const last = row.messages[0] ?? null;
        const latestTherapistAt = latestTherapistByConv.get(row.id) ?? null;
        const unread = Boolean(latestTherapistAt && (!row.teamSeenAt || latestTherapistAt > row.teamSeenAt));
        return {
          id: row.id,
          therapist: row.therapist,
          unread,
          lastTopic: last?.topic ?? null,
          lastMessage: last
            ? { preview: previewOf(last.body), mine: last.senderRole === 'TEAM', createdAt: last.createdAt }
            : null,
          updatedAt: row.updatedAt,
        };
      });

      return { conversations };
    },

    async getForTeam(conversationId: string, before?: string) {
      const conversation = await prisma.teamConversation.findUnique({
        where: { id: conversationId },
        include: { therapist: { select: therapistPublicSelect } },
      });
      if (!conversation) throw conversationNotFound();

      const anchor = before
        ? await prisma.teamMessage.findFirst({
            where: { id: before, conversationId },
            select: { id: true, createdAt: true },
          })
        : null;
      if (before && !anchor) throw new AppError(400, 'INVALID_CURSOR', 'Atualize a conversa e tente de novo.');

      const [rows, latest, unread] = await Promise.all([
        prisma.teamMessage.findMany({
          where: {
            conversationId,
            ...(anchor
              ? {
                  OR: [
                    { createdAt: { lt: anchor.createdAt } },
                    { createdAt: anchor.createdAt, id: { lt: anchor.id } },
                  ],
                }
              : {}),
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: PAGE_SIZE + 1,
        }),
        prisma.teamMessage.findFirst({
          where: { conversationId },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { topic: true },
        }),
        hasUnreadForTeam(prisma, conversationId, conversation.teamSeenAt),
      ]);

      const page = rows.slice(0, PAGE_SIZE);
      return {
        conversation: {
          id: conversation.id,
          therapist: conversation.therapist,
          unread,
          lastTopic: latest?.topic ?? null,
        },
        messages: page.map((row) => toPublicMessage(row, false)),
        next: rows.length > PAGE_SIZE ? page.at(-1)!.id : null,
      };
    },

    async replyFromTeam(teamUserId: string, conversationId: string, input: TeamReplyMessageInput) {
      return prisma.$transaction(async (tx) => {
        // Trava a conversa para evitar erro 500 de FK caso a profissional a apague em paralelo.
        const locked = await tx.$queryRaw<{ id: string; therapistId: string }[]>`
          SELECT id, "therapistId" FROM "TeamConversation"
          WHERE id = ${conversationId}::uuid
          FOR NO KEY UPDATE
        `;
        const conversation = locked[0];
        if (!conversation) throw conversationNotFound();

        const latest = input.topic
          ? null
          : await tx.teamMessage.findFirst({
              where: { conversationId },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              select: { topic: true },
            });
        const topic: TeamMessageTopic = input.topic ?? latest?.topic ?? 'DUVIDA';

        const row = await tx.teamMessage
          .create({
            data: {
              conversationId,
              senderRole: 'TEAM',
              senderId: teamUserId,
              topic,
              body: input.body,
            },
          })
          .catch((err: unknown) => {
            if (isPrismaError(err, 'P2003')) throw conversationNotFound();
            const { name, code } = (err ?? {}) as { name?: string; code?: string };
            logger.error({ errName: name, errCode: code }, 'Falha ao gravar resposta da equipe');
            throw new AppError(500, 'MESSAGE_SAVE_FAILED', 'Não consegui enviar a resposta. Tente de novo.');
          });

        await tx.teamConversation.update({
          where: { id: conversationId },
          data: { updatedAt: new Date() },
        });

        logger.info({ conversationId, messageId: row.id, teamUserId }, 'Resposta enviada pela equipe');
        return {
          conversationId,
          therapistId: conversation.therapistId,
          message: toPublicMessage(row, false),
        };
      });
    },

    async markSeenByTeam(conversationId: string, lastMessageId: string) {
      await prisma.$transaction(async (tx) => {
        const conversation = await tx.teamConversation.findUnique({
          where: { id: conversationId },
          select: { id: true },
        });
        if (!conversation) throw conversationNotFound();
        const message = await tx.teamMessage.findFirst({
          where: { id: lastMessageId, conversationId },
          select: { createdAt: true },
        });
        if (!message) throw new AppError(400, 'INVALID_MESSAGE', 'Atualize a conversa e tente de novo.');
        await tx.teamConversation.updateMany({
          where: {
            id: conversationId,
            OR: [{ teamSeenAt: null }, { teamSeenAt: { lt: message.createdAt } }],
          },
          data: { teamSeenAt: message.createdAt },
        });
      });
    },

    // Aviso 100% neutro à profissional (Regra 3): respeita as preferências de e-mail e push,
    // reconfere se a mensagem ainda existe e o aceite da área; sem conteúdo, assunto nem nome.
    async notifyTherapist(therapistId: string, messageId: string) {
      const exists = await prisma.teamMessage.findUnique({ where: { id: messageId }, select: { id: true } });
      if (!exists) return;

      const recipient = await prisma.user.findUnique({
        where: { id: therapistId },
        select: {
          email: true,
          emailConfirmedAt: true,
          hasTherapistProfile: true,
          privacyVersion: true,
          messageEmailEnabled: true,
          messagePushEnabled: true,
        },
      });
      if (!recipient || !recipient.hasTherapistProfile || !coversArea(recipient.privacyVersion, 'teamSupport')) {
        return;
      }

      const subject = 'Você tem uma nova mensagem da equipe do Faísca';
      const body = 'Abra o Faísca para ver a resposta da equipe.';
      const url = new URL('/conversa-equipe', env.FRONTEND_URL).toString();

      const emailNotice =
        recipient.messageEmailEnabled && recipient.emailConfirmedAt
          ? mailer
              .send(
                {
                  to: recipient.email,
                  subject,
                  text: `${body}\n${url}`,
                  html: `<p>${body}</p><p><a href="${url}">Abrir conversa com a equipe</a></p>`,
                },
                { idempotencyKey: `team-conversation-reply/${messageId}` },
              )
              .catch(() => logger.warn({ messageId }, 'Falha ao enviar aviso por e-mail da resposta da equipe'))
          : undefined;

      const pushNotice =
        recipient.messagePushEnabled && pushSender.configured
          ? prisma.pushSubscription
              .findMany({
                where: { userId: therapistId, user: { messagePushEnabled: true } },
              })
              .then(async (subscriptions) => {
                if (!subscriptions.length) return;
                await Promise.all(
                  subscriptions.map(async (subscription) => {
                    const result = await pushSender.send(subscription, {
                      title: subject,
                      body,
                      url: '/conversa-equipe',
                      tag: 'faisca-team-conversation',
                    });
                    if (result === 'expired') {
                      await prisma.pushSubscription.deleteMany({
                        where: { id: subscription.id, userId: therapistId, updatedAt: subscription.updatedAt },
                      });
                    }
                  }),
                );
              })
          : undefined;

      await Promise.all([emailNotice, pushNotice]);
    },
  };
}

export type TeamConversationsService = ReturnType<typeof createTeamConversationsService>;
