import { formatFullDate, nowTimeInAppZone, todayInAppZone } from '../activities/week';
import {
  centsToInput, chargeStatusLabel, paymentMethodLabel, type PracticeFinanceEntry, type PracticeYearPayment,
} from './practice-finance-api';

// Planilha do financeiro (DEC-177): montada no aparelho, sem rota nem cópia no servidor.
// Uma célula que começa com = + - @ (ou TAB e quebra de linha, mesmo depois de espaços, e as
// versões de largura total) vira fórmula no Excel e no LibreOffice. O apóstrofo na frente faz a
// planilha mostrar o texto como texto.
const FORMULA_START = /^[\s\u3000]*[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20]/;

export function neutralizeCell(value: string) {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

const header = ['Data', 'Horário', 'Paciente', 'Situação', 'Valor (R$)', 'Pago em', 'Forma'];

export function buildFinanceCsv(entries: PracticeFinanceEntry[]) {
  const rows = entries.map((entry) => {
    const start = new Date(entry.startsAt);
    return [
      formatFullDate(todayInAppZone(start)),
      nowTimeInAppZone(start),
      entry.name,
      chargeStatusLabel[entry.status],
      centsToInput(entry.amountCents),
      entry.paidOn ? formatFullDate(entry.paidOn) : '',
      entry.method ? paymentMethodLabel[entry.method] : '',
    ];
  });
  // BOM e ponto e vírgula: o Excel em português abre com acentos e colunas certas.
  return '\uFEFF' + [header, ...rows].map((row) => row.map(neutralizeCell).join(';')).join('\r\n') + '\r\n';
}

const toCsv = (rows: string[][]) =>
  '\uFEFF' + rows.map((row) => row.map(neutralizeCell).join(';')).join('\r\n') + '\r\n';

// Planilha do ano (DEC-178, DEC-179): os pagamentos pela data do pagamento, com a coluna Paciente como
// a do mês. O nome é texto livre da profissional e passa pela mesma neutralização.
const yearHeader = ['Data do pagamento', 'Data da consulta', 'Paciente', 'Valor (R$)', 'Forma'];

export function buildYearCsv(payments: PracticeYearPayment[]) {
  return toCsv([yearHeader, ...payments.map((payment) => [
    formatFullDate(payment.paidOn),
    formatFullDate(todayInAppZone(new Date(payment.startsAt))),
    payment.name ?? '',
    centsToInput(payment.amountCents),
    // Forma desconhecida (API mais nova que o front) fica vazia, sem impedir o download.
    (payment.method && paymentMethodLabel[payment.method]) || '',
  ])]);
}

// O nome do arquivo não leva nome de paciente: ele fica no histórico de downloads.
function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadFinanceCsv(month: string, entries: PracticeFinanceEntry[]) {
  download(`faisca-financeiro-${month}.csv`, buildFinanceCsv(entries));
}

export function downloadYearCsv(year: string, payments: PracticeYearPayment[]) {
  download(`faisca-financeiro-${year}.csv`, buildYearCsv(payments));
}
