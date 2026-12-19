import { createContext } from 'react';
import type { ReadItem } from './read-marks-api';

// Mesmo limite do pedido de marcas de leitura da API.
export const MAX_SELECTED_READ_ITEMS = 500;

export function readItemKey({ type, id }: ReadItem): string {
  return `${type}:${id}`;
}

// Só a visão Para ler fornece este contexto, durante a seleção.
export const ReadSelectionContext = createContext<{
  selected: ReadonlySet<string>;
  toggle: (item: ReadItem) => void;
} | null>(null);
