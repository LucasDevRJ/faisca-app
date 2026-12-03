import type { SessionPriority } from '../../generated/prisma/client.js';
import { todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { loadAgenda } from '../appointments/appointments.service.js';
import { sessionCycleBoundaryAt, sessionsBetween, type AgendaData } from '../appointments/sessions.js';

export function priorityCycleDates(
  marks: Pick<SessionPriority, 'id' | 'markedAt'>[],
  agenda: AgendaData,
  now: Date,
): Map<string, string> {
  if (!marks.length) return new Map();
  const ordered = [...marks].sort((a, b) => a.markedAt.getTime() - b.markedAt.getTime());
  const from = todayInAppZone(ordered[0]!.markedAt);
  const sessions = sessionsBetween(agenda, from, todayInAppZone(now)).filter((session) => session.status === 'AGENDADA');
  const boundaries = sessions
    .filter((session, index) => session.date !== sessions[index - 1]?.date)
    .map((session) => ({ date: session.date, at: sessionCycleBoundaryAt(session).getTime() }))
    .filter((boundary) => boundary.at <= now.getTime());
  const ended = new Map<string, string>();
  let index = 0;
  for (const mark of ordered) {
    while (boundaries[index] && boundaries[index]!.at <= mark.markedAt.getTime()) index++;
    const boundary = boundaries[index];
    if (boundary) ended.set(mark.id, boundary.date);
  }
  return ended;
}

// A atividade sem destaque da DEC-147 pode receber a marca de leitura da psicóloga
// enquanto estiver na pauta atual. O pedido de leitura de Atividades segue independente.
export async function currentPriorityActivityIds(userId: string, ids: string[]): Promise<string[]> {
  const marks = await prisma.sessionPriority.findMany({
    where: { userId, activityId: { in: ids } },
    select: { id: true, markedAt: true, activityId: true },
  });
  if (!marks.length) return [];
  const ended = priorityCycleDates(marks, await loadAgenda(prisma, userId), new Date());
  return marks.flatMap((mark) => mark.activityId && !ended.has(mark.id) ? [mark.activityId] : []);
}
