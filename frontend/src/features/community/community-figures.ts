export const communityShapes = {
  faiscas: { label: 'Faíscas', path: 'M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8L10 3ZM19 13v6m-3-3h6M19 3v4m-2-2h4' },
  folha: { label: 'Folha', path: 'M4 16C2 8 10 4 20 4c0 10-4 17-11 15-2-.5-4-2-5-3ZM4 20 15 9' },
  broto: { label: 'Broto', path: 'M12 21v-8m0 2c-7 0-9-4-9-8 5 0 9 2 9 8Zm0-2c0-6 4-9 9-9 0 5-2 9-9 9Z' },
  flor: { label: 'Flor', path: 'M12 9C7 4 15 0 15 7c5-3 8 5 2 5 5 3 0 9-4 5-1 6-9 4-7-2-6 0-5-8 1-7 0-5 6-5 5 1ZM12 10.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z' },
  bosque: { label: 'Bosque', path: 'm9 3-5 7h2l-3 5h12l-3-5h2L9 3Zm0 12v6m8-15 4 6h-2l3 5h-5m1 0v4' },
  montanha: { label: 'Montanha', path: 'm2 20 7-12 4 7 3-5 6 10H2Zm4-7 3 2 2-2m4-1 2 2 1-1' },
  sol: { label: 'Sol', path: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-5v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.5 1.5m11.2 11.2 1.5 1.5m0-14.2-1.5 1.5M6.4 17.6l-1.5 1.5' },
  lua: { label: 'Lua', path: 'M21 15.1A9.2 9.2 0 1 1 9 3a8 8 0 0 0 12 12.1Z' },
  nuvem: { label: 'Nuvem', path: 'M6 18a4.5 4.5 0 1 1 .4-9 6 6 0 0 1 11.2 2H19a3.5 3.5 0 0 1 0 7H6Z' },
  passaro: { label: 'Pássaro', path: 'M3 17c4 1 5-5 9-5 2.8 0 3-5 6-5 1.5 0 2.5 1 3 2l2 1-3 1c-1 5-4 8-9 8H5l-2-2Zm7 2-1 2m5-2 1 2M18 9h.01' },
  peixe: { label: 'Peixe', path: 'M2 12c4-6 10-8 15-2l5-3v10l-5-3C12 20 6 18 2 12Zm5 0h.01' },
  concha: { label: 'Concha', path: 'M9 20c-4-2-7-6-7-10 0-2 2-3 4-3 0-2 3-4 6-4s6 2 6 4c2 0 4 1 4 3 0 4-3 8-7 10H9Zm3-1V7m-3 12L6 10m9 9 3-9' },
} as const;

export const communityTones = {
  salvia: { label: 'Sálvia', classes: 'bg-figure-salvia text-figure-salvia-ink' },
  lavanda: { label: 'Lavanda', classes: 'bg-figure-lavanda text-figure-lavanda-ink' },
  oceano: { label: 'Oceano', classes: 'bg-figure-oceano text-figure-oceano-ink' },
  areia: { label: 'Areia', classes: 'bg-figure-areia text-figure-areia-ink' },
  pessego: { label: 'Pêssego', classes: 'bg-figure-pessego text-figure-pessego-ink' },
  ambar: { label: 'Âmbar', classes: 'bg-figure-ambar text-figure-ambar-ink' },
} as const;

export type CommunityShape = keyof typeof communityShapes;
export type CommunityTone = keyof typeof communityTones;
export type CommunityAvatarKey = `${CommunityShape}:${CommunityTone}`;

export function readCommunityAvatar(key: CommunityAvatarKey | null | undefined) {
  const [shape, tone, extra] = key?.split(':') ?? [];
  if (!shape || !tone || extra !== undefined || !Object.hasOwn(communityShapes, shape) || !Object.hasOwn(communityTones, tone)) return null;
  return { shape: shape as CommunityShape, tone: tone as CommunityTone };
}
