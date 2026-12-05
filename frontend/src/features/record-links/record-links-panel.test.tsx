import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { server } from '../../test/server';
import { RecordLinksPanel } from './record-links-panel';

// Cartões dos registros ligados (visual de 29/11/2026). Dados fictícios (regra 5).
const ACTIVITY_ID = '00000000-0000-4000-9000-000000000001';
const links = [
  {
    id: '00000000-0000-4000-9000-000000000010',
    kind: 'RELATED',
    source: { type: 'ACTIVITY', id: ACTIVITY_ID, date: '2026-11-08', title: 'Caminhada fictícia' },
    target: {
      type: 'THOUGHT_RECORD',
      id: '00000000-0000-4000-9000-000000000011',
      date: '2026-11-28',
      title: 'Pensamento fictício longo',
      measure: 'Crença 6/10 · ANSIEDADE 7/10, RAIVA 4/10',
    },
  },
  {
    id: '00000000-0000-4000-9000-000000000020',
    kind: 'REPETITION',
    source: { type: 'ACTIVITY', id: ACTIVITY_ID, date: '2026-11-08', title: 'Caminhada fictícia' },
    target: {
      type: 'ACTIVITY',
      id: '00000000-0000-4000-9000-000000000021',
      date: '2026-11-15',
      title: 'Outra caminhada fictícia',
      observation: 'Anotação fictícia da outra caminhada.',
    },
  },
];

function renderPanel(props: { readOnly?: boolean; patientId?: string } = {}) {
  server.use(
    http.get('*/api/record-links', () => HttpResponse.json({ links })),
    http.get('*/api/therapist/patients/:patientId/record-links', () => HttpResponse.json({ links })),
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([
    { path: '*', element: <RecordLinksPanel type="ACTIVITY" id={ACTIVITY_ID} {...props} /> },
  ]);
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
}

describe('RecordLinksPanel: um cartão por ligação', () => {
  it('lista as ligações com contador, etiqueta de tipo, notas e o "Desligar" de cada uma', async () => {
    renderPanel();

    const panel = await screen.findByRole('region', { name: 'Registros ligados' });
    const items = await within(panel).findAllByRole('listitem');
    expect(within(panel).getByRole('heading')).toHaveTextContent(/^Registros relacionados\s*·\s*2$/);
    expect(within(panel).getByRole('list')).toBeInTheDocument();
    expect(items).toHaveLength(2);

    // O link leva ao registro e diz o tipo e a data inteira (a curta é só visual).
    const thought = within(items[0]!).getByRole('link');
    expect(thought).toHaveAccessibleName(/Pensamento.*28\/11\/2026.*Pensamento fictício longo/);
    // As emoções sem maiúsculas, cada parte da medida numa etiqueta.
    expect(within(items[0]!).getByText('Crença 6/10')).toBeInTheDocument();
    expect(within(items[0]!).getByText('Ansiedade 7/10, Raiva 4/10')).toBeInTheDocument();
    expect(within(items[0]!).getByRole('button', { name: 'Desligar Pensamento de 28/11/2026' })).toBeInTheDocument();

    // A repetição aparece na etiqueta, e a anotação é a do registro ligado, como citação.
    expect(within(items[1]!).getByText(/Repetição · Atividade/)).toBeInTheDocument();
    expect(within(items[1]!).getByText('Anotação fictícia da outra caminhada.')).toBeInTheDocument();
    expect(within(items[0]!).queryByText(/Anotação/)).toBeNull();
  });

  it('na visão da profissional (só leitura), os cartões aparecem sem o "Desligar"', async () => {
    renderPanel({ readOnly: true, patientId: '00000000-0000-4000-9000-0000000000aa' });

    const panel = await screen.findByRole('region', { name: 'Registros ligados' });
    expect(await within(panel).findAllByRole('listitem')).toHaveLength(2);
    expect(within(panel).queryByRole('button', { name: /Desligar/ })).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Ligar a outro registro' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Compartilhar registro' })).toBeNull();
  });
});
