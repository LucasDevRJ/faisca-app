import { formatFullDate, todayInAppZone } from '../activities/week';
import type { PracticePatient } from './practice-api';

type LinkStatus = PracticePatient['linkStatus'];

export const LINK_STATUS_LABEL: Record<LinkStatus, string> = {
  ACTIVE: 'Vínculo ativo',
  UNLINKED: 'Sem vínculo',
  ENDED: 'Vínculo encerrado',
};

export const archivedLabel = (archivedAt: string) => `Arquivada em ${formatFullDate(todayInAppZone(new Date(archivedAt)))}`;

export function patientInitials(name: string) {
  const [firstPart, secondPart] = name.trim().split(/\s+/).filter(Boolean);
  if (!firstPart) return '?';
  const first = Array.from(firstPart)[0] ?? '';
  const second = secondPart ? (Array.from(secondPart)[0] ?? '') : '';
  return `${first}${second}`.toUpperCase();
}

export function linkBadgeClasses(status: LinkStatus) {
  return status === 'ACTIVE'
    ? 'inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary-text'
    : 'inline-flex items-center rounded-full border border-border bg-bg px-2.5 py-0.5 text-xs font-medium text-muted';
}
