import type { ReactNode } from 'react';

// Estado vazio de uma lista (#357): a caixa tracejada de sempre, com uma faísca decorativa em
// cima do texto, em todos os níveis de animação. Só no nível Vivas a faísca sobe e assenta, uma
// vez ao aparecer (DEC-146).
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-muted">
      <svg
        className="empty-spark mx-auto mb-2 size-7 text-primary"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />
      </svg>
      <p className="break-words">{children}</p>
    </div>
  );
}
