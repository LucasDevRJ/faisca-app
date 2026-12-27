import type { ReactNode } from 'react';

export function NoteTag({ tone = 'status', children }: { tone?: 'kind' | 'status'; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tone === 'kind'
      ? 'bg-primary/10 text-primary-text' : 'border border-border bg-bg text-muted'}`}>
      {children}
    </span>
  );
}

export function NoteTextMissing() {
  return <p className="text-muted">Este texto não abriu, mas continua guardado. Fale com a equipe do Faísca antes de mexer nele.</p>;
}
