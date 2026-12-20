import { createHash } from 'node:crypto';
import { AppError } from '../../errors/app-error.js';
import type { Prisma, RecordMention } from '../../generated/prisma/client.js';
import { coversArea } from '../auth/privacy.js';
import { ACCESS, delegate, hasBoxContent } from './record-access.js';
import type { LinkedRecordType } from './record-links.schema.js';
import { RECORD_MENTIONS_MAX, type RecordMentionInput } from './record-mentions.schema.js';

const TEXT_FIELDS: Partial<Record<LinkedRecordType, readonly string[]>> = {
  ACTIVITY: ['observation'],
  THOUGHT_RECORD: ['situation', 'automaticThought', 'behavior', 'consequence', 'alternativeExplanation'],
  TENSION_EPISODE: ['situation', 'behavior', 'consequence'],
  ACTION: ['observation'],
  TASK: ['description', 'responseText'],
  SLEEP_MOOD: ['moodWord'],
};

// Somente os campos narrativos gravados na operação podem ganhar ou perder menções.
function textFields(type: LinkedRecordType, values: object): Record<string, string | null> {
  const row = values as Record<string, unknown>;
  if (type === 'PLAN_ENTRY' && Array.isArray(row.answers)) {
    return Object.fromEntries(row.answers.map((answer, index) => [`answer:${index}`, answer as string]));
  }
  return Object.fromEntries((TEXT_FIELDS[type] ?? []).flatMap((field) => {
    const value = row[field];
    return typeof value === 'string' || value === null ? [[field, value]] : [];
  }));
}

function digest(text: string) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

// A revisão da caixa de humor depende só do seu próprio texto. O updatedAt comum à caixa de
// remédio revelaria à profissional uma alteração de outra área, mesmo sem compartilhamento.
export function recordMentionVersion(type: LinkedRecordType, row: Record<string, unknown>) {
  if (type === 'SLEEP_MOOD') return digest(JSON.stringify([row.id, row.moodWord]));
  return row.updatedAt instanceof Date ? row.updatedAt.toISOString() : undefined;
}

function invalidMention() {
  return new AppError(400, 'INVALID_RECORD_MENTION', 'Confira as menções no texto e tente novamente.');
}

function validOffset(text: string, offset: number) {
  // Não parte um par substituto de um caractere Unicode.
  const char = text.charCodeAt(offset);
  return offset >= 0 && offset <= text.length && !(char >= 0xdc00 && char <= 0xdfff);
}

// A operação de gravação do registro já abriu a transação e segurou a trava das ligações.
// A ausência de mentions preserva os campos intactos de clientes antigos e descarta coordenadas
// antigas somente quando o texto mudou. Um array vazio retira as menções dos campos enviados.
export async function saveRecordMentions(
  tx: Prisma.TransactionClient,
  userId: string,
  sourceType: LinkedRecordType,
  sourceId: string,
  values: object,
  mentions?: RecordMentionInput[],
) {
  const fields = textFields(sourceType, values);
  const keys = Object.keys(fields);
  if (keys.length === 0 && !mentions?.length) return;
  const where = { sourceType, sourceId, field: { in: keys }, link: { userId } };
  if (!mentions) {
    await tx.recordMention.deleteMany({ where: { ...where, OR: keys.map((field) => {
      const value = fields[field];
      return { field, ...(typeof value === 'string' && { textHash: { not: digest(value) } }) };
    }) } });
    return;
  }

  const user = await tx.user.findUnique({ where: { id: userId }, select: { privacyVersion: true } });
  const requireArea = (type: LinkedRecordType) => {
    const area = ACCESS[type].privacy;
    if (area && !coversArea(user?.privacyVersion ?? null, area)) {
      throw new AppError(403, 'PRIVACY_CONSENT_REQUIRED', 'Leia e aceite o aviso de privacidade atualizado para usar essas áreas.');
    }
  };
  requireArea(sourceType);
  for (const mention of mentions) {
    const value = fields[mention.field];
    if (typeof value !== 'string' || !value.length) {
      throw new AppError(400, 'INVALID_RECORD_MENTION', 'Escreva algo no campo em que inseriu a menção.');
    }
    if (!validOffset(value, mention.offset)
      || (sourceType === mention.targetType && sourceId === mention.targetId)) throw invalidMention();
    requireArea(mention.targetType);
  }
  const retained = await tx.recordMention.count({ where: { sourceType, sourceId, field: { notIn: keys }, link: { userId } } });
  if (retained + mentions.length > RECORD_MENTIONS_MAX) throw invalidMention();
  // Só depois de validar as posições é que substituímos os metadados. Uma falha reverte também o registro.
  await tx.recordMention.deleteMany({ where });
  const links = new Map<string, string>();
  for (const [order, mention] of mentions.entries()) {
    const { targetType, targetId } = mention;
    const key = `${targetType}:${targetId}`;
    let linkId = links.get(key);
    if (!linkId) {
      const target = await delegate(targetType, tx).findFirst({ where: { id: targetId, userId } });
      if (!target || !hasBoxContent(targetType, target)) throw new AppError(404, 'RECORD_NOT_FOUND', 'Registro não encontrado.');
      const existing = await tx.recordLink.findFirst({ where: { userId, OR: [
        { sourceType, sourceId, targetType, targetId },
        { sourceType: targetType, sourceId: targetId, targetType: sourceType, targetId: sourceId },
      ] }, orderBy: { kind: 'asc' } });
      const pair = `${sourceType}:${sourceId}` < key
        ? { sourceType, sourceId, targetType, targetId }
        : { sourceType: targetType, sourceId: targetId, targetType: sourceType, targetId: sourceId };
      const link = existing ?? await tx.recordLink.create({ data: { userId, ...pair, kind: 'RELATED' } });
      linkId = link.id;
      links.set(key, linkId);
    }
    await tx.recordMention.create({ data: {
      linkId, sourceType, sourceId, field: mention.field, offset: mention.offset, order,
      textHash: digest(fields[mention.field]!),
    } });
  }
}

// O hash e os dados de referência brutos nunca saem na resposta. Só posições do texto que
// continua igual às coordenadas gravadas; a relação já foi filtrada pelas duas áreas.
export function visibleMentions(rows: RecordMention[], type: LinkedRecordType, id: string, source: object) {
  const fields = textFields(type, source);
  return rows.flatMap(({ sourceType, sourceId, field, offset, order, textHash }) => {
    const text = fields[field];
    return sourceType === type && sourceId === id && typeof text === 'string' && digest(text) === textHash && validOffset(text, offset)
      ? [{ field, offset, order }] : [];
  }).sort((a, b) => a.offset - b.offset || a.order - b.order);
}
