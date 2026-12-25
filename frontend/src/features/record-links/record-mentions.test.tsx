import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { TextAreaField } from '../../components/ui/text-field';
import { server } from '../../test/server';
import { MentionedLongText } from './mentioned-long-text';
import { useRecordMentionDraft } from './use-record-mentions';
import type { RecordMentionInput, RecordSummary } from './record-links-api';

const source = { type: 'THOUGHT_RECORD' as const, id: '00000000-0000-4000-9000-000000000001' };
const target: RecordSummary = { type: 'ACTIVITY', id: '00000000-0000-4000-9000-000000000002', date: '2026-09-24', title: 'Caminhada fictícia' };
const text = 'Antes depois';

function mount(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter>{element}</MemoryRouter></QueryClientProvider>);
  return client;
}

function Draft({ submit }: { submit: (text: string, mentions: RecordMentionInput[] | undefined) => void }) {
  const [value, setValue] = useState(text);
  const draft = useRecordMentionDraft({ type: source.type, date: target.date });
  return <form onSubmit={(event) => { event.preventDefault(); submit(value, draft.payload({ situation: value })); }}>
    <TextAreaField label="Situação" value={value} onChange={(event) => setValue(event.target.value)} mention={draft.field('situation', value, setValue)} />
    <button type="submit">Salvar</button>
    <output>{draft.changed ? 'mudou' : 'igual'}</output>
  </form>;
}

describe('menções a registros', () => {
  it('insere na posição do cursor, mantém o texto e permite remover sem alterar a frase', async () => {
    server.use(http.get('*/api/record-links/candidates', () => HttpResponse.json({ records: [target] })));
    const submit = vi.fn();
    mount(<Draft submit={submit} />);
    const input = screen.getByRole('textbox', { name: 'Situação' }) as HTMLTextAreaElement;
    expect(screen.getByText('igual')).toBeInTheDocument();
    input.focus();
    input.setSelectionRange(6, 6);
    fireEvent.select(input);
    fireEvent.click(screen.getByRole('button', { name: 'Mencionar registro: Situação' }));
    const dialog = await screen.findByRole('dialog', { name: 'Mencionar registro' });
    fireEvent.click(await within(dialog).findByRole('radio', { name: /Caminhada fictícia/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Inserir menção' }));
    const editor = screen.getByRole('textbox', { name: 'Situação' });
    expect(editor).toHaveTextContent(/Antes .*Caminhada fictícia.*depois/);
    expect(screen.getByText('mudou')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(submit).toHaveBeenLastCalledWith(text, [{ field: 'situation', offset: 6, targetType: target.type, targetId: target.id }]);
    fireEvent.click(within(editor).getByRole('button', { name: /Retirar menção/ }));
    expect(screen.getByRole('textbox', { name: 'Situação' })).toHaveValue(text);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(submit).toHaveBeenLastCalledWith(text, []);
    // Inserir e retirar volta a "nada mudou" (DEC-190).
    expect(screen.getByText('igual')).toBeInTheDocument();
  });

  it('na leitura profissional, usa o link da paciente e oculta o chip quando a API revoga acesso', async () => {
    let allowed = true;
    server.use(http.get('*/api/therapist/patients/:patientId/record-links', () => HttpResponse.json({
      links: allowed ? [{ id: 'link-ficticio', kind: 'RELATED', source: { ...source, title: text, date: target.date }, target, mentions: [{ field: 'situation', offset: 6, order: 0 }] }] : [],
    })));
    const client = mount(<MentionedLongText text={text} field="situation" source={{ ...source, readOnly: true, patientId: 'paciente-ficticio' }} />);
    const link = await screen.findByRole('link', { name: /Caminhada fictícia/ });
    expect(link.getAttribute('href')).toContain('/pacientes/paciente-ficticio?');
    allowed = false;
    await client.invalidateQueries({ queryKey: ['record-links'] });
    await waitFor(() => expect(screen.queryByRole('link')).toBeNull());
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('não insere menções de uma versão mais recente em um cartão antigo', async () => {
    server.use(http.get('*/api/record-links', () => HttpResponse.json({
      links: [{ id: 'link-ficticio', kind: 'RELATED', source: { ...source, title: text, date: target.date }, target,
        mentionVersion: '2026-09-24T12:00:00.000Z', mentions: [{ field: 'situation', offset: 6, order: 0 }] }],
    })));
    const client = mount(<MentionedLongText text={text} field="situation" source={{ ...source, version: '2026-09-24T11:00:00.000Z' }} />);
    await waitFor(() => expect(client.getQueryState(['record-links', source.type, source.id, undefined])?.status).toBe('success'));
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
