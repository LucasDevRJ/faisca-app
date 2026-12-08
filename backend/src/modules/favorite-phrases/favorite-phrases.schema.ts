import { z } from 'zod';

// Código fixo de uma frase de acolhimento (DEC-167): f01, f02... O mesmo formato do CHECK no banco.
export const phraseParamsSchema = z.strictObject({
  phraseId: z.string().regex(/^f[0-9]{2}$/, 'Frase inválida.'),
});

// PUT e DELETE não têm corpo: qualquer campo (userId, patientId...) é 400.
export const emptyBodySchema = z.strictObject({});
