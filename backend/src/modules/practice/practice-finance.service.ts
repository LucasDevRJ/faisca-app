import { AppError } from '../../errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { addDays, dateOnlyToDate, dateToDateOnly, startOfDayInAppZone, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { practiceAgendaWrite, practiceUnavailable } from './practice-agenda.service.js';
import type { PracticeChargeInput, PracticeFinanceQuery, PracticeFinanceYearQuery } from './practice-finance.schema.js';

// Consultas a receber há mais de 30 dias aparecem num aviso neutro, só dentro do Consultório.
const OVERDUE_DAYS = 30;
// O pagamento adiantado é aceito até um ano antes da consulta.
const PREPAID_DAYS = 365;

const entrySelect = {
  id: true,
  startsAt: true,
  endsAt: true,
  practicePatient: { select: { id: true, name: true, sessionFeeCents: true } },
  charge: { select: { status: true, amountCents: true, paidOn: true, method: true } },
} satisfies Prisma.PracticeConsultationSelect;

type EntryRow = Prisma.PracticeConsultationGetPayload<{ select: typeof entrySelect }>;

// Sem linha gravada, a consulta realizada está a receber pelo valor da ficha. O valor pago fica
// guardado no lançamento e não muda se o valor da ficha mudar depois. "Sem cobrança" não tem valor.
function toEntry({ id, startsAt, endsAt, practicePatient, charge }: EntryRow) {
  const status = charge?.status ?? 'PENDING';
  const amountCents = status === 'WAIVED' ? null
    : status === 'PAID' ? charge?.amountCents ?? null
      : charge?.amountCents ?? practicePatient.sessionFeeCents ?? null;
  return {
    consultationId: id,
    startsAt,
    endsAt,
    practicePatientId: practicePatient.id,
    name: practicePatient.name,
    status,
    amountCents,
    paidOn: charge?.paidOn ? dateToDateOnly(charge.paidOn) : null,
    method: charge?.method ?? null,
  };
}

function nextMonth(month: string) {
  const [year, value] = month.split('-').map(Number) as [number, number];
  return value === 12 ? `${year + 1}-01` : `${year}-${String(value + 1).padStart(2, '0')}`;
}

// Só a dona vê e altera: toda consulta é filtrada pelas fichas da profissional da sessão.
function realized(professionalId: string, practicePatientId: string | undefined, now: Date) {
  return {
    cancelledAt: null,
    startsAt: { lte: now },
    practicePatient: { professionalId, ...(practicePatientId ? { id: practicePatientId } : {}) },
  } satisfies Prisma.PracticeConsultationWhereInput;
}

export async function getPracticeFinance(professionalId: string, query: PracticeFinanceQuery) {
  if (query.practicePatientId) {
    // Arquivar não apaga o histórico de pagamentos da ficha.
    const own = await prisma.practicePatient.findFirst({
      where: { id: query.practicePatientId, professionalId },
      select: { id: true },
    });
    if (!own) throw new AppError(403, 'FORBIDDEN', 'Você não tem acesso a esta ficha.');
  }
  const now = new Date();
  const base = realized(professionalId, query.practicePatientId, now);
  const [monthRows, openRows] = await Promise.all([
    prisma.practiceConsultation.findMany({
      where: {
        ...base,
        AND: [{ startsAt: { gte: startOfDayInAppZone(`${query.month}-01`) } },
          { startsAt: { lt: startOfDayInAppZone(`${nextMonth(query.month)}-01`) } }],
      },
      orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
      select: entrySelect,
    }),
    prisma.practiceConsultation.findMany({
      where: { ...base, OR: [{ charge: { is: null } }, { charge: { status: 'PENDING' } }] },
      select: entrySelect,
    }),
  ]);

  const entries = monthRows.map(toEntry);
  const summary = { receivedCents: 0, pendingCents: 0, pendingWithoutAmount: 0, pendingCount: 0, paidCount: 0, waivedCount: 0 };
  for (const entry of entries) {
    if (entry.status === 'PAID') {
      summary.paidCount += 1;
      summary.receivedCents += entry.amountCents ?? 0;
    } else if (entry.status === 'WAIVED') {
      summary.waivedCount += 1;
    } else {
      summary.pendingCount += 1;
      if (entry.amountCents === null) summary.pendingWithoutAmount += 1;
      else summary.pendingCents += entry.amountCents;
    }
  }

  // Tudo o que está a receber até hoje, de qualquer mês, no mesmo filtro da tela.
  const overdueBefore = startOfDayInAppZone(addDays(todayInAppZone(now), -OVERDUE_DAYS));
  const openBalance = { count: 0, cents: 0, withoutAmount: 0, overdueCount: 0 };
  for (const entry of openRows.map(toEntry)) {
    openBalance.count += 1;
    if (entry.amountCents === null) openBalance.withoutAmount += 1;
    else openBalance.cents += entry.amountCents;
    if (entry.startsAt < overdueBefore) openBalance.overdueCount += 1;
  }

  return { month: query.month, entries, summary, openBalance };
}

