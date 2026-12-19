import { describe, expect, it } from 'vitest';
import type { AgendaData } from '../appointments/sessions.js';
import { priorityCycleDates } from './priority-cycles.js';

const at = (value: string) => new Date(value);
const mark = { id: 'marca-ficticia', markedAt: at('2026-10-12T14:10:00-03:00') };
const agenda: AgendaData = {
  schedules: [{ id: 'agenda-ficticia', startDate: '2026-10-12', time: '15:00', frequency: 'SEMANAL', endDate: null }],
  exceptions: [], pauses: [], extras: [],
};

describe('pauta da consulta (DEC-109, DEC-153 e DEC-182)', () => {
  it('mantém a pauta durante a sessão, arquiva 2 horas depois e leva marcas novas para a próxima', () => {
    expect(priorityCycleDates([mark], agenda, at('2026-10-12T14:59:00-03:00')).size).toBe(0);
    expect(priorityCycleDates([mark], agenda, at('2026-10-12T15:00:00-03:00')).size).toBe(0);
    expect(priorityCycleDates([mark], agenda, at('2026-10-12T16:59:00-03:00')).size).toBe(0);
    const after = { id: 'marca-nova', markedAt: at('2026-10-12T17:00:00-03:00') };
    expect([...priorityCycleDates([after, mark], agenda, at('2026-10-12T17:00:00-03:00'))])
      .toEqual([[mark.id, '2026-10-12']]);
  });

  it('mantém a pauta se a consulta é cancelada e usa a nova data se é remarcada', () => {
    const exception = { scheduleId: 'agenda-ficticia', originalDate: '2026-10-12', reason: 'Motivo fictício' };
    const afterOriginal = at('2026-10-13T10:00:00-03:00');
    const canceled: AgendaData = {
      ...agenda, exceptions: [{ ...exception, type: 'DESMARCADA', newDate: null, newTime: null }],
    };
    const moved: AgendaData = {
      ...agenda, exceptions: [{ ...exception, type: 'REMARCADA', newDate: '2026-10-14', newTime: '18:30' }],
    };
    expect(priorityCycleDates([mark], canceled, afterOriginal).size).toBe(0);
    expect(priorityCycleDates([mark], moved, afterOriginal).size).toBe(0);
    expect(priorityCycleDates([mark], moved, at('2026-10-14T20:29:00-03:00')).size).toBe(0);
    expect(priorityCycleDates([mark], moved, at('2026-10-14T20:30:00-03:00')).get(mark.id)).toBe('2026-10-14');
  });

  it('mantém a pauta aberta sem consulta e espera o fim do dia da avulsa antiga sem hora', () => {
    const noAgenda = { ...agenda, schedules: [] };
    const legacy = { ...noAgenda, extras: [{ id: 'avulsa-ficticia', date: '2026-10-12', time: null }] };
    const sameDay = at('2026-10-12T23:59:59-03:00');
    const nextDay = at('2026-10-13T00:00:00-03:00');
    expect(priorityCycleDates([mark], noAgenda, nextDay).size).toBe(0);
    expect(priorityCycleDates([mark], legacy, sameDay).size).toBe(0);
    expect(priorityCycleDates([mark], legacy, nextDay).get(mark.id)).toBe('2026-10-12');
  });
});
