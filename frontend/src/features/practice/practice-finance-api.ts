import { api } from '../../lib/api';

// Financeiro do Consultório (DEC-177): só da profissional; o paciente não vê nada disso.
export type PracticeChargeStatus = 'PENDING' | 'PAID' | 'WAIVED';
export type PracticePaymentMethod = 'PIX' | 'DINHEIRO' | 'CARTAO' | 'TRANSFERENCIA';

export type PracticeFinanceEntry = {
  consultationId: string;
  startsAt: string;
  endsAt: string;
  practicePatientId: string;
  name: string;
  status: PracticeChargeStatus;
  amountCents: number | null;
  paidOn: string | null;
  method: PracticePaymentMethod | null;
};

export type PracticeFinance = {
  month: string;
  entries: PracticeFinanceEntry[];
  summary: {
    receivedCents: number;
    pendingCents: number;
    pendingWithoutAmount: number;
    pendingCount: number;
    paidCount: number;
    waivedCount: number;
  };
  openBalance: { count: number; cents: number; withoutAmount: number; overdueCount: number };
};

export type PracticeChargeInput =
  | { status: 'PENDING'; amountCents: number | null }
  | { status: 'PAID'; amountCents: number; paidOn: string; method: PracticePaymentMethod }
  | { status: 'WAIVED' };

export const PRACTICE_FINANCE_PATH = '/consultorio/financeiro';
export const practiceFinanceHref = (practicePatientId: string) =>
  `${PRACTICE_FINANCE_PATH}?ficha=${encodeURIComponent(practicePatientId)}`;

export const chargeStatusLabel: Record<PracticeChargeStatus, string> = {
  PENDING: 'A receber',
  PAID: 'Pago',
  WAIVED: 'Sem cobrança',
};

export const paymentMethodLabel: Record<PracticePaymentMethod, string> = {
  PIX: 'Pix',
  DINHEIRO: 'Dinheiro',
  CARTAO: 'Cartão',
  TRANSFERENCIA: 'Transferência',
};

export async function fetchPracticeFinance(month: string, practicePatientId?: string, signal?: AbortSignal) {
  const params = practicePatientId ? { month, practicePatientId } : { month };
  const { data } = await api.get<PracticeFinance>('/practice/finance', { params, signal });
  return data;
}

export async function savePracticeCharge(consultationId: string, input: PracticeChargeInput) {
  await api.put(`/practice/finance/consultations/${encodeURIComponent(consultationId)}`, input);
}

// Valores em centavos, de R$ 0,01 a R$ 10.000,00 (os mesmos limites da API).
export const MAX_AMOUNT_CENTS = 1_000_000;
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatCents(cents: number) {
  return brl.format(cents / 100);
}

// "150,00" no campo, sem o símbolo, para a pessoa editar.
export function centsToInput(cents: number | null) {
  return cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');
}

// Aceita "150", "150,5", "150,50", "1.500,00" e "R$ 150,00". Vazio vira null; inválido, undefined.
export function parseAmount(text: string): number | null | undefined {
  const value = text.replace(/R\$/i, '').replace(/\s/g, '');
  if (!value) return null;
  const match = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(value);
  if (!match) return undefined;
  const reais = Number(match[1]!.replaceAll('.', ''));
  const cents = reais * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents >= 1 && cents <= MAX_AMOUNT_CENTS ? cents : undefined;
}

export const amountError = 'Informe um valor entre R$ 0,01 e R$ 10.000,00.';

// Meses no formato AAAA-MM, no fuso do app (a data de hoje vem de todayInAppZone).
export function shiftMonth(month: string, delta: number) {
  const [year, value] = month.split('-').map(Number) as [number, number];
  const index = year * 12 + (value - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

const monthName = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' });

// "dezembro de 2026".
export function formatMonth(month: string) {
  return monthName.format(new Date(`${month}-01T12:00:00Z`));
}