// Resumo do ano (DEC-178): os pagamentos registrados como pagos, pela data do pagamento, de todas as
// fichas da dona da sessão (inclusive arquivadas). Consulta desmarcada fica fora, como no mês. Só soma
// o que a profissional registrou: não calcula imposto nem emite recibo. A lista traz o nome da ficha,
// como a planilha do mês (DEC-179, que corrige a DEC-178), só para a própria profissional.
export async function getPracticeFinanceYear(professionalId: string, query: PracticeFinanceYearQuery) {
  const year = Number(query.year);
  if (year > Number(todayInAppZone().slice(0, 4))) {
    throw new AppError(400, 'PRACTICE_INVALID_YEAR', 'Escolha um ano até o atual.');
  }
  const rows = await prisma.practiceCharge.findMany({
    where: {
      status: 'PAID',
      paidOn: { gte: dateOnlyToDate(`${year}-01-01`), lt: dateOnlyToDate(`${year + 1}-01-01`) },
      consultation: { cancelledAt: null, practicePatient: { professionalId } },
    },
    orderBy: [{ paidOn: 'asc' }, { consultationId: 'asc' }],
    select: {
      consultationId: true,
      amountCents: true,
      paidOn: true,
      method: true,
      consultation: { select: { startsAt: true, practicePatient: { select: { name: true } } } },
    },
  });

  const months = Array.from({ length: 12 }, (_, index) => ({
    month: `${year}-${String(index + 1).padStart(2, '0')}`,
    receivedCents: 0,
    paidCount: 0,
  }));
  const payments = rows.map(({ consultationId, amountCents, paidOn, method, consultation }) => ({
    consultationId,
    paidOn: dateToDateOnly(paidOn as Date),
    startsAt: consultation.startsAt,
    name: consultation.practicePatient.name,
    amountCents: amountCents ?? 0,
    method,
  }));
  let totalCents = 0;
  for (const payment of payments) {
    const month = months[Number(payment.paidOn.slice(5, 7)) - 1]!;
    month.receivedCents += payment.amountCents;
    month.paidCount += 1;
    totalCents += payment.amountCents;
  }
  return { year: query.year, totalCents, paidCount: payments.length, months, payments };
}

function chargeData(input: PracticeChargeInput) {
  if (input.status === 'PAID') {
    return { status: input.status, amountCents: input.amountCents, paidOn: dateOnlyToDate(input.paidOn), method: input.method };
  }
  return {
    status: input.status,
    amountCents: input.status === 'PENDING' ? input.amountCents : null,
    paidOn: null,
    method: null,
  };
}

export function savePracticeCharge(professionalId: string, consultationId: string, input: PracticeChargeInput) {
  return practiceAgendaWrite(professionalId, async (tx) => {
    const consultation = await tx.practiceConsultation.findFirst({
      where: { id: consultationId, practicePatient: { professionalId } },
      select: { startsAt: true, cancelledAt: true },
    });
    if (!consultation) throw practiceUnavailable();
    // Ficha arquivada também aceita: o pagamento pode chegar depois do fim do atendimento.
    const now = new Date();
    // A agenda só desmarca antes do horário; depois que começa, a consulta fica estável.
    if (consultation.cancelledAt || consultation.startsAt > now) {
      throw new AppError(409, 'PRACTICE_CONSULTATION_NOT_BILLABLE', 'Só dá para registrar o pagamento de uma consulta que já começou e não foi desmarcada.');
    }
    if (input.status === 'PAID') {
      const earliest = addDays(todayInAppZone(consultation.startsAt), -PREPAID_DAYS);
      if (input.paidOn > todayInAppZone(now) || input.paidOn < earliest) {
        throw new AppError(400, 'PRACTICE_INVALID_PAYMENT_DATE', 'Escolha uma data de pagamento até hoje e no máximo um ano antes da consulta.');
      }
    }
    const data = chargeData(input);
    await tx.practiceCharge.upsert({
      where: { consultationId },
      create: { consultationId, ...data },
      update: data,
    });
  });
}
