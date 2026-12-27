import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderRoute } from '../test/render';
import { apiError, fakeUser, loggedIn, server } from '../test/server';

const base = '*/api/account/export';
const status = { available: true, emailEnabled: false, totpEnabled: false, recoveryCodesLeft: 0 };

beforeEach(() => {
  server.use(loggedIn, http.get('*/api/auth/2fa', () => HttpResponse.json(status)),
    http.get(`${base}/csrf`, () => HttpResponse.json({ csrfToken: 'token-ficticio' })));
});

describe('Baixar meus dados (#88)', () => {
  it('abre pela Conta, pede a identidade e oferece o ZIP após a confirmação', async () => {
    const user = userEvent.setup();
    const authorize = vi.fn();
    server.use(http.post(`${base}/authorize`, async ({ request }) => {
      authorize(await request.json(), request.headers.get('X-CSRF-Token'));
      return new HttpResponse(null, { status: 204 });
    }));
    renderRoute('/conta');
    const nav = await screen.findByRole('navigation', { name: 'Preferências da conta' });
    await user.click(within(nav).getByRole('link', { name: 'Baixar meus dados' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Baixar meus dados' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Baixar arquivo ZIP' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Preparar minha cópia' }));
    await user.type(await screen.findByLabelText('Sua senha'), 'senha-ficticia');
    await user.click(screen.getByRole('button', { name: 'Confirmar e preparar' }));
    const download = await screen.findByRole('link', { name: 'Baixar arquivo ZIP' });
    expect(download).toHaveAttribute('href', '/api/account/export/download');
    expect(download).not.toHaveAttribute('download'); // O servidor determina o nome; uma falha não vira um falso ZIP.
    expect(authorize).toHaveBeenCalledWith({ password: 'senha-ficticia', scope: 'all' }, 'token-ficticio');
    expect(screen.queryByLabelText('Sua senha')).not.toBeInTheDocument();
  });

  it('exige código com o 2FA ativo e conserva a opção de baixar por partes', async () => {
    const user = userEvent.setup();
    const authorize = vi.fn();
    server.use(http.get('*/api/auth/2fa', () => HttpResponse.json({ ...status, totpEnabled: true })),
      http.post(`${base}/authorize`, async ({ request }) => { authorize(await request.json()); return new HttpResponse(null, { status: 204 }); }));
    renderRoute('/conta/baixar-dados');
    await user.click(await screen.findByText('Baixar por partes'));
    await user.selectOptions(screen.getByLabelText('Escolha o conteúdo da cópia'), 'files');
    await user.click(screen.getByRole('button', { name: 'Preparar minha cópia' }));
    await user.type(await screen.findByLabelText('Sua senha'), 'senha-ficticia');
    expect(screen.getByRole('button', { name: 'Confirmar e preparar' })).toBeDisabled();
    await user.type(screen.getByLabelText(/código/i), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirmar e preparar' }));
    expect(await screen.findByRole('link', { name: 'Baixar arquivo ZIP' })).toBeInTheDocument();
    expect(authorize).toHaveBeenCalledWith({ password: 'senha-ficticia', scope: 'files', via: 'TOTP', otp: '123456' });
  });

  it('mostra senha incorreta e esclarece a fronteira do Consultório no perfil profissional', async () => {
    const user = userEvent.setup();
    server.use(http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, profiles: { patient: false, therapist: true } } })),
      http.post(`${base}/authorize`, () => apiError(400, 'INVALID_PASSWORD', 'A senha não confere.')));
    renderRoute('/conta/baixar-dados');
    expect(await screen.findByText(/dados de pacientes do Consultório/)).toBeInTheDocument();
    expect(screen.queryByText('Seus registros e consultas')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Preparar minha cópia' }));
    await user.type(await screen.findByLabelText('Sua senha'), 'errada');
    await user.click(screen.getByRole('button', { name: 'Confirmar e preparar' }));
    expect(await screen.findByText('A senha não confere.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Baixar arquivo ZIP' })).not.toBeInTheDocument();
  });

  it('recarrega os métodos quando a verificação em duas etapas passa a ser exigida', async () => {
    const user = userEvent.setup();
    let enabled = false;
    server.use(http.get('*/api/auth/2fa', () => HttpResponse.json({ ...status, totpEnabled: enabled })),
      http.post(`${base}/authorize`, () => { enabled = true; return apiError(400, 'CODE_REQUIRED', 'Confirme com um código de um jeito que já está ligado.'); }));
    renderRoute('/conta/baixar-dados');
    await user.click(await screen.findByRole('button', { name: 'Preparar minha cópia' }));
    await user.type(await screen.findByLabelText('Sua senha'), 'senha-ficticia');
    await user.click(screen.getByRole('button', { name: 'Confirmar e preparar' }));
    expect(await screen.findByText('Confirme com um código de um jeito que já está ligado.')).toBeInTheDocument();
    expect(await screen.findByLabelText(/código/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar e preparar' })).toBeDisabled();
  });
});
