import { z } from 'zod';

// Financeiro do Consultório (DEC-177). Valores em centavos, de R$ 0,01 a R$ 10.000,00 (os mesmos
// limites dos CHECKs da migration).
export const PRACTICE_AMOUNT_MAX_CENTS = 1_000_000;
export const practiceAmountCents = z.int().min(1).max(PRACTICE_AMOUNT_MAX_CENTS);

export const practiceFinanceQuery = z.strictObject({
  // Ano de 2020 a 2099: fora disso a data do fuso não é confiável e daria 500, não 400.
  month: z.string().regex(/^20[2-9]\d-(0[1-9]|1[0-2])$/, { error: 'Escolha um mês no formato AAAA-MM.' }),
  practicePatientId: z.uuid().optional(),
});

// Resumo do ano (DEC-178): soma os pagamentos pela data do pagamento. Ano de 2020 a 2099, como no mês;
// ano depois do atual é recusado no service, porque depende do fuso.
export const practiceFinanceYearQuery = z.strictObject({
  year: z.string().regex(/^20[2-9]\d$/, { error: 'Escolha um ano no formato AAAA.' }),
});

export const practiceChargeParams = z.object({ id: z.uuid() });

export const PRACTICE_PAYMENT_METHODS = ['PIX', 'DINHEIRO', 'CARTAO', 'TRANSFERENCIA'] as const;

// "A receber" pode ter valor próprio ou usar o da ficha (null). "Pago" guarda valor, data e forma.
// "Sem cobrança" (falta, cortesia) não entra em nenhuma soma.
export const practiceChargeInput = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('PENDING'), amountCents: practiceAmountCents.nullable() }),
  z.strictObject({
    status: z.literal('PAID'),
    amountCents: practiceAmountCents,
    paidOn: z.iso.date(),
    method: z.enum(PRACTICE_PAYMENT_METHODS),
  }),
  z.strictObject({ status: z.literal('WAIVED') }),
]);

export type PracticeFinanceQuery = z.infer<typeof practiceFinanceQuery>;
export type PracticeFinanceYearQuery = z.infer<typeof practiceFinanceYearQuery>;
export type PracticeChargeInput = z.infer<typeof practiceChargeInput>;
