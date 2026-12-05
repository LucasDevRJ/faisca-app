import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Providers } from '../../app/providers';
import { TextAreaField } from '../../components/ui/text-field';
import { renderRoute } from '../../test/render';
import { apiError, fakeUser, loggedIn, server } from '../../test/server';
import { TEXT_REVIEW_CONSENT_VERSION, type ReviewableField } from './ai-text-review-api';

const flag = vi.hoisted(() => ({ on: true }));
vi.mock('./ai-text-review-api', async (importOriginal) => {
  const original = await importOriginal<typeof import('./ai-text-review-api')>();
  return {
    ...original,
    get AI_TEXT_REVIEW_ENABLED() {
      return flag.on;
    },
  };
});

const ORIGINAL = 'hoje foi mto cansativo no trabalho mas consegui fazer a pausa q combinamos';
const REVIEWED = 'Hoje foi muito cansativo no trabalho, mas consegui fazer a pausa que combinamos.';
const FAKE_CSRF = 'a'.repeat(64);

function ControlledField({
  initial = '',
  field = 'ACTIVITY_OBSERVATION',
}: {
  initial?: string;
  field?: ReviewableField;
}) {
  const [value, setValue] = useState(initial);
  return (
    <TextAreaField
      label="Observação fictícia"
      value={value}
      limit={5000}
      onChange={(e) => setValue(e.target.value)}
      lightReview={{ field, onApply: setValue }}
    />
  );
}

function renderField(initial = '', field: ReviewableField = 'ACTIVITY_OBSERVATION') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <Providers queryClient={queryClient}>
      <MemoryRouter>
        <ControlledField initial={initial} field={field} />
      </MemoryRouter>
    </Providers>,
  );
}

beforeEach(() => {
  flag.on = true;
  server.use(loggedIn);
});

