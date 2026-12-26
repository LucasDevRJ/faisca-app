import type { Request, RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';
import { prisma } from '../lib/prisma.js';
import {
  clearSessionCookie,
  readSessionToken,
  SESSION_COOKIE,
  setSessionCookie,
  shouldRenewSession,
} from '../lib/session.js';
import type { Palette, ProfessionalKind } from '../generated/prisma/client.js';

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  hasPatientProfile: boolean;
  hasTherapistProfile: boolean;
  professionalKind: ProfessionalKind | null;
  // Versão do aviso de privacidade aceita (DEC-036); a área de RPD exige a atual (DEC-039).
  privacyVersion: string | null;
  // Última novidade vista (card de Novidades, DEC-054).
  seenAnnouncement: string | null;
  // Paleta de cores escolhida (DEC-063); null = Sálvia.
  palette: Palette | null;
  // Ajustes de acessibilidade da conta (DEC-076).
  directLanguage: boolean;
  oneThingAtATime: boolean;
  comfortableReading: boolean;
  noTimePressure: boolean;
  reducedMotion: boolean;
  livelyMotion: boolean;
  // Aviso de login novo (DEC-091).
  loginAlertEnabled: boolean;
  announcementEmailsEnabled: boolean;
  // Dicas discretas de recursos do app (DEC-163, issue #153).
  tipsDisabled: boolean;
  // Verificação em duas etapas (DEC-092): usado para sinalizar acesso à área da equipe (DEC-155).
  twoFactorEmail: boolean;
  totpEnabledAt: Date | null;
};

function unauthenticated() {
  return new AppError(401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.');
}

// Base de toda rota com dado de usuário. A autorização por perfil e vínculo (DEC-011)
// vem depois, em middlewares próprios, sempre em cima deste.
export const requireAuth: RequestHandler = async (req, res, next) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  const session = typeof token === 'string' ? await readSessionToken(token) : null;

  const user = session
    ? await prisma.user.findUnique({
        where: { id: session.userId },
        select: {
          id: true,
          name: true,
          email: true,
          hasPatientProfile: true,
          hasTherapistProfile: true,
          professionalKind: true,
          emailConfirmedAt: true,
          sessionVersion: true,
          privacyVersion: true,
          seenAnnouncement: true,
          palette: true,
          directLanguage: true,
          oneThingAtATime: true,
          comfortableReading: true,
          noTimePressure: true,
          reducedMotion: true,
          livelyMotion: true,
          loginAlertEnabled: true,
          announcementEmailsEnabled: true,
          tipsDisabled: true,
          twoFactorEmail: true,
          totpEnabledAt: true,
        },
      })
    : null;

  // sessionVersion diferente = a senha foi redefinida depois que esta sessão foi criada.
  if (!session || !user || !user.emailConfirmedAt || user.sessionVersion !== session.sessionVersion) {
    if (token !== undefined) clearSessionCookie(res);
    throw unauthenticated();
  }

  if (shouldRenewSession(session.issuedAt)) {
    await setSessionCookie(res, user.id, user.sessionVersion, session.sessionId);
  }

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    hasPatientProfile: user.hasPatientProfile,
    hasTherapistProfile: user.hasTherapistProfile,
    professionalKind: user.professionalKind,
    privacyVersion: user.privacyVersion,
    seenAnnouncement: user.seenAnnouncement,
    palette: user.palette,
    directLanguage: user.directLanguage,
    oneThingAtATime: user.oneThingAtATime,
    comfortableReading: user.comfortableReading,
    noTimePressure: user.noTimePressure,
    reducedMotion: user.reducedMotion,
    livelyMotion: user.livelyMotion,
    loginAlertEnabled: user.loginAlertEnabled,
    announcementEmailsEnabled: user.announcementEmailsEnabled,
    tipsDisabled: user.tipsDisabled,
    twoFactorEmail: user.twoFactorEmail,
    totpEnabledAt: user.totpEnabledAt,
  };
  req.sessionId = session.sessionId;
  req.sessionVersion = user.sessionVersion;
  next();
};

// Para controllers atrás do requireAuth: evita o `req.user!` espalhado pelo código.
export function getAuthUser(req: Request): AuthUser {
  if (!req.user) throw unauthenticated();
  return req.user;
}

export type AuthSession = { userId: string; sessionId: string; sessionVersion: number };

// A conta e a sessão (o aparelho) juntas, sempre completas: num filtro do Prisma, um campo undefined
// deixaria de filtrar em vez de recusar.
export function getAuthSession(req: Request): AuthSession {
  const { sessionId, sessionVersion } = req;
  if (sessionId === undefined || sessionVersion === undefined) throw unauthenticated();
  return { userId: getAuthUser(req).id, sessionId, sessionVersion };
}
