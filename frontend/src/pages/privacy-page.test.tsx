import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../test/render';
import { loggedIn, server } from '../test/server';

describe('/privacidade', () => {
  it('abre sem sessão, com o responsável, o contato, onde ficam os dados e o CVV', async () => {
    renderRoute('/privacidade');

    expect(await screen.findByRole('heading', { level: 1, name: 'Aviso de privacidade' })).toBeInTheDocument();
    const responsibilityHeading = screen.getByRole('heading', { name: 'Quem cuida dos seus dados' });
    expect(responsibilityHeading.parentElement).toHaveTextContent(/produto independente/);
    expect(screen.getAllByRole('link', { name: 'suporte@minhafaisca.com.br' })[0]).toHaveAttribute(
      'href',
      'mailto:suporte@minhafaisca.com.br',
    );
    expect(screen.getAllByText(/Estados Unidos/).length).toBeGreaterThan(0);
    // Versão 10 (DEC-096): os dados do 2FA e as mensagens ao suporte, que ficam no Zoho Mail.
    expect(screen.getByText(/a chave do app autenticador, guardada criptografada/)).toBeInTheDocument();
    // Os erros de senha com a conta aberta (DEC-209).
    expect(screen.getByText(/quantas vezes seguidas e quando foi a última, em\s+cada aparelho/)).toBeInTheDocument();
    expect(screen.getByText(/As mensagens enviadas\s+ao suporte ficam no Zoho Mail/)).toBeInTheDocument();
    // Fatos do deploy (DEC-038): e-mails saem de São Paulo. Cópias de segurança no R2, que expiram
    // em até 5 semanas (DEC-075, DEC-078).
    expect(screen.getByText(/servidores em São Paulo/)).toBeInTheDocument();
    expect(screen.getByText('versão de 30 de dezembro de 2026')).toBeInTheDocument();
    expect(screen.getByText(/Na conversa com a equipe do Faísca/)).toBeInTheDocument();
    expect(screen.getByText(/Na Comunidade, se decidir participar/)).toBeInTheDocument();
    expect(screen.getByText(/cópias de segurança ficam no Cloudflare R2/)).toBeInTheDocument();
    expect(screen.getByText(/As cópias\s+de segurança expiram em até/)).toBeInTheDocument();
    expect(screen.getByText(/Não guardamos sua data de nascimento/)).toBeInTheDocument();
    expect(screen.getByText(/CVV, no 188/)).toBeInTheDocument();
  });

  it('abre também com sessão, sem mandar para outra tela', async () => {
    server.use(loggedIn);
    const { router } = renderRoute('/privacidade');

    expect(await screen.findByRole('heading', { level: 1, name: 'Aviso de privacidade' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/privacidade');
  });

  it('a tela de entrar e o rodapé do app levam ao aviso', async () => {
    const user = userEvent.setup();
    renderRoute('/entrar');
    expect(await screen.findByRole('link', { name: 'Aviso de privacidade' })).toHaveAttribute('href', '/privacidade');

    server.use(loggedIn);
    renderRoute('/registros');
    await user.click(await screen.findByRole('link', { name: 'Privacidade' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Aviso de privacidade' })).toBeInTheDocument();
  });
});
