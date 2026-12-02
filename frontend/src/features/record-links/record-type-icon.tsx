import type { LinkedRecordType } from './record-links-api';

// Um ícone de traço por tipo de registro, na cor do texto (currentColor): a etiqueta usa uma cor só,
// a do tema, e o ícone é o que diferencia os tipos (escolha do usuário, 29/11/2026). Decorativo: o
// nome do tipo vai escrito ao lado.
const PATHS: Record<LinkedRecordType, string[]> = {
  // Caixa com ✓.
  ACTIVITY: ['M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z', 'M8.5 12.5l2.5 2.5 4.5-5'],
  // Balão de fala.
  THOUGHT_RECORD: ['M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-5 4v-4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z'],
  // Pulso.
  TENSION_EPISODE: ['M3 12h4l3-7 4 14 3-7h4'],
  // Seta para frente.
  ACTION: ['M5 12h14', 'M13 6l6 6-6 6'],
  // Lista.
  PLAN: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4.5 6h.01', 'M4.5 12h.01', 'M4.5 18h.01'],
  PLAN_ENTRY: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4.5 6h.01', 'M4.5 12h.01', 'M4.5 18h.01'],
  // Prancheta.
  TASK: ['M8 5H6.5A1.5 1.5 0 0 0 5 6.5v13A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 17.5 5H16', 'M9 3h6v4H9z'],
  // Lua.
  SLEEP_MOOD: ['M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'],
  // Cápsula.
  MEDICATION: ['M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7z', 'M7 10l7 7'],
};

export function RecordTypeIcon({ type }: { type: LinkedRecordType }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[type].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
