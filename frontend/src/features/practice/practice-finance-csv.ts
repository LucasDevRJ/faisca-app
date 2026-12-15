import { formatFullDate, nowTimeInAppZone, todayInAppZone } from '../activities/week';
import { centsToInput, chargeStatusLabel, paymentMethodLabel, type PracticeFinanceEntry } from './practice-finance-api';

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

// O nome do arquivo não leva nome de paciente: ele fica no histórico de downloads.
export function downloadFinanceCsv(month: string, entries: PracticeFinanceEntry[]) {
  const url = URL.createObjectURL(new Blob([buildFinanceCsv(entries)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `faisca-financeiro-${month}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
