import { useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { RecordLinkPicker } from './record-link-picker';
import { MAX_RECORD_MENTIONS, mentionLabel, type DraftMention, type MentionField } from './use-record-mentions';

// Nunca interpreta HTML colado nem copia o rótulo de uma menção para o texto livre.
function readEditor(root: Node, items: DraftMention[]) {
  let text = '';
  const mentions: DraftMention[] = [];
  function visit(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) { text += node.textContent ?? ''; return; }
    if (node instanceof HTMLElement) {
      if (node.dataset.mentionKey) {
        const item = items.find(({ key }) => key === node.dataset.mentionKey);
        if (item && !mentions.some(({ key }) => key === item.key)) mentions.push({ ...item, offset: text.length });
        return;
      }
      if (node.tagName === 'BR') { text += '\n'; return; }
      if (['DIV', 'P'].includes(node.tagName) && text && !text.endsWith('\n') && node !== root) text += '\n';
    }
    node.childNodes.forEach(visit);
  }
  root.childNodes.forEach(visit);
  return { text, mentions };
}

function fillEditor(root: HTMLElement, text: string, items: DraftMention[]) {
  const nodes: Node[] = [];
  let offset = 0;
  for (const item of [...items].sort((a, b) => a.offset - b.offset)) {
    const position = Math.max(offset, Math.min(item.offset, text.length));
    nodes.push(document.createTextNode(text.slice(offset, position)));
    const chip = document.createElement('span');
    chip.className = 'inline-flex max-w-full select-none items-center gap-1 rounded-md border border-border bg-primary/15 px-1 text-sm text-primary-text align-middle break-words';
    chip.contentEditable = 'false';
    chip.dataset.mentionKey = item.key;
    const label = document.createElement('span');
    label.className = 'min-w-0 [overflow-wrap:anywhere]';
    label.textContent = mentionLabel(item);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.removeMention = item.key;
    remove.className = 'min-h-11 min-w-11 shrink-0 rounded-md text-primary-text';
    remove.setAttribute('aria-label', `Retirar menção: ${label.textContent}`);
    remove.textContent = '×';
    chip.append(label, remove);
    nodes.push(chip);
    offset = position;
  }
  nodes.push(document.createTextNode(text.slice(offset)));
  root.replaceChildren(...nodes);
}

function sameSelection(a: DraftMention[], b: DraftMention[]) {
  return a.length === b.length && a.every((item, index) => item.key === b[index]?.key && item.offset === b[index]?.offset);
}

function cursorOffset(editor: HTMLElement, items: DraftMention[]) {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !editor.contains(selection.getRangeAt(0).commonAncestorContainer)) return null;
  const range = selection.getRangeAt(0).cloneRange();
  range.selectNodeContents(editor);
  range.setEnd(selection.getRangeAt(0).endContainer, selection.getRangeAt(0).endOffset);
  return readEditor(range.cloneContents(), items).text.length;
}

function focusAt(editor: HTMLElement, offset: number) {
  editor.focus();
  const range = document.createRange();
  let position = 0;
  for (const node of editor.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE) continue;
    const length = node.textContent?.length ?? 0;
    if (offset < position + length) { range.setStart(node, offset - position); break; }
    position += length;
  }
  if (!editor.contains(range.startContainer)) { range.selectNodeContents(editor); range.collapse(false); }
  else range.collapse(true);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
}

type Props = { mention: MentionField; label: string; id: string; className: string } & TextareaHTMLAttributes<HTMLTextAreaElement>;

