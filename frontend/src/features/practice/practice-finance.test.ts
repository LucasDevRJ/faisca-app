import { describe, expect, it } from 'vitest';
import { buildFinanceCsv, buildYearCsv, neutralizeCell } from './practice-finance-csv';
import { centsToInput, formatCents, parseAmount, shiftMonth, type PracticeFinanceEntry } from './practice-finance-api';

describe('valores do Financeiro', () => {
  it('lê reais em centavos e recusa o que está fora dos limites', () => {
    expect(parseAmount('150')).toBe(15000);
    expect(parseAmount('150,5')).toBe(15050);
    expect(parseAmount(' R$ 1.500,00 ')).toBe(150000);
    expect(parseAmount('0,01')).toBe(1);
    expect(parseAmount('10.000,00')).toBe(1_000_000);
    expect(parseAmount('')).toBeNull();
    for (const invalid of ['0', '10.000,01', '150,123', '15.00', 'abc', '-10', '1,500.00']) {
      expect(parseAmount(invalid)).toBeUndefined();
    }
    expect(centsToInput(15050)).toBe('150,50');
    expect(centsToInput(null)).toBe('');
    expect(formatCents(15000)).toMatch(/^R\$\s150,00$/);
  });

  it('anda de mês em mês, inclusive na virada do ano', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-05', -14)).toBe('2025-03');
  });
});

describe('planilha do Financeiro (DEC-177)', () => {
  it('neutraliza células que viram fórmula e põe tudo entre aspas', () => {
    for (const value of ['=HYPERLINK("x")', '+1', '-Ana', '@soma', '\tTab', '\rCR', '  =espaço', '＝largura', '＋largura', '－largura', '＠largura']) {
      expect(neutralizeCell(value).startsWith(`"'`)).toBe(true);
    }
    expect(neutralizeCell('Ana "Fictícia"')).toBe('"Ana ""Fictícia"""');
    expect(neutralizeCell('150,00')).toBe('"150,00"');
  });

  it('monta o CSV com BOM, ponto e vírgula e datas completas, sem perder o nome', () => {
    const entry: PracticeFinanceEntry = {
      consultationId: 'c1', startsAt: '2026-12-01T17:00:00Z', endsAt: '2026-12-01T17:50:00Z', practicePatientId: 'f1',
      name: '=Ficha Fictícia', status: 'PAID', amountCents: 15000, paidOn: '2026-12-02', method: 'PIX',
    };
    const csv = buildFinanceCsv([entry]);
    expect(csv.startsWith('﻿"Data";"Horário";"Paciente"')).toBe(true);
    expect(csv).toContain(`"01/12/2026";"14:00";"'=Ficha Fictícia";"Pago";"150,00";"02/12/2026";"Pix"`);
  });

  it('monta a planilha do ano pela data do pagamento, com o nome neutralizado', () => {
    const csv = buildYearCsv([
      { consultationId: 'c1', paidOn: '2026-01-05', startsAt: '2025-12-30T17:00:00Z', name: '=HYPERLINK("http://exemplo.test")', amountCents: 15000, method: 'PIX' },
      { consultationId: 'c2', paidOn: '2026-01-06', startsAt: '2026-01-06T17:00:00Z', amountCents: 9000, method: null },
    ]);
    expect(csv.startsWith('\uFEFF"Data do pagamento";"Data da consulta";"Paciente";"Valor (R$)";"Forma"\r\n')).toBe(true);
    expect(csv).toContain('"05/01/2026";"30/12/2025";"\'=HYPERLINK(""http://exemplo.test"")";"150,00";"Pix"');
    // Sem nome (API anterior ainda no ar), a célula fica vazia.
    expect(csv).toContain('"06/01/2026";"06/01/2026";"";"90,00";""');
  });
});
