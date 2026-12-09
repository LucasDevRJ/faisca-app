import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderRoute } from '../../test/render';
import { apiError, fakeUser, loggedIn, server } from '../../test/server';
import { todayInAppZone } from '../activities/week';
import { DEFAULT_ACCESSIBILITY } from '../profile/accessibility';
import { dailyPhrase, phraseById } from './phrases';

// Gaveta de frases (DEC-168). Um servidor falso guarda a gaveta em memória, como a API: PUT e DELETE
// devolvem a lista nova, da mais recente à mais antiga.
let drawer: string[];
let writes: string[];

beforeEach(() => {
  drawer = [];
  writes = [];
  server.use(
    loggedIn,
    http.get('*/api/phrases/favorites', () => HttpResponse.json({ phraseIds: drawer })),
    http.put('*/api/phrases/favorites/:phraseId', ({ params }) => {
      const id = String(params.phraseId);
      writes.push(`PUT ${id}`);
      drawer = [id, ...drawer.filter((item) => item !== id)];
      return HttpResponse.json({ phraseIds: drawer });
    }),
    http.delete('*/api/phrases/favorites/:phraseId', ({ params }) => {
      const id = String(params.phraseId);
      writes.push(`DELETE ${id}`);
      drawer = drawer.filter((item) => item !== id);
      return HttpResponse.json({ phraseIds: drawer });
    }),
  );
});

afterEach(() => localStorage.clear());