describe('revisão leve opcional com IA (Alternativa A, DEC-160)', () => {
  it('não aparece quando a flag está desligada ou para conta só de terapeuta', async () => {
    flag.on = false;
    renderField(ORIGINAL);
    expect(screen.getByLabelText('Observação fictícia')).toHaveAttribute('autocapitalize', 'sentences');
    expect(screen.queryByRole('button', { name: /Corrigir escrita/i })).not.toBeInTheDocument();

    flag.on = true;
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ user: { ...fakeUser, profiles: { patient: false, therapist: true } } }),
      ),
    );
    renderField(ORIGINAL);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Corrigir escrita/i })).not.toBeInTheDocument();
    });
  });

  it('mantém botão desabilitado com dica quando o texto tem menos de 20 caracteres', async () => {
    renderField('texto curto');
    const trigger = await screen.findByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i });
    expect(trigger).toBeDisabled();
    expect(screen.getByText(/Escreva pelo menos 20 caracteres/i)).toBeInTheDocument();
  });

  it('executa o fluxo completo: autorizar com CSRF, destacar ajustes, aplicar e desfazer', async () => {
    const user = userEvent.setup();
    let sentHeader: string | null = null;
    let sentBody: unknown = null;

    server.use(
      http.get('*/api/ai-text-review/csrf', () => HttpResponse.json({ csrfToken: FAKE_CSRF })),
      http.post('*/api/ai-text-review/review', async ({ request }) => {
        sentHeader = request.headers.get('x-csrf-token');
        sentBody = await request.json();
        return HttpResponse.json({ status: 'OK', reviewedText: REVIEWED, changed: true });
      }),
    );

    renderField(ORIGINAL);

    await user.click(await screen.findByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i }));
    expect(screen.getByRole('link', { name: /Aviso de privacidade/i })).toHaveAttribute(
      'href',
      '/privacidade#ia-registros',
    );

    await user.click(screen.getByRole('button', { name: 'Autorizar e revisar' }));

    expect(await screen.findByText('Sugestão de revisão leve')).toBeInTheDocument();
    expect(sentHeader).toBe(FAKE_CSRF);
    expect(sentBody).toEqual({
      text: ORIGINAL,
      field: 'ACTIVITY_OBSERVATION',
      accepted: true,
      consentVersion: TEXT_REVIEW_CONSENT_VERSION,
    });

    // Trechos alterados aparecem destacados em <mark> (texto puro, sem HTML injetado).
    const marks = document.querySelectorAll('mark');
    expect(marks.length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Aplicar revisão' }));
    expect(screen.getByLabelText('Observação fictícia')).toHaveValue(REVIEWED);
    expect(screen.getByRole('status')).toHaveTextContent('Revisão aplicada no campo.');
    const undoBtn = screen.getByRole('button', { name: 'Desfazer revisão' });
    await waitFor(() => expect(undoBtn).toHaveFocus());

    await user.click(undoBtn);
    expect(screen.getByLabelText('Observação fictícia')).toHaveValue(ORIGINAL);
  });

  it('permite manter o texto original e descarta sugestão aberta quando o paciente edita o campo', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/api/ai-text-review/csrf', () => HttpResponse.json({ csrfToken: FAKE_CSRF })),
      http.post('*/api/ai-text-review/review', () =>
        HttpResponse.json({ status: 'OK', reviewedText: REVIEWED, changed: true }),
      ),
    );

    renderField(ORIGINAL);
    await user.click(await screen.findByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i }));
    await user.click(screen.getByRole('button', { name: 'Autorizar e revisar' }));
    await screen.findByText('Sugestão de revisão leve');

    await user.click(screen.getByRole('button', { name: 'Manter meu texto' }));
    expect(screen.getByLabelText('Observação fictícia')).toHaveValue(ORIGINAL);
    expect(screen.queryByText('Sugestão de revisão leve')).not.toBeInTheDocument();

    // Editar manualmente o campo enquanto a sugestão está aberta encerra a sugestão antiga.
    await user.click(screen.getByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i }));
    await user.click(screen.getByRole('button', { name: 'Autorizar e revisar' }));
    await screen.findByText('Sugestão de revisão leve');
    await user.type(screen.getByLabelText('Observação fictícia'), ' extra');
    expect(screen.queryByText('Sugestão de revisão leve')).not.toBeInTheDocument();
  });

  it('exibe avisos neutros para crise, sem alterações, reprovado pelo servidor e erro 429/503', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/api/ai-text-review/csrf', () => HttpResponse.json({ csrfToken: FAKE_CSRF })),
      http.post('*/api/ai-text-review/review', () =>
        HttpResponse.json({
          status: 'SKIPPED_SENSITIVE',
          reviewedText: null,
          changed: false,
          message: 'Mantivemos seu texto exatamente como você escreveu.',
        }),
      ),
    );

    renderField(ORIGINAL);
    await user.click(await screen.findByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i }));
    await user.click(screen.getByRole('button', { name: 'Autorizar e revisar' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Mantivemos seu texto exatamente como você escreveu.',
    );

    server.use(
      http.post('*/api/ai-text-review/review', () =>
        HttpResponse.json({
          status: 'NO_CHANGES',
          reviewedText: ORIGINAL,
          changed: false,
          message: 'Seu texto já está bem claro; não sugerimos alterações.',
        }),
      ),
    );
    await user.click(screen.getByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i }));
    await user.click(screen.getByRole('button', { name: 'Autorizar e revisar' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Seu texto já está bem claro; não sugerimos alterações.',
    );

    server.use(
      http.post('*/api/ai-text-review/review', () =>
        HttpResponse.json({
          status: 'REJECTED',
          reviewedText: null,
          changed: false,
          message: 'Não consegui revisar sem mexer nas suas palavras. Seu texto continua como você escreveu.',
        }),
      ),
    );
    await user.click(screen.getByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i }));
    await user.click(screen.getByRole('button', { name: 'Autorizar e revisar' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Não consegui revisar sem mexer nas suas palavras. Seu texto continua como você escreveu.',
    );

    server.use(
      http.post('*/api/ai-text-review/review', () =>
        apiError(429, 'AI_TEXT_REVIEW_DAILY_LIMIT', 'Limite diário fictício atingido.'),
      ),
    );
    await user.click(screen.getByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i }));
    await user.click(screen.getByRole('button', { name: 'Autorizar e revisar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Limite diário fictício atingido.');

    server.use(
      http.post('*/api/ai-text-review/review', () =>
        apiError(503, 'AI_TEXT_REVIEW_UNAVAILABLE', 'Indisponível'),
      ),
    );
    await user.click(screen.getByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i }));
    await user.click(screen.getByRole('button', { name: 'Autorizar e revisar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível revisar agora. Você pode continuar escrevendo e salvando normalmente.',
    );
  });

  it('mantém o botão desabilitado quando o texto ultrapassa o limite do campo', async () => {
    renderField('a'.repeat(5001));
    const trigger = await screen.findByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i });
    expect(trigger).toBeDisabled();
  });

  it('adapta rótulos e mensagens para Linguagem direta (DEC-076)', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: {
            ...fakeUser,
            accessibility: { ...fakeUser.accessibility, directLanguage: true },
          },
        }),
      ),
      http.get('*/api/ai-text-review/csrf', () => HttpResponse.json({ csrfToken: FAKE_CSRF })),
      http.post('*/api/ai-text-review/review', () =>
        HttpResponse.json({ status: 'OK', reviewedText: REVIEWED, changed: true }),
      ),
    );

    renderField(ORIGINAL);
    await user.click(await screen.findByRole('button', { name: /Revisar ortografia e pontuação \(IA\)/i }));
    await user.click(screen.getByRole('button', { name: 'Autorizar e revisar' }));
    await screen.findByRole('button', { name: 'Aplicar revisão' });
    expect(screen.getByRole('button', { name: 'Manter texto original' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Aplicar revisão' }));
    expect(screen.getByRole('button', { name: 'Restaurar texto anterior' })).toBeInTheDocument();
  });

  it('no RPD, aparece na Situação mas nunca no Pensamento automático', async () => {
    const user = userEvent.setup();
    renderRoute('/pensamentos/novo');

    const situation = await screen.findByLabelText('Situação');
    const automatic = screen.getByLabelText('Pensamento automático');

    await user.type(automatic, 'nunca consigo fazer nada certo no meu dia');
    expect(screen.queryByRole('button', { name: /Corrigir escrita/i })).not.toBeInTheDocument();

    await user.type(situation, 'hoje tive uma reuniao longa e fiquei mto cansado');
    expect(screen.getAllByRole('button', { name: /Corrigir escrita e pontuação \(IA\)/i })).toHaveLength(1);
  });

  it('mostra a seção #ia-registros em /privacidade apenas com a flag ligada', async () => {
    flag.on = true;
    const { unmount } = renderRoute('/privacidade#ia-registros');
    expect(await screen.findByRole('heading', { name: 'Revisão leve com IA nos seus textos' })).toBeInTheDocument();
    unmount();

    flag.on = false;
    renderRoute('/privacidade');
    await screen.findByRole('heading', { name: 'Aviso de privacidade' });
    expect(screen.queryByRole('heading', { name: 'Revisão leve com IA nos seus textos' })).not.toBeInTheDocument();
  });
});
