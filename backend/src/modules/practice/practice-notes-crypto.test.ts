import { describe, expect, it } from 'vitest';
import { parseKeyRing, UnreadableTextError } from '../../lib/encrypted-text.js';
import { openNote, sealNote, type NoteIdentity } from './practice-notes-crypto.js';

// Chave, ids e textos fictícios.
const ring = parseKeyRing('a1'.repeat(32));
const FINALIZED = new Date('2026-12-25T12:00:00.000Z');
const identity = (note: Pick<NoteIdentity, 'version' | 'kind'>, finalizedAt: Date | null = FINALIZED): NoteIdentity => ({
  professionalId: '11111111-1111-4111-8111-111111111111',
  practicePatientId: '22222222-2222-4222-8222-222222222222',
  noteId: '33333333-3333-4333-8333-333333333333',
  finalizedAt,
  ...note,
});

describe('texto dos registros de sessão (DEC-193)', () => {
  // Se este teste falhar, os registros que já estão no banco deixaram de abrir. Não atualize os vetores:
  // desfaça a mudança, ou passe os textos para a forma nova antes. Eles foram feitos fora deste código,
  // com o WebCrypto, um para cada tipo.
  it('continua abrindo os registros gravados antes (vetores fixos)', () => {
    const stored: [NoteIdentity, string, string][] = [
      [
        identity({ version: 1, kind: 'DEMANDA' }, null),
        'v1.bae85cba.KW1uqEixNWpExCwG.wa6DDND4ykdVU--QlX1O0g.zPOV-ditfAgy7OOTU4WPrS7FpEVO83S3IJMiZ82rp-6sN8C6',
        'Texto fictício: demanda, versão 1.',
      ],
      [
        identity({ version: 1, kind: 'EVOLUCAO' }),
        'v1.bae85cba.-XsDjRjPD6UKDqcf.-Yq9FEN6DELyLn6cXAy2-A.hd6VJ03CK1GAJNyCnP_5YXW6rS8b7LYDpVOazqgXegdgW85DFg',
        'Texto fictício: evolucao, versão 1.',
      ],
      [
        identity({ version: 2, kind: 'ENCERRAMENTO' }),
        'v1.bae85cba.UIZSmn8VZb0O_tc8.x0TX8Bi4zTCSllgKEWOIDA.Ps1at8YJrr-65NkJwBI5hk9Hvx6I_zXLzXQCV1sjETFf1-3k5mwCegg',
        'Texto fictício: encerramento, versão 2.',
      ],
      [
        identity({ version: 3, kind: 'RESERVADO' }),
        'v1.bae85cba.eHXc6MXbwAw8yELK.pAA3wKHDDOfCYU4LyVMNrA.vZ_MhjrWtdZFb1XTFIBkInmxrEQGsuH4KJMPGL0i6tRVCf1Hbr4',
        'Texto fictício: reservado, versão 3.',
      ],
    ];
    for (const [note, content, text] of stored) expect(openNote(ring, note, content), note.kind).toBe(text);
  });

  it('só abre no lugar em que foi escrito', () => {
    const note = identity({ version: 1, kind: 'RESERVADO' });
    const content = sealNote(ring, note, 'Texto fictício.');
    expect(openNote(ring, note, content)).toBe('Texto fictício.');
    // O instante em que foi finalizado não entra na cifra: só se foi ou não.
    expect(openNote(ring, { ...note, finalizedAt: new Date(0) }, content)).toBe('Texto fictício.');
    const other = '44444444-4444-4444-8444-444444444444';
    for (const change of [
      { professionalId: other }, { practicePatientId: other }, { noteId: other }, { version: 2 }, { kind: 'EVOLUCAO' }, { finalizedAt: null },
    ] satisfies Partial<NoteIdentity>[]) {
      expect(() => openNote(ring, { ...note, ...change }, content), JSON.stringify(change)).toThrow(UnreadableTextError);
    }
  });
});