describe('Guardar frase no cartão Para hoje', () => {
  it('guarda a frase do dia, mostra o estado e tocar de novo tira da gaveta', async () => {
    const user = userEvent.setup();
    const today = dailyPhrase(todayInAppZone(), false);
    renderRoute('/registros');

    const card = await screen.findByRole('region', { name: 'Para hoje' });
    const button = within(card).getByRole('button', { name: 'Guardar frase' });
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));

    await user.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    expect(writes).toEqual([`PUT ${today.id}`]);
    expect(within(card).getByRole('status')).toHaveTextContent('Guardada em Conta › Personalização › Minhas frases.');

    await user.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
    expect(writes).toEqual([`PUT ${today.id}`, `DELETE ${today.id}`]);
    expect(within(card).getByRole('status')).toHaveTextContent('Frase tirada da gaveta.');
  });

  it('frase que já está na gaveta aparece marcada', async () => {
    drawer = [dailyPhrase(todayInAppZone(), false).id];
    renderRoute('/registros');
    const card = await screen.findByRole('region', { name: 'Para hoje' });
    await waitFor(() =>
      expect(within(card).getByRole('button', { name: 'Guardar frase' })).toHaveAttribute('aria-pressed', 'true'),
    );
  });

  it('se a API falhar, avisa e o botão continua desmarcado', async () => {
    server.use(
      http.put('*/api/phrases/favorites/:phraseId', () =>
        apiError(503, 'SERVICE_UNAVAILABLE', 'Não deu para guardar agora. Tente de novo daqui a pouco.'),
      ),
    );
    const user = userEvent.setup();
    renderRoute('/registros');
    const card = await screen.findByRole('region', { name: 'Para hoje' });
    const button = within(card).getByRole('button', { name: 'Guardar frase' });

    await user.click(button);
    expect(await within(card).findByText('Não deu para guardar agora. Tente de novo daqui a pouco.')).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('cartão Para hoje da profissional em Meus pacientes (DEC-171)', () => {
  beforeEach(() => {
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ user: { ...fakeUser, profiles: { patient: false, therapist: true } } }),
      ),
    );
  });

  it('mostra a frase do dia da lista da profissional e guarda na gaveta dela', async () => {
    const user = userEvent.setup();
    const today = dailyPhrase(todayInAppZone(), false, 'professional');
    renderRoute('/pacientes');

    const card = await screen.findByRole('region', { name: 'Para hoje' });
    expect(within(card).getByText(today.text)).toHaveClass('phrase-quote');
    const button = within(card).getByRole('button', { name: 'Guardar frase' });
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
    await user.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    expect(writes).toEqual([`PUT ${today.id}`]);
  });

  it('fica depois do que pede ação (para ler), antes do código de vínculo', async () => {
    server.use(
      http.get('*/api/links/patients', () =>
        HttpResponse.json({
          patients: [
            {
              id: '00000000-0000-4000-8000-00000000000a',
              name: 'Paula Fictícia',
              email: 'paula@faisca.test',
              linkedAt: '2026-09-28T15:00:00.000Z',
              avatarVersion: null,
              unreadCount: 3,
            },
          ],
        }),
      ),
    );
    renderRoute('/pacientes');
    const toRead = await screen.findByRole('region', { name: '3 registros para ler' });
    const card = await screen.findByRole('region', { name: 'Para hoje' });
    // DOCUMENT_POSITION_FOLLOWING: o cartão vem depois do total "para ler".
    expect(toRead.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

    it('"Não mostrar frases" esconde o cartão e aponta para Conta', async () => {
    const user = userEvent.setup();
    renderRoute('/pacientes');
    const card = await screen.findByRole('region', { name: 'Para hoje' });
    await user.click(within(card).getByRole('button', { name: 'Não mostrar frases' }));
    expect(screen.queryByRole('region', { name: 'Para hoje' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Pronto, as frases não aparecem mais.');
  });
});

describe('Minhas frases em Conta › Personalização', () => {
  it('lista as guardadas, da mais recente à mais antiga, e ignora código que saiu da lista', async () => {
    drawer = ['f28', 'f99', 'f07'];
    renderRoute('/conta/personalizacao');

    const section = await screen.findByRole('region', { name: 'Minhas frases' });
    const items = await within(section).findAllByRole('listitem');
    expect(items.map((item) => within(item).getByRole('paragraph').textContent)).toEqual([
      phraseById('f28')!.text,
      phraseById('f07')!.text,
    ]);
    // Sem contador: nada de "2 frases guardadas".
    expect(section).not.toHaveTextContent(/\d+ frases?/);
  });

  it('"Tirar da gaveta" remove a frase e devolve o foco ao título', async () => {
    drawer = ['f07'];
    const user = userEvent.setup();
    renderRoute('/conta/personalizacao');

    const section = await screen.findByRole('region', { name: 'Minhas frases' });
    await user.click(await within(section).findByRole('button', { name: `Tirar da gaveta: ${phraseById('f07')!.text}` }));

    expect(writes).toEqual(['DELETE f07']);
    await waitFor(() => expect(within(section).queryByRole('listitem')).not.toBeInTheDocument());
    expect(within(section).getByRole('heading', { name: 'Minhas frases' })).toHaveFocus();
    expect(within(section).getByRole('status')).toHaveTextContent('Frase tirada da gaveta.');
    expect(within(section).getByText(/use Guardar frase no cartão Para hoje/)).toBeInTheDocument();
  });

  it('gaveta vazia explica como guardar', async () => {
    renderRoute('/conta/personalizacao');
    const section = await screen.findByRole('region', { name: 'Minhas frases' });
    expect(await within(section).findByText(/use Guardar frase no cartão Para hoje/)).toBeInTheDocument();
  });

  it('com Linguagem direta, os textos não usam a metáfora da gaveta', async () => {
    drawer = ['f07'];
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ user: { ...fakeUser, accessibility: { ...DEFAULT_ACCESSIBILITY, directLanguage: true } } }),
      ),
    );
    const user = userEvent.setup();
    renderRoute('/conta/personalizacao');

    const section = await screen.findByRole('region', { name: 'Minhas frases' });
    await user.click(
      await within(section).findByRole('button', { name: `Remover das minhas frases: ${phraseById('f07')!.text}` }),
    );
    await waitFor(() => expect(within(section).getByRole('status')).toHaveTextContent('Frase removida das minhas frases.'));
    expect(within(section).getByText(/Para guardar uma frase, use o botão Guardar frase/)).toBeInTheDocument();
    expect(section).not.toHaveTextContent(/gaveta/i);
  });

  it('se tirar da gaveta falhar, avisa e a frase continua na lista', async () => {
    drawer = ['f07'];
    server.use(
      http.delete('*/api/phrases/favorites/:phraseId', () =>
        apiError(503, 'SERVICE_UNAVAILABLE', 'Não deu para tirar agora. Tente de novo daqui a pouco.'),
      ),
    );
    const user = userEvent.setup();
    renderRoute('/conta/personalizacao');

    const section = await screen.findByRole('region', { name: 'Minhas frases' });
    await user.click(await within(section).findByRole('button', { name: /^Tirar da gaveta:/ }));
    expect(await within(section).findByRole('alert')).toHaveTextContent('Não deu para tirar agora.');
    expect(within(section).getByText(phraseById('f07')!.text)).toBeInTheDocument();
  });

  it('se a gaveta não abrir, avisa sem quebrar a tela', async () => {
    server.use(
      http.get('*/api/phrases/favorites', () =>
        apiError(503, 'SERVICE_UNAVAILABLE', 'Não deu para abrir suas frases agora.'),
      ),
    );
    renderRoute('/conta/personalizacao');
    const section = await screen.findByRole('region', { name: 'Minhas frases' });
    expect(await within(section).findByRole('alert')).toHaveTextContent('Não deu para abrir suas frases agora.');
  });

  it('a profissional também tem Minhas frases, com o texto que aponta para Meus pacientes (DEC-171)', async () => {
    drawer = ['f31'];
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ user: { ...fakeUser, profiles: { patient: false, therapist: true } } }),
      ),
    );
    const user = userEvent.setup();
    renderRoute('/conta/personalizacao');

    const section = await screen.findByRole('region', { name: 'Minhas frases' });
    await user.click(await within(section).findByRole('button', { name: `Tirar da gaveta: ${phraseById('f31')!.text}` }));
    expect(writes).toEqual(['DELETE f31']);
    expect(await within(section).findByText(/no cartão Para hoje, em Meus pacientes\./)).toBeInTheDocument();
    // Sem a frase ao salvar: o interruptor fala só da frase do dia.
    expect(screen.getByText(/^Uma frase por dia no início\./)).toBeInTheDocument();
    expect(screen.queryByText(/frase curta ao salvar/)).not.toBeInTheDocument();
  });

  it('conta com os dois perfis: o texto da gaveta vazia cita as duas telas', async () => {
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ user: { ...fakeUser, profiles: { patient: true, therapist: true } } }),
      ),
    );
    renderRoute('/conta/personalizacao');
    const section = await screen.findByRole('region', { name: 'Minhas frases' });
    expect(
      await within(section).findByText(/no cartão Para hoje, em Meus registros ou em Meus pacientes\./),
    ).toBeInTheDocument();
    // Com perfil de paciente, o interruptor continua falando da frase ao salvar.
    expect(screen.getByText(/frase curta ao salvar/)).toBeInTheDocument();
  });
});
