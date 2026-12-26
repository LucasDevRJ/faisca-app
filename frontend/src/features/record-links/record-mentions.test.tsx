import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { server } from '../../test/server';
import { MentionedLongText } from './mentioned-long-text';
import { RecordLinksField } from './record-links-field';
import { useRecordLinkDraft } from './use-record-link-draft';
import type { RecordSummary } from './record-links-api';

const source = { type: 'THOUGHT_RECORD' as const, id: '00000000-0000-4000-9000-000000000001' };
const target: RecordSummary = {
  type: 'ACTIVITY',
  id: '00000000-0000-4000-9000-000000000002',
  date: '2026-09-24',
  title: 'Caminhada fictícia',
};
const otherTarget: RecordSummary = {
  type: 'TASK',
  id: '00000000-0000-4000-9000-000000000003',
  date: '2026-09-23',
  title: 'Tarefa fictícia',
};
const text = 'Antes depois';

function mount(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

function DraftForm({
  id,
  onSync,
}: {
  id?: string;
  onSync: (result: { failed: number }) => void;
}) {
  const draft = useRecordLinkDraft({ type: source.type, id, date: target.date });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void draft.sync(id ?? source.id).then(onSync);
      }}
    >
      <RecordLinksField draft={draft} />
      <button type="submit">Salvar</button>
      <output>{draft.changed ? 'mudou' : 'igual'}</output>
    </form>
  );
}

describe('registros relacionados no formulário e menções na leitura', () => {
  it('permite selecionar e remover registros relacionados na criação e só envia ao salvar', async () => {
    const createdLinks: unknown[] = [];
    server.use(
      http.get('*/api/record-links/candidates', () => HttpResponse.json({ records: [target] })),
      http.post('*/api/record-links', async ({ request }) => {
        const body = await request.json();
        createdLinks.push(body);
        return HttpResponse.json({
          link: {
            id: 'link-novo',
            kind: 'RELATED',
            source: { ...source, title: text, date: target.date },
            target,
          },
        });
      }),
    );

    const onSync = vi.fn();
    mount(<DraftForm onSync={onSync} />);

    expect(screen.getByText('igual')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Relacionar registro/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Relacionar registro' });
    fireEvent.click(await within(dialog).findByRole('radio', { name: /Caminhada fictícia/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Relacionar' }));

    expect(screen.getByText('Caminhada fictícia')).toBeInTheDocument();
    expect(screen.getByText('mudou')).toBeInTheDocument();
    expect(createdLinks).toHaveLength(0);

    // Remover antes de salvar volta a "igual".
    fireEvent.click(screen.getByRole('button', { name: /Retirar relação: Atividade/ }));
    expect(screen.queryByText('Caminhada fictícia')).not.toBeInTheDocument();
    expect(screen.getByText('igual')).toBeInTheDocument();

    // Seleciona novamente e salva.
    fireEvent.click(screen.getByRole('button', { name: /Relacionar registro/ }));
    const dialogAgain = await screen.findByRole('dialog', { name: 'Relacionar registro' });
    fireEvent.click(await within(dialogAgain).findByRole('radio', { name: /Caminhada fictícia/ }));
    fireEvent.click(within(dialogAgain).getByRole('button', { name: 'Relacionar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(onSync).toHaveBeenCalledWith({ failed: 0 }));
    expect(createdLinks).toEqual([
      {
        sourceType: source.type,
        sourceId: source.id,
        targetType: target.type,
        targetId: target.id,
      },
    ]);
  });

  it('na edição, carrega ligações atuais e aplica adições e remoções somente ao salvar', async () => {
    const deleted: string[] = [];
    const created: unknown[] = [];
    server.use(
      http.get('*/api/record-links', () =>
        HttpResponse.json({
          links: [
            {
              id: 'link-existente',
              kind: 'RELATED',
              source: { ...source, title: text, date: target.date },
              target,
            },
          ],
        }),
      ),
      http.get('*/api/record-links/candidates', () => HttpResponse.json({ records: [target, otherTarget] })),
      http.delete('*/api/record-links/:id', ({ params }) => {
        deleted.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
      http.post('*/api/record-links', async ({ request }) => {
        created.push(await request.json());
        return HttpResponse.json({
          link: {
            id: 'link-2',
            kind: 'RELATED',
            source: { ...source, title: text, date: target.date },
            target: otherTarget,
          },
        });
      }),
    );

    const onSync = vi.fn();
    mount(<DraftForm id={source.id} onSync={onSync} />);

    expect(await screen.findByText('Caminhada fictícia')).toBeInTheDocument();
    expect(screen.getByText('igual')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Retirar relação: Atividade/ }));
    expect(deleted).toHaveLength(0);
    expect(screen.getByText('mudou')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Relacionar registro/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Relacionar registro' });
    fireEvent.click(await within(dialog).findByRole('radio', { name: /Tarefa fictícia/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Relacionar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(onSync).toHaveBeenCalledWith({ failed: 0 }));
    expect(deleted).toEqual(['link-existente']);
    expect(created).toHaveLength(1);
  });

  it('na leitura profissional, usa o link da paciente e oculta o chip quando a API revoga acesso', async () => {
    let allowed = true;
    server.use(
      http.get('*/api/therapist/patients/:patientId/record-links', () =>
        HttpResponse.json({
          links: allowed
            ? [
                {
                  id: 'link-ficticio',
                  kind: 'RELATED',
                  source: { ...source, title: text, date: target.date },
                  target,
                  mentions: [{ field: 'situation', offset: 6, order: 0 }],
                },
              ]
            : [],
        }),
      ),
    );
    const client = mount(
      <MentionedLongText
        text={text}
        field="situation"
        source={{ ...source, readOnly: true, patientId: 'paciente-ficticio' }}
      />,
    );
    const link = await screen.findByRole('link', { name: /Caminhada fictícia/ });
    expect(link.getAttribute('href')).toContain('/pacientes/paciente-ficticio?');
    allowed = false;
    await client.invalidateQueries({ queryKey: ['record-links'] });
    await waitFor(() => expect(screen.queryByRole('link')).toBeNull());
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('não insere menções de uma versão mais recente em um cartão antigo', async () => {
    server.use(
      http.get('*/api/record-links', () =>
        HttpResponse.json({
          links: [
            {
              id: 'link-ficticio',
              kind: 'RELATED',
              source: { ...source, title: text, date: target.date },
              target,
              mentionVersion: '2026-09-24T12:00:00.000Z',
              mentions: [{ field: 'situation', offset: 6, order: 0 }],
            },
          ],
        }),
      ),
    );
    const client = mount(
      <MentionedLongText
        text={text}
        field="situation"
        source={{ ...source, version: '2026-09-24T11:00:00.000Z' }}
      />,
    );
    await waitFor(() =>
      expect(client.getQueryState(['record-links', source.type, source.id, undefined])?.status).toBe('success'),
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
