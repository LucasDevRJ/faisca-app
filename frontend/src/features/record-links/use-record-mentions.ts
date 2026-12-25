import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchRecordLinks, type LinkedRecordType, type RecordLink, type RecordMentionInput, type RecordSummary } from './record-links-api';
import { formatRecordDate, recordTitlePreview, TYPE_LABEL } from './record-links-format';

export type DraftMention = { key: string; offset: number; target: RecordSummary };
export type MentionSource = { type: LinkedRecordType; id?: string; date?: string; version?: string; patientId?: string; readOnly?: boolean };
export const MAX_RECORD_MENTIONS = 50;

export function mentionLabel(mention: DraftMention) {
  const { target } = mention;
  return `${TYPE_LABEL[target.type]} · ${recordTitlePreview(target.title, 48)} · ${formatRecordDate(target.date)}`;
}

export function useMentionLinks({ type, id, patientId, readOnly }: MentionSource) {
  return useQuery({
    queryKey: ['record-links', type, id, patientId],
    queryFn: () => fetchRecordLinks(type, id!, patientId),
    enabled: Boolean(id && (!readOnly || patientId)),
    ...(readOnly && { staleTime: 0, refetchOnMount: 'always' as const }),
  });
}

export function mentionsInField(links: RecordLink[], source: MentionSource, field: string): DraftMention[] {
  return links.flatMap((link) => {
    if (source.version && link.mentionVersion && source.version !== link.mentionVersion) return [];
    const target = link.source.type === source.type && link.source.id === source.id ? link.target : link.source;
    return (link.mentions ?? []).filter((mention) => mention.field === field).map((mention) => ({
      key: `${link.id}:${mention.order}`, offset: mention.offset, target, order: mention.order,
    }));
  }).sort((a, b) => a.offset - b.offset || a.order - b.order);
}

// A posição usa a string original sem o espaço que o servidor retira nas validações.
function trimmedOffset(text: string, offset: number) {
  return Math.max(0, Math.min(text.trim().length, offset - (text.length - text.trimStart().length)));
}

// Para alterações vindas de fora do editor (ex.: revisão de texto), preserva as posições nas
// partes que permaneceram e ancora as que caíram no trecho substituído no começo desse trecho.
export function moveMentionOffsets(previous: string, next: string, mentions: DraftMention[]): DraftMention[] {
  if (previous === next) return mentions;
  let prefix = 0;
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < previous.length - prefix && suffix < next.length - prefix
    && previous[previous.length - suffix - 1] === next[next.length - suffix - 1]) suffix += 1;
  return mentions.map((mention) => {
    let offset = mention.offset;
    if (offset > prefix) offset = offset >= previous.length - suffix ? offset + next.length - previous.length : prefix;
    if (offset > 0 && /[\uDC00-\uDFFF]/u.test(next[offset] ?? '')) offset -= 1;
    return { ...mention, offset };
  });
}

export function useRecordMentionDraft(source: MentionSource) {
  const links = useMentionLinks(source);
  const [changes, setChanges] = useState<Record<string, DraftMention[]>>({});
  const [initialVersion] = useState(source.version);
  const draftSource = { ...source, version: initialVersion };
  const versionChanged = Boolean(initialVersion && links.data?.some((link) => link.mentionVersion && link.mentionVersion !== initialVersion));
  const get = (field: string) => changes[field] ?? mentionsInField(links.data ?? [], draftSource, field);
  const set = (field: string, items: DraftMention[]) => setChanges((current) => ({ ...current, [field]: items }));

  function field(name: string, text: string, onTextChange: (value: string) => void) {
    const items = get(name);
    return { source: draftSource, items, loading: Boolean(source.id && links.isPending), unavailable: Boolean(source.id && (links.isError || versionChanged)),
      versionChanged, retry: () => { void links.refetch(); },
      count: Object.keys(changes).filter((key) => key !== name).reduce((sum, key) => sum + changes[key]!.length, items.length)
        + (links.data ?? []).flatMap((link) => link.mentions ?? []).filter((mention) => mention.field !== name && !(mention.field in changes)).length,
      onChange: (value: string, next: DraftMention[]) => { set(name, next); if (value !== text) onTextChange(value); },
    };
  }

  function payload(values: Record<string, string | null | undefined>): RecordMentionInput[] | undefined {
    if (Object.keys(changes).length === 0) return undefined;
    return Object.entries(values).flatMap(([name, text]) => typeof text === 'string'
      ? get(name).map(({ offset, target }) => ({ field: name, offset: trimmedOffset(text, offset), targetType: target.type, targetId: target.id }))
      : []);
  }
  // Diferente do que estava guardado (DEC-190): inserir e retirar a mesma menção volta a "nada mudou".
  const changed = Object.entries(changes).some(([name, items]) => {
    const saved = mentionsInField(links.data ?? [], draftSource, name);
    return items.length !== saved.length
      || items.some((item, index) => item.target.id !== saved[index]!.target.id || item.offset !== saved[index]!.offset);
  });
  return { field, payload, changed };
}

export type MentionField = ReturnType<ReturnType<typeof useRecordMentionDraft>['field']>;
