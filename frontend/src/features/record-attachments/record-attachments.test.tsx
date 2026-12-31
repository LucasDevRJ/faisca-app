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
vi.mock('../actions/action-video-api', async (original) => ({
  ...(await original<typeof import('../actions/action-video-api')>()),
  ACTIVITY_VIDEOS_ENABLED: true,
}));

const recordId = '00000000-0000-4000-8000-000000000100';
const patientId = '00000000-0000-4000-8000-000000000200';
const endpoint = `*/api/thought-records/${recordId}/attachments`;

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
    const draft = { key: '1', file: new File(['ficticio'], 'imagem.png', { type: 'image/png' }), caption: '', sensitive: false, sensitiveReason: '' };
    const second = { ...draft, key: '2', file: new File(['ficticio'], 'imagem-2.png', { type: 'image/png' }) };
    try {
      const { result } = renderHook(() => useAttachmentSave('thought', done));
      post.mockRejectedValueOnce(new Error('Falha fictícia de envio'));
      post.mockResolvedValueOnce({});
      await act(() => result.current.finish(record, [draft, second], 'Registro salvo.'));
      expect(done).toHaveBeenLastCalledWith(record, expect.stringContaining('1 de 2 anexos recebidos'), false, undefined);

      post.mockResolvedValueOnce({});
      await act(() => result.current.finish(record, [draft], 'Registro salvo.'));
      expect(done).toHaveBeenLastCalledWith(record, 'Registro salvo. Imagens anexadas.', true, 'Imagens anexadas.');

      post.mockResolvedValueOnce({});
      await act(() => result.current.finish(record, [draft], 'Registro salvo com aviso.', false));
      expect(done).toHaveBeenLastCalledWith(record, 'Registro salvo com aviso. Imagens anexadas.', false, 'Imagens anexadas.');
    } finally {
      post.mockRestore();
    }
  });

  it('exibe a imagem diretamente por padrão quando não há aviso de conteúdo sensível', async () => {
    server.use(http.get(endpoint, () => HttpResponse.json([{
      id: 'anexo', caption: 'Violão dado de presente.', isGif: false, sensitive: false, sensitiveReason: null, state: 'READY',
    }])));
    show(<RecordAttachment target="thought" id={recordId} canChange={false} />);
    const img = await screen.findByRole('img', { name: 'Violão dado de presente.' });
    expect(img).toHaveAttribute('src', `/api/thought-records/${recordId}/attachments/anexo/image`);
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(screen.queryByRole('button', { name: 'Ver mesmo assim' })).toBeNull();
  });

  it('esconde imagem e legenda com aviso de conteúdo sensível até o toque em Ver mesmo assim', async () => {
    let captionRequests = 0;
    server.use(http.get(endpoint, () => HttpResponse.json([{
      id: 'anexo', caption: '', isGif: false, sensitive: true, sensitiveReason: 'Cena forte', state: 'READY',
    }, { id: 'outro', caption: 'Outra imagem', isGif: false, sensitive: false, state: 'READY' }])),
    http.get(endpoint + '/anexo/caption', () => {
      captionRequests++;
      return HttpResponse.json({ caption: 'Legenda fictícia' });
    }));
    const user = userEvent.setup();
    show(<RecordAttachment target="thought" id={recordId} canChange={false} />);
    const reveal = await screen.findByRole('button', { name: 'Ver mesmo assim' });
    expect(screen.getByText('Conteúdo sensível')).toBeInTheDocument();
    expect(screen.getByText('Cena forte')).toBeInTheDocument();
    expect(screen.queryByText('Legenda fictícia')).toBeNull();
    expect(screen.queryByRole('img', { name: 'Legenda fictícia' })).toBeNull();
    expect(screen.getByRole('img', { name: 'Outra imagem' })).toBeInTheDocument();
    expect(captionRequests).toBe(0);
    await user.click(reveal);
    expect(await screen.findByText('Legenda fictícia')).toBeInTheDocument();
    expect(captionRequests).toBe(1);
    expect(screen.getByRole('img', { name: 'Legenda fictícia' })).toHaveAttribute('src', `/api/thought-records/${recordId}/attachments/anexo/image`);
    await user.click(screen.getByRole('button', { name: 'Ocultar de novo' }));
    expect(screen.queryByRole('img', { name: 'Legenda fictícia' })).toBeNull();
    expect(screen.queryByText('Legenda fictícia')).toBeNull();
  });

  it('mantém GIF como imagem estática com movimento reduzido', async () => {
    session(true);
    server.use(http.get(endpoint, () => HttpResponse.json([{
      id: 'anexo', caption: '', isGif: true, sensitive: false, sensitiveReason: null, state: 'READY',
    }])));
    const view = show(<RecordAttachment target="thought" id={recordId} canChange={false} />);
    expect(await screen.findByRole('img', { name: 'Primeira imagem do GIF' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir reprodutor do GIF' })).toBeNull();
    expect(view.container.querySelector('video')).toBeNull();
  });

  it('amplia a galeria, permite navegar e oculta o mesmo anexo no cartão e na janela', async () => {
    server.use(http.get(endpoint, () => HttpResponse.json([
      { id: 'um', caption: 'Primeira', isGif: false, sensitive: false, state: 'READY' },
      { id: 'dois', caption: '', isGif: false, sensitive: true, state: 'READY' },
    ])), http.get(endpoint + '/dois/caption', () => HttpResponse.json({ caption: 'Segunda' })));
    const user = userEvent.setup();
    show(<RecordAttachment target="thought" id={recordId} canChange={false} />);
    await user.click(await screen.findByRole('button', { name: 'Ampliar imagem' }));
    let dialog = screen.getByRole('dialog', { name: 'Imagem 1 de 2' });
    await user.click(within(dialog).getByRole('button', { name: 'Próximo' }));
    dialog = screen.getByRole('dialog', { name: 'Imagem 2 de 2' });
    expect(within(dialog).queryByRole('img')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Ver mesmo assim' }));
    expect(await within(dialog).findByRole('img', { name: 'Segunda' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Ocultar de novo' }));
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('img', { name: 'Segunda' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ver mesmo assim' })).toBeInTheDocument();
  });

  it.each(['ACTIVITY_PHOTOS', 'ACTIVITY_VIDEOS'] as const)('profissional só consulta %s quando liberada', async (area) => {
    let photoCalls = 0;
    let gifCalls = 0;
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({
        user: { ...fakeUser, privacyAreas: { ...fakeUser.privacyAreas, activityPhotos: true, activityVideos: true, activityAttachmentMetadata: true } },
      })),
      http.get(`*/api/therapist/patients/${patientId}`, () => HttpResponse.json({ access: { sharedAreas: ['ACTIVITIES', area] } })),
      http.get(`*/api/therapist/patients/${patientId}/activities/${recordId}/photos`, () => {
        photoCalls++;
        return HttpResponse.json([{ id: 'foto', caption: 'Foto fictícia' }]);
      }),
      http.get(`*/api/therapist/patients/${patientId}/activities/${recordId}/attachments`, () => {
        gifCalls++;
        return HttpResponse.json([{ id: 'gif', isGif: true, caption: 'GIF fictício', state: 'READY' }]);
      }),
    );
    show(<RecordAttachment target="activity" id={recordId} readOnly patientId={patientId} canChange={false} />);
    await screen.findByRole('img', { name: area === 'ACTIVITY_PHOTOS' ? 'Foto fictícia' : 'GIF fictício' });
    expect(photoCalls).toBe(area === 'ACTIVITY_PHOTOS' ? 1 : 0);
    expect(gifCalls).toBe(area === 'ACTIVITY_VIDEOS' ? 1 : 0);
    expect(screen.queryByRole('button', { name: /Remover anexo/ })).toBeNull();
  });

  it('não consulta anexo profissional sem a caixa específica liberada', async () => {
    let calls = 0;
    let summaryRequested = false;
    server.use(
      http.get(`*/api/therapist/patients/${patientId}`, () => {
        summaryRequested = true;
        return HttpResponse.json({ access: { sharedAreas: ['THOUGHT_RECORDS'] } });
      }),
      http.get(`*/api/therapist/patients/${patientId}/thought-records/${recordId}/attachments`, () => {
        calls++;
        return HttpResponse.json([{ id: 'anexo', caption: 'Legenda fictícia', isGif: false, state: 'READY' }]);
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
      http.get(endpoint, () => HttpResponse.json(removed ? [] : [{ id: 'anexo', caption: '', isGif: false, state: 'READY' }])),
      http.delete(endpoint + '/anexo', () => { removed = true; return new HttpResponse(null, { status: 204 }); }),
    );
    const user = userEvent.setup();
    show(<RecordAttachment target="thought" id={recordId} canChange />);
    await user.click(await screen.findByRole('button', { name: 'Remover anexo 1' }));
    const dialog = screen.getByRole('dialog', { name: 'Remover anexo?' });
    expect(removed).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: 'Remover anexo' }));
    await waitFor(() => expect(removed).toBe(true));
  });

  it('seleciona arquivo, legenda e aviso sensível sem baixar prévia nem enviar antes de salvar', async () => {
    let current: AttachmentDraft[] = [];
    function Field() {
      const [draft, setDraft] = useState<AttachmentDraft[]>([]);
      return <AttachmentDraftField target="thought" draft={draft} onChange={(next) => { current = next; setDraft(next); }} />;
    }
    const user = userEvent.setup();
    show(<Field />);
    const input = await screen.findByLabelText('Arquivos de imagem ou GIF');
    await user.upload(input, [new File(['ficticio'], 'imagem.png', { type: 'image/png' }), new File(['ficticio'], 'outro.gif', { type: 'image/gif' })]);
    expect(current).toHaveLength(2);
    const options = screen.getByLabelText('Opções de imagem.png');
    await user.click(options);
    const fields = within(options.closest('details')!);
    await user.type(fields.getByLabelText('Legenda (opcional)'), 'Teste');
    expect(current[0]).toMatchObject({ caption: 'Teste', sensitive: false, sensitiveReason: '' });
    await user.click(fields.getByRole('checkbox', { name: /Pôr aviso de conteúdo sensível/ }));
    await user.click(fields.getByRole('button', { name: 'Cena forte' }));
    expect(current[0]).toMatchObject({ caption: 'Teste', sensitive: true, sensitiveReason: 'Cena forte' });
    expect(current[1]?.sensitive).toBe(false);
    await user.click(fields.getByRole('checkbox', { name: /Pôr aviso de conteúdo sensível/ }));
    expect(current[0]).toMatchObject({ sensitive: false, sensitiveReason: '' });
    expect(screen.queryByRole('img')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Remover imagem.png' }));
    expect(current).toHaveLength(1);
  });
});
