import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeUser, server } from '../../test/server';
import { RecordAttachment, AttachmentDraftField } from './record-attachments';
import type { AttachmentDraft } from './record-attachments-api';
import { useState } from 'react';
import { api } from '../../lib/api';
import { useAttachmentSave } from './use-attachment-save';

vi.mock('../auth/privacy-version', async (original) => ({
  ...(await original<typeof import('../auth/privacy-version')>()),
  RECORD_ATTACHMENTS_ENABLED: true,
}));

const recordId = '00000000-0000-4000-8000-000000000100';
const patientId = '00000000-0000-4000-8000-000000000200';
const endpoint = `*/api/thought-records/${recordId}/attachment`;

function session(reducedMotion = false, consent = true) {
  server.use(http.get('*/api/auth/me', () => HttpResponse.json({
    user: {
      ...fakeUser,
      privacyAreas: { ...fakeUser.privacyAreas, recordAttachments: consent },
      accessibility: { ...fakeUser.accessibility, reducedMotion },
    },
  })));
}

function show(ui: React.ReactNode) {
  return render(<MemoryRouter><QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })}>{ui}</QueryClientProvider></MemoryRouter>);
}

beforeEach(() => session());

describe('imagem ou GIF no registro', () => {
  it('distingue a falha parcial do envio bem-sucedido para a confirmação do registro', async () => {
    const post = vi.spyOn(api, 'post');
    const done = vi.fn();
    const record = { id: recordId };
    const draft = { file: new File(['ficticio'], 'imagem.png', { type: 'image/png' }), caption: '', sensitive: false, sensitiveReason: '' };
    try {
      const { result } = renderHook(() => useAttachmentSave('thought', done));
      post.mockRejectedValueOnce(new Error('Falha fictícia de envio'));
      await act(() => result.current.finish(record, draft, 'Registro salvo.'));
      expect(done).toHaveBeenLastCalledWith(record, expect.stringContaining('Não foi possível anexar o arquivo'), false, undefined);

      post.mockResolvedValueOnce({});
      await act(() => result.current.finish(record, draft, 'Registro salvo.'));
      expect(done).toHaveBeenLastCalledWith(record, 'Registro salvo. Imagem anexada.', true, 'Imagem anexada.');

      post.mockResolvedValueOnce({});
      await act(() => result.current.finish(record, draft, 'Registro salvo com aviso.', false));
      expect(done).toHaveBeenLastCalledWith(record, 'Registro salvo com aviso. Imagem anexada.', false, 'Imagem anexada.');
    } finally {
      post.mockRestore();
    }
  });

  it('exibe a imagem diretamente por padrão quando não há aviso de conteúdo sensível', async () => {
    server.use(http.get(endpoint, () => HttpResponse.json({
      id: 'anexo', caption: 'Violão dado de presente.', isGif: false, sensitive: false, sensitiveReason: null, state: 'READY',
    })));
    show(<RecordAttachment target="thought" id={recordId} canChange={false} />);
    const img = await screen.findByRole('img', { name: 'Violão dado de presente.' });
    expect(img).toHaveAttribute('src', `/api/thought-records/${recordId}/attachment/image`);
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(screen.queryByRole('button', { name: 'Ver mesmo assim' })).toBeNull();
  });

  it('esconde imagem e legenda com aviso de conteúdo sensível até o toque em Ver mesmo assim', async () => {
    server.use(http.get(endpoint, () => HttpResponse.json({
      id: 'anexo', caption: 'Legenda fictícia', isGif: false, sensitive: true, sensitiveReason: 'Cena forte', state: 'READY',
    })));
    const user = userEvent.setup();
    show(<RecordAttachment target="thought" id={recordId} canChange={false} />);
    const reveal = await screen.findByRole('button', { name: 'Ver mesmo assim' });
    expect(screen.getByText('Conteúdo sensível')).toBeInTheDocument();
    expect(screen.getByText('Cena forte')).toBeInTheDocument();
    expect(screen.queryByText('Legenda fictícia')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
    await user.click(reveal);
    expect(screen.getByText('Legenda fictícia')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Legenda fictícia' })).toHaveAttribute('src', `/api/thought-records/${recordId}/attachment/image`);
    await user.click(screen.getByRole('button', { name: 'Ocultar de novo' }));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByText('Legenda fictícia')).toBeNull();
  });

  it('mantém GIF como imagem estática com movimento reduzido', async () => {
    session(true);
    server.use(http.get(endpoint, () => HttpResponse.json({
      id: 'anexo', caption: '', isGif: true, sensitive: false, sensitiveReason: null, state: 'READY',
    })));
    const view = show(<RecordAttachment target="thought" id={recordId} canChange={false} />);
    expect(await screen.findByRole('img', { name: 'Primeira imagem do GIF' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir reprodutor do GIF' })).toBeNull();
    expect(view.container.querySelector('video')).toBeNull();
  });

  it('não consulta anexo profissional sem a caixa específica liberada', async () => {
    let calls = 0;
    let summaryRequested = false;
    server.use(
      http.get(`*/api/therapist/patients/${patientId}`, () => {
        summaryRequested = true;
        return HttpResponse.json({ access: { sharedAreas: ['THOUGHT_RECORDS'] } });
      }),
      http.get(`*/api/therapist/patients/${patientId}/thought-records/${recordId}/attachment`, () => {
        calls++;
        return HttpResponse.json({ id: 'anexo', caption: 'Legenda fictícia', isGif: false, state: 'READY' });
      }),
    );
    show(<RecordAttachment target="thought" id={recordId} patientId={patientId} readOnly canChange={false} />);
    // O componente espera a consulta de permissões, sem pedir status ou bytes.
    await waitFor(() => expect(summaryRequested).toBe(true));
    expect(calls).toBe(0);
    expect(screen.queryByText('Legenda fictícia')).toBeNull();
  });

  it('solicita confirmação antes de remover', async () => {
    let removed = false;
    server.use(
      http.get(endpoint, () => HttpResponse.json(removed ? null : { id: 'anexo', caption: '', isGif: false, state: 'READY' })),
      http.delete(endpoint, () => { removed = true; return new HttpResponse(null, { status: 204 }); }),
    );
    const user = userEvent.setup();
    show(<RecordAttachment target="thought" id={recordId} canChange />);
    await user.click(await screen.findByRole('button', { name: 'Remover anexo' }));
    const dialog = screen.getByRole('dialog', { name: 'Remover anexo?' });
    expect(removed).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: 'Remover anexo' }));
    await waitFor(() => expect(removed).toBe(true));
  });

  it('seleciona arquivo, legenda e aviso sensível sem baixar prévia nem enviar antes de salvar', async () => {
    let current: AttachmentDraft | null = null;
    function Field() {
      const [draft, setDraft] = useState<AttachmentDraft | null>(null);
      return <AttachmentDraftField target="thought" draft={draft} onChange={(next) => { current = next; setDraft(next); }} />;
    }
    const user = userEvent.setup();
    show(<Field />);
    const input = await screen.findByLabelText('Arquivo de imagem ou GIF');
    await user.upload(input, new File(['ficticio'], 'imagem.png', { type: 'image/png' }));
    await user.type(screen.getByLabelText('Legenda (opcional)'), 'Teste');
    expect(current).toMatchObject({ caption: 'Teste', sensitive: false, sensitiveReason: '' });
    await user.click(screen.getByRole('checkbox', { name: /Pôr aviso de conteúdo sensível/ }));
    await user.click(screen.getByRole('button', { name: 'Cena forte' }));
    expect(current).toMatchObject({ caption: 'Teste', sensitive: true, sensitiveReason: 'Cena forte' });
    await user.click(screen.getByRole('checkbox', { name: /Pôr aviso de conteúdo sensível/ }));
    expect(current).toMatchObject({ sensitive: false, sensitiveReason: '' });
    expect(screen.queryByRole('img')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Retirar arquivo selecionado' }));
    expect(current).toBeNull();
  });
});
