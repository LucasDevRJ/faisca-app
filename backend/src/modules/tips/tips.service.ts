import { AppError } from '../../errors/app-error.js';
import { daysBetween, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import type { AuthUser } from '../../middlewares/require-auth.js';
import { isTipFor, type TipId } from './tips.catalog.js';

// Dicas discretas de recursos do app (DEC-163, issue #153).
// Contexto C (conta própria): devolve só o estado de dicas e sinais agregados da própria conta,
// sem textos clínicos nem identificadores de outros usuários.

export type TipsState = {
  disabled: boolean;
  // Já viu/fechou alguma dica hoje no fuso America/Sao_Paulo? Garante no máximo 1 por dia.
  seenToday: boolean;
  seenTips: string[];
  // Sinais mínimos da própria conta para o front disparar cada dica no momento certo.
  signals: {
    accountAgeDays: number;
    patientRecordsCount: number;
    hasAboutMe: boolean;
    has2fa: boolean;
  };
};

export function createTipsService(clock: () => Date = () => new Date()) {
  return {
    async getState(user: AuthUser): Promise<TipsState> {
      const now = clock();
      const today = todayInAppZone(now);

      const [account, seenRows, patientSignals] = await Promise.all([
        prisma.user.findUniqueOrThrow({
          where: { id: user.id },
          select: { createdAt: true, tipsDisabled: true },
        }),
        prisma.seenTip.findMany({
          where: { userId: user.id },
          select: { tipId: true, seenAt: true },
          orderBy: { seenAt: 'asc' },
        }),
        user.hasPatientProfile
          ? Promise.all([
              prisma.activity.count({ where: { userId: user.id } }),
              prisma.thoughtRecord.count({ where: { userId: user.id } }),
              prisma.tensionEpisode.count({ where: { userId: user.id } }),
              prisma.behavioralAction.count({ where: { userId: user.id } }),
              prisma.patientAbout.findUnique({
                where: { userId: user.id },
                select: { aboutMe: true, goals: true, habits: true },
              }),
            ])
          : Promise.resolve(null),
      ]);

      const seenToday = seenRows.some((row) => todayInAppZone(row.seenAt) === today);
      const accountAgeDays = Math.max(0, daysBetween(todayInAppZone(account.createdAt), today));
      const patientRecordsCount = patientSignals
        ? patientSignals[0] + patientSignals[1] + patientSignals[2] + patientSignals[3]
        : 0;
      const about = patientSignals?.[4];
      const hasAboutMe = Boolean(about?.aboutMe || about?.goals || about?.habits);
      const has2fa = user.twoFactorEmail || user.totpEnabledAt !== null;

      return {
        disabled: account.tipsDisabled,
        seenToday,
        seenTips: seenRows.map((row) => row.tipId),
        signals: {
          accountAgeDays,
          patientRecordsCount,
          hasAboutMe,
          has2fa,
        },
      };
    },

    async markSeen(user: AuthUser, tipId: TipId): Promise<{ tipId: TipId; seenToday: true }> {
      if (!isTipFor(tipId, { patient: user.hasPatientProfile, therapist: user.hasTherapistProfile })) {
        throw new AppError(400, 'TIP_NOT_FOR_PROFILE', 'Esta dica não vale para o seu perfil.');
      }

      const now = clock();
      // Idempotente: marcar a mesma dica duas vezes não falha nem muda a data original.
      await prisma.seenTip.upsert({
        where: { userId_tipId: { userId: user.id, tipId } },
        create: { userId: user.id, tipId, seenAt: now },
        update: {},
      });

      return { tipId, seenToday: true };
    },

    async setDisabled(userId: string, disabled: boolean): Promise<{ disabled: boolean }> {
      const updated = await prisma.user.update({
        where: { id: userId },
        data: { tipsDisabled: disabled },
        select: { tipsDisabled: true },
      });
      return { disabled: updated.tipsDisabled };
    },
  };
}

export type TipsService = ReturnType<typeof createTipsService>;
