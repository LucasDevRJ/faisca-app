import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createRecordLink,
  deleteRecordLink,
  fetchRecordLinks,
  type LinkedRecordType,
  type RecordLink,
  type RecordSummary,
} from './record-links-api';

export type RecordLinkDraftSource = {
  type: LinkedRecordType;
  id?: string;
  date?: string;
};

export type DraftLinkedRecord = {
  key: string;
  linkId?: string;
  target: RecordSummary;
};

export type SyncRecordLinksResult = {
  failed: number;
};

export const PARTIAL_RECORD_LINKS_WARNING =
  'O registro foi salvo, mas algumas ligações não puderam ser atualizadas. Você pode ajustar no cartão do registro.';

function targetKey(item: { type: LinkedRecordType; id: string }) {
  return `${item.type}:${item.id}`;
}

function otherSide(link: RecordLink, sourceType: LinkedRecordType, sourceId?: string): RecordSummary {
  return link.source.type === sourceType && link.source.id === sourceId ? link.target : link.source;
}

// Estado local de registros relacionados dentro de um formulário (criação ou edição).
// Adições e remoções só são enviadas ao servidor quando o paciente clica em Salvar.
export function useRecordLinkDraft(source: RecordLinkDraftSource) {
  const queryClient = useQueryClient();
  const [added, setAdded] = useState<RecordSummary[]>([]);
  const [removedLinkIds, setRemovedLinkIds] = useState<Set<string>>(() => new Set());

  const linksQuery = useQuery({
    queryKey: ['record-links', source.type, source.id, undefined],
    queryFn: () => fetchRecordLinks(source.type, source.id!),
    enabled: Boolean(source.id),
  });

  const savedItems = useMemo<DraftLinkedRecord[]>(
    () =>
      (linksQuery.data ?? []).map((link) => {
        const target = otherSide(link, source.type, source.id);
        return { key: targetKey(target), linkId: link.id, target };
      }),
    [linksQuery.data, source.id, source.type],
  );

  const items = useMemo<DraftLinkedRecord[]>(() => {
    const kept = savedItems.filter((item) => !item.linkId || !removedLinkIds.has(item.linkId));
    const keptKeys = new Set(kept.map((item) => item.key));
    const extras: DraftLinkedRecord[] = added
      .filter((target) => !keptKeys.has(targetKey(target)))
      .map((target) => ({ key: targetKey(target), target }));
    return [...kept, ...extras];
  }, [savedItems, removedLinkIds, added]);

  const linkedKeys = useMemo(() => new Set(items.map((item) => item.key)), [items]);

  function add(target: RecordSummary) {
    const key = targetKey(target);
    const saved = savedItems.find((item) => item.key === key);
    if (saved?.linkId) {
      if (removedLinkIds.has(saved.linkId)) {
        setRemovedLinkIds((current) => {
          const next = new Set(current);
          next.delete(saved.linkId!);
          return next;
        });
      }
      return;
    }
    setAdded((current) => (current.some((item) => targetKey(item) === key) ? current : [...current, target]));
  }

  function remove(item: DraftLinkedRecord) {
    if (item.linkId) {
      setRemovedLinkIds((current) => new Set(current).add(item.linkId!));
      return;
    }
    setAdded((current) => current.filter((target) => targetKey(target) !== item.key));
  }

  const changed = added.length > 0 || removedLinkIds.size > 0;

  async function sync(recordId: string): Promise<SyncRecordLinksResult> {
    if (!changed) return { failed: 0 };
    const toAdd = [...added];
    const toRemove = [...removedLinkIds];

    const addResults = await Promise.allSettled(
      toAdd.map((target) => createRecordLink(source.type, recordId, target)),
    );
    const removeResults = await Promise.allSettled(
      toRemove.map((linkId) => deleteRecordLink(linkId)),
    );

    const failedAdds = toAdd.filter((_, index) => addResults[index]?.status === 'rejected');
    const failedRemoves = toRemove.filter((_, index) => removeResults[index]?.status === 'rejected');
    const failed = failedAdds.length + failedRemoves.length;

    setAdded(failedAdds);
    setRemovedLinkIds(new Set(failedRemoves));
    await queryClient.invalidateQueries({ queryKey: ['record-links'] });
    return { failed };
  }

  return {
    source,
    items,
    linkedKeys,
    changed,
    loading: Boolean(source.id && linksQuery.isPending),
    loadError: Boolean(source.id && linksQuery.isError),
    retry: () => {
      void linksQuery.refetch();
    },
    add,
    remove,
    sync,
  };
}

export type RecordLinkDraft = ReturnType<typeof useRecordLinkDraft>;
