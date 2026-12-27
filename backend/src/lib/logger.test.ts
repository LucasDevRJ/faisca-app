import { Writable } from 'node:stream';
import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { logRedactPaths } from './logger.js';

// Regra 7: o que o financeiro do Consultório devolve nunca vai para o log (DEC-177).
function logged(value: object) {
  const lines: string[] = [];
  const stream = new Writable({ write(chunk, _encoding, done) { lines.push(String(chunk)); done(); } });
  pino({ redact: { paths: logRedactPaths, censor: '[REDACTED]' } }, stream).info(value, 'teste');
  return lines.join('');
}

describe('logger: redact (regra 7)', () => {
  it('oculta conteúdo do PDF e identificação do relatório do ciclo (DEC-199)', () => {
    const output = logged({ patientName: 'Paciente Fictícia', pdf: 'PDF com dados fictícios', report: { patientName: 'Outra Pessoa Fictícia', pdf: 'Outro PDF fictício' } });
    for (const value of ['Paciente Fictícia', 'PDF com dados fictícios', 'Outra Pessoa Fictícia', 'Outro PDF fictício']) expect(output).not.toContain(value);
  });
  it('não grava anexos, imagens, legendas nem aviso sensível', () => {
    const output = logged({
      attachment: { caption: 'Legenda fictícia', sensitive: true, sensitiveReason: 'Motivo fictício' },
      picture: { image: 'bytes fictícios' },
      req: {
        headers: {
          'x-attachment-caption': 'Texto fictício',
          'x-attachment-sensitive': 'true',
          'x-attachment-sensitive-reason': 'Gatilho%20ficticio',
        },
      },
    });
    for (const value of ['Legenda fictícia', 'Motivo fictício', 'bytes fictícios', 'Texto fictício', 'Gatilho%20ficticio']) {
      expect(output).not.toContain(value);
    }
  });
  it('não grava nome, valores e datas do financeiro, nem nas listas e somas', () => {
    const output = logged({
      entries: [{ name: 'Ficha Fictícia', amountCents: 15000, paidOn: '2026-12-01' }],
      summary: { receivedCents: 12000, pendingCents: 30000 },
      openBalance: { count: 2, cents: 40000 },
      charge: { amountCents: 9000 },
      sessionFeeCents: 17000,
    });
    for (const secret of ['Ficha Fictícia', '15000', '2026-12-01', '12000', '30000', '40000', '9000', '17000']) {
      expect(output).not.toContain(secret);
    }
  });

  it('não grava o resumo do ano: total, meses e pagamentos (DEC-178)', () => {
    const output = logged({
      totalCents: 47000,
      months: [{ month: '2025-01', receivedCents: 27000 }],
      payments: [{ name: 'Ana Fictícia', amountCents: 15000, paidOn: '2025-01-05' }],
    });
    for (const secret of ['47000', '27000', 'Ana Fictícia', '15000', '2025-01-05']) {
      expect(output).not.toContain(secret);
    }
  });

  it('não grava os registros de sessão, nem as chaves que os cifram (DEC-193)', () => {
    const note = {
      kind: 'RESERVADO', text: 'Relato fictício', occurredOn: '2026-12-10', content: 'v1.cifrado',
      consultation: { startsAt: '2026-12-11T17:00:00.000Z' },
    };
    const output = logged({
      // A resposta do detalhe, o corpo de um pedido e a lista da ficha.
      ...note,
      previousVersions: [{ ...note, text: 'Versão anterior fictícia' }],
      body: note,
      notes: [note],
      PRACTICE_NOTES_KEYS: 'a1a1a1',
      env: { PRACTICE_NOTES_KEYS: 'a1a1a1' },
    });
    for (const secret of ['RESERVADO', 'Relato fictício', '2026-12-10', '2026-12-11', 'v1.cifrado', 'Versão anterior', 'a1a1a1']) {
      expect(output).not.toContain(secret);
    }
  });
});
