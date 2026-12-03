import { Link } from 'react-router';
import { buttonClasses } from '../../components/ui/button-styles';

// "Fale com a equipe" em Conta, para psicólogas e psiquiatras (#183, DEC-142, DEC-156).
// Abre a conversa dentro do app (/conversa-equipe) e mantém o e-mail de suporte como alternativa.
export function TeamContactSection() {
  return (
    <section
      aria-labelledby="team-contact-title"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6"
    >
      <h2 id="team-contact-title" className="text-xl font-semibold">
        Fale com a equipe
      </h2>
      <p className="text-muted">
        Canal direto com quem cuida do Faísca para enviar sugestões, relatar problemas, tirar dúvidas ou sugerir
        revisão de textos do app, sem incluir nomes nem dados de pacientes.
      </p>
      <p className="text-sm text-muted">
        Se preferir falar por e-mail, escreva para{' '}
        <a
          href="mailto:suporte@minhafaisca.com.br"
          className="font-medium break-all text-primary-text underline underline-offset-4"
        >
          suporte@minhafaisca.com.br
        </a>
        .
      </p>
      <Link to="/conversa-equipe" className={buttonClasses('secondary', 'self-start')}>
        Abrir conversa com a equipe
      </Link>
    </section>
  );
}
