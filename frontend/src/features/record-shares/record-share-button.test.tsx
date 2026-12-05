import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { loggedIn, server } from '../../test/server';
import { RecordShareButton } from './record-share-button';

const recordId = '00000000-0000-4000-8000-000000000026';
const linkId = '00000000-0000-4000-8000-000000000027';
const id = '00000000-0000-4000-8000-000000000028';
const url = `${window.location.origin}/r/${id}`;
const message = 'Você recebeu um link do Faísca.';

function renderShare() {
  const create = vi.fn();
  server.use(
    loggedIn,
    http.get('*/api/record-shares/recipients', () => HttpResponse.json({ recipients: [
      { linkId, name: 'Psicóloga Fictícia', kind: 'PSICOLOGIA', blockedReason: null },
      { linkId: 'outro-vinculo', name: 'Psiquiatra Fictícia', kind: 'PSIQUIATRIA', blockedReason: 'AREA_NOT_SHARED' },
    ] })),
    http.post('*/api/record-shares', async ({ request }) => {
      create(await request.json());
      return HttpResponse.json({ id }, { status: 201 });
    }),
  );
  const queryClient = new QueryClient();
  render(<QueryClientProvider client={queryClient}><RecordShareButton recordType="THOUGHT_RECORD" recordId={recordId} /></QueryClientProvider>);
  return create;
}

it('prepara para uma destinatária elegível e passa só mensagem neutra e endereço para o aparelho', async () => {
  const user = userEvent.setup();
  const share = vi.fn().mockResolvedValue(undefined);
  const restoreShare = Object.getOwnPropertyDescriptor(navigator, 'share');
  Object.defineProperty(navigator, 'share', { configurable: true, value: share });
  try {
    const create = renderShare();
    const opener = screen.getByRole('button', { name: 'Compartilhar registro' });
    await user.click(opener);
    expect(await screen.findByRole('radio', { name: /Psiquiatra Fictícia/ })).toBeDisabled();
    expect(create).not.toHaveBeenCalled();
    await user.click(screen.getByRole('radio', { name: /Psicóloga Fictícia/ }));
    await user.click(await screen.findByRole('button', { name: 'Abrir menu de envio' }));
    expect(create).toHaveBeenCalledWith({ recordType: 'THOUGHT_RECORD', recordId, linkId });
    expect(share).toHaveBeenCalledWith({ text: message, url });
    await user.click(screen.getByRole('button', { name: 'Copiar mensagem e link' }));
    expect(await navigator.clipboard.readText()).toBe(`${message}\n${url}`);
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(opener).toHaveFocus();
  } finally {
    if (restoreShare) Object.defineProperty(navigator, 'share', restoreShare);
    else Reflect.deleteProperty(navigator, 'share');
  }
});

it('oferece cópia manual se o navegador não consegue copiar automaticamente', async () => {
  const user = userEvent.setup();
  const copy = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Sem permissão'));
  try {
    renderShare();
    await user.click(screen.getByRole('button', { name: 'Compartilhar registro' }));
    await user.click(await screen.findByRole('radio', { name: /Psicóloga Fictícia/ }));
    expect(screen.queryByRole('button', { name: 'Abrir menu de envio' })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Copiar mensagem e link' }));
    expect(await screen.findByRole('textbox', { name: 'Mensagem e link' })).toHaveValue(`${message}\n${url}`);
  } finally {
    copy.mockRestore();
  }
});