export function MentionEditor({ mention, label, id, className, ...props }: Props) {
  const text = typeof props.value === 'string' ? props.value : '';
  const textarea = useRef<HTMLTextAreaElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const cursor = useRef(text.length);
  const shouldFocus = useRef(false);
  const [open, setOpen] = useState(false);
  const rich = mention.items.length > 0;

  useLayoutEffect(() => {
    if (editor.current) {
      const current = readEditor(editor.current, mention.items);
      if (text !== current.text || !sameSelection(mention.items, current.mentions)) fillEditor(editor.current, text, mention.items);
    }
    if (shouldFocus.current && !open) {
      shouldFocus.current = false;
      if (editor.current) focusAt(editor.current, cursor.current);
      else if (textarea.current) { textarea.current.focus(); textarea.current.setSelectionRange(cursor.current, cursor.current); }
    }
  }, [text, mention.items, open]);

  function rememberCursor() {
    if (editor.current) cursor.current = cursorOffset(editor.current, mention.items) ?? cursor.current;
    else if (textarea.current) cursor.current = textarea.current.selectionEnd;
  }

  function syncEditor() {
    if (!editor.current) return;
    const next = readEditor(editor.current, mention.items);
    cursor.current = cursorOffset(editor.current, mention.items) ?? next.text.length;
    if (!next.mentions.length) shouldFocus.current = true;
    mention.onChange(next.text, next.mentions);
  }

  function insertPlain(value: string) {
    const selection = window.getSelection();
    if (!editor.current || !selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (!editor.current.contains(range.commonAncestorContainer)) return;
    range.deleteContents();
    const node = document.createTextNode(value);
    range.insertNode(node);
    range.setStartAfter(node); range.collapse(true);
    selection.removeAllRanges(); selection.addRange(range);
    syncEditor();
  }

  return <>
    {rich ? <div ref={editor} id={id} role="textbox" aria-label={label} aria-multiline="true"
      aria-describedby={props['aria-describedby']} aria-invalid={props['aria-invalid']}
      contentEditable={!props.disabled && !props.readOnly && !mention.loading && !mention.unavailable} suppressContentEditableWarning
      className={`min-h-24 whitespace-pre-wrap break-words ${className}`}
      onInput={syncEditor} onKeyUp={rememberCursor} onPointerUp={rememberCursor} onBlur={rememberCursor}
      onKeyDown={(event) => { if (event.target === editor.current && event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); insertPlain('\n'); } }}
      onPaste={(event) => { event.preventDefault(); insertPlain(event.clipboardData.getData('text/plain')); }}
      onCopy={(event) => {
        const selection = window.getSelection();
        if (!selection?.rangeCount || !editor.current?.contains(selection.getRangeAt(0).commonAncestorContainer)) return;
        event.preventDefault();
        event.clipboardData.setData('text/plain', readEditor(selection.getRangeAt(0).cloneContents(), mention.items).text);
      }}
      onCut={(event) => {
        const selection = window.getSelection();
        if (!selection?.rangeCount || !editor.current?.contains(selection.getRangeAt(0).commonAncestorContainer)) return;
        event.preventDefault();
        event.clipboardData.setData('text/plain', readEditor(selection.getRangeAt(0).cloneContents(), mention.items).text);
        selection.getRangeAt(0).deleteContents();
        syncEditor();
      }}
      onDrop={(event) => event.preventDefault()}
      onClick={(event) => {
        if (mention.loading || mention.unavailable) return;
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-remove-mention]');
        if (!button) return;
        event.preventDefault();
        const item = mention.items.find((candidate) => candidate.key === button.dataset.removeMention);
        if (!item) return;
        cursor.current = item.offset; shouldFocus.current = true;
        mention.onChange(text, mention.items.filter(({ key }) => key !== item.key));
      }} />
      : <textarea ref={textarea} id={id} className={className} {...props} readOnly={props.readOnly || mention.loading || mention.unavailable} onSelect={rememberCursor} />}
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" className="self-start" disabled={props.disabled || props.readOnly || mention.loading || mention.unavailable || mention.count >= MAX_RECORD_MENTIONS}
        aria-label={`Mencionar registro: ${label}`} onPointerDown={rememberCursor} onClick={() => { rememberCursor(); setOpen(true); }}>
        <span aria-hidden="true">＋ </span>Mencionar registro
      </Button>
      {mention.count >= MAX_RECORD_MENTIONS && <span className="text-sm text-muted">Até {MAX_RECORD_MENTIONS} menções por registro.</span>}
      {mention.loading && <span role="status" className="text-sm text-muted">Carregando menções…</span>}
      {mention.unavailable && (mention.versionChanged
        ? <span role="status" className="text-sm text-muted">Este registro mudou. Feche e abra a edição para atualizar as menções.</span>
        : <><span role="status" className="text-sm text-muted">Não foi possível carregar as menções.</span><Button variant="ghost" onClick={mention.retry}>Tentar novamente</Button></>)}
      {rich && !text.trim() && <span role="status" className="text-sm text-muted">Escreva algo neste campo para salvar as menções.</span>}
    </div>
    {open && createPortal(<Dialog title="Mencionar registro" onClose={() => { shouldFocus.current = true; setOpen(false); }}>
      <div className="pb-5" onSubmit={(event) => event.stopPropagation()}>
        <RecordLinkPicker type={mention.source.id ? mention.source.type : undefined} id={mention.source.id} date={mention.source.date}
          linkedKeys={new Set()} busy={false} legend="Registro para mencionar" confirmLabel="Inserir menção"
          onLink={(target) => {
            shouldFocus.current = true;
            mention.onChange(text, [...mention.items, { key: crypto.randomUUID(), target, offset: Math.min(cursor.current, text.length) }].sort((a, b) => a.offset - b.offset));
            setOpen(false);
          }} onCancel={() => { shouldFocus.current = true; setOpen(false); }} />
      </div>
    </Dialog>, document.body)}
  </>;
}
