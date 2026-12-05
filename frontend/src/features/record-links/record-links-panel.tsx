import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { LongText } from '../../components/ui/long-text';
import { createRecordLink, deleteRecordLink, fetchRecordLinks, type LinkedRecordType, type RecordSummary } from './record-links-api';
import { formatRecordDate, formatShortRecordDate, measureChips, recordLinkHref, TYPE_LABEL } from './record-links-format';
import { RecordLinkPicker } from './record-link-picker';
import { RecordTypeIcon } from './record-type-icon';
import { RecordShareButton } from '../record-shares/record-share-button';

// Relações são metadados do paciente: a profissional recebe somente a versão filtrada pelo servidor.
export function RecordLinksPanel({ type, id, date, repetitionHref, patientId, readOnly = false }: { type: LinkedRecordType; id: string; date?: string; repetitionHref?: string; patientId?: string; readOnly?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Ao fechar o seletor (ligou ou cancelou), o foco volta para o botão que o abriu.
  const openButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  useEffect(() => {
    if (!editing && returnFocus.current) {
      returnFocus.current = false;
      openButton.current?.focus();
    }
  }, [editing]);
  function closePicker() {
    returnFocus.current = true;
    setEditing(false);
  }
  const queryClient = useQueryClient();
  const linksQuery = useQuery({
    queryKey: ['record-links', type, id, patientId],
    queryFn: () => fetchRecordLinks(type, id, readOnly ? patientId : undefined),
    enabled: !readOnly || Boolean(patientId),
  });
  const links = useMemo(() => linksQuery.data ?? [], [linksQuery.data]);
  const linkedKeys = useMemo(() => new Set(links.flatMap((link) => [link.source, link.target])
    .filter((item) => !(item.type === type && item.id === id)).map((item) => `${item.type}:${item.id}`)), [links, type, id]);
  if (readOnly && links.length === 0 && !linksQuery.isError) return null;
  async function add(target: RecordSummary) {
    try { setBusy(true); setError(''); await createRecordLink(type, id, target); await queryClient.invalidateQueries({ queryKey: ['record-links'] }); closePicker(); }
    catch { setError('Não foi possível ligar esses registros.'); }
    finally { setBusy(false); }
  }
  async function remove(linkId: string) {
    try { setBusy(true); setError(''); await deleteRecordLink(linkId); await queryClient.invalidateQueries({ queryKey: ['record-links'] }); }
    catch { setError('Não foi possível remover a ligação.'); }
    finally { setBusy(false); }
  }
  const panel = <section aria-label="Registros ligados" className="flex flex-col gap-2 border-t border-border pt-3">
    {/* O contador dá a noção de quantas ligações há, sem cobrança: é só um número (29/11/2026). */}
    <h5 className="font-medium">
      Registros relacionados{links.length > 0 && <span className="font-normal text-muted"> · {links.length}</span>}
    </h5>
    {/* role="list": sem marcador, o Safari tira o papel de lista do <ul> (VoiceOver, revisor-telas). */}
    {links.length > 0 && <ul role="list" className="flex flex-col gap-2">
      {links.map((link) => {
        const other = link.source.id === id && link.source.type === type ? link.target : link.source;
        // Só a anotação do registro ligado. A do próprio registro já aparece no cartão dele, e repetir
        // a mesma em cada ligação só fazia barulho (escolha do usuário, 29/11/2026).
        const observation = other.observation;
        const label = `${TYPE_LABEL[other.type]} de ${formatRecordDate(other.date)}`;
        // Um cartão por ligação: o tipo numa etiqueta com ícone (uma cor só, a do tema), o título em
        // até 2 linhas (o registro inteiro abre pelo link) e as notas em etiquetas.
        // O "Desligar" fica no canto, na linha da etiqueta (fora do link, que não pode ter botão dentro):
        // assim o título usa a largura toda do cartão no celular.
        return <li key={link.id} className="relative rounded-md border border-border bg-surface px-3 py-2 text-sm">
          <div>
            <Link
              to={recordLinkHref(other, patientId)}
              className="group block min-h-11 min-w-0 cursor-pointer rounded-sm break-words no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-text"
            >
              <span className={`flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 ${readOnly ? '' : 'pr-20'}`}>
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary-text">
                  <RecordTypeIcon type={other.type} />
                  {link.kind === 'REPETITION' ? `Repetição · ${TYPE_LABEL[other.type]}` : TYPE_LABEL[other.type]}
                </span>
                {/* A data curta na tela; a inteira para o leitor de tela. */}
                <span className="text-xs text-muted" aria-hidden="true">{formatShortRecordDate(other.date)}</span>
                <span className="sr-only">{formatRecordDate(other.date)}</span>
              </span>
              <span className="mt-1 line-clamp-2 font-medium text-text">{other.title}</span>
              {/* As notas e o "Abrir ›" na mesma linha, para o cartão não ganhar uma linha vazia. */}
              <span className="mt-1 flex flex-wrap items-center gap-1">
                {other.measure && measureChips(other.measure).map((chip) => (
                  <span key={chip} className="rounded-full bg-bg px-2 py-0.5 text-xs text-text">{chip}</span>
                ))}
                <span aria-hidden="true" className="ml-auto text-xs font-medium text-primary-text group-hover:underline">Abrir ›</span>
              </span>
            </Link>
            {!readOnly && <Button
              variant="ghost"
              // O ghost traz hover:bg-surface, que sumia sobre o cartão (também bg-surface).
              className="absolute top-0.5 right-1 px-2! text-xs text-muted! hover:bg-bg!"
              aria-label={`Desligar ${label}`}
              disabled={busy}
              onClick={() => void remove(link.id)}
            >
              Desligar
            </Button>}
          </div>
          {observation && <div className="mt-1 border-l-2 border-border pl-2 text-muted">
            <span className="sr-only">Anotação: </span><LongText text={observation} />
          </div>}
        </li>;
      })}
    </ul>}
    {repetitionHref && !readOnly && <a className="self-start font-medium text-primary-text underline underline-offset-4" href={repetitionHref}>Isso aconteceu de novo</a>}
    {!readOnly && (editing
      ? <RecordLinkPicker type={type} id={id} date={date} linkedKeys={linkedKeys} busy={busy} onLink={(target) => void add(target)} onCancel={closePicker} />
      : <Button ref={openButton} variant="secondary" className="self-start" disabled={busy} onClick={() => { setError(''); setEditing(true); }}>Ligar a outro registro</Button>)}
    {(error || linksQuery.isError) && <p role="alert" className="text-sm text-attention-text">{error || 'Não foi possível carregar as ligações.'}</p>}
  </section>;
  return readOnly ? panel : (
    <>
      <RecordShareButton recordType={type} recordId={id} />
      {panel}
    </>
  );
}
