// Catálogo de dicas discretas de recursos do app (DEC-163, issue #153).
// Os textos ficam no front; a API guarda apenas quais ids a pessoa já viu, a data em que viu
// (para garantir no máximo uma por dia) e se ela desligou as dicas em Conta.

export const TIP_ID_MAX = 64;

export const TIP_IDS = [
  'account-appearance',
  'install-pwa',
  'search-records',
  'dictation',
  'about-me',
  'security-2fa',
  'therapist-workflow',
] as const;

export type TipId = (typeof TIP_IDS)[number];
export type TipAudience = 'TODOS' | 'PACIENTE' | 'TERAPEUTA';

const TIP_AUDIENCE: Record<TipId, TipAudience> = {
  'account-appearance': 'TODOS',
  'install-pwa': 'TODOS',
  'search-records': 'PACIENTE',
  dictation: 'PACIENTE',
  'about-me': 'PACIENTE',
  'security-2fa': 'TODOS',
  'therapist-workflow': 'TERAPEUTA',
};

export function tipAudience(tipId: TipId): TipAudience {
  return TIP_AUDIENCE[tipId];
}

export function isTipFor(tipId: TipId, profiles: { patient: boolean; therapist: boolean }): boolean {
  const audience = TIP_AUDIENCE[tipId];
  if (audience === 'PACIENTE') return profiles.patient;
  if (audience === 'TERAPEUTA') return profiles.therapist;
  return true;
}
