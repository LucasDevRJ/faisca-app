import { formatWhen } from '../../lib/dates.js';
import type { EmailMessage } from '../../lib/mailer.js';
import { escapeHtml, layout } from '../auth/auth.emails.js';

// Um PDF dos registros de sessão foi baixado (DEC-201). Sem link, como o aviso de login novo, e sem dizer
// de quem é a ficha, o que o arquivo traz nem qual dos dois é.
export function notesPdfEmail(to: string, name: string, when: Date, device: string | null): EmailMessage {
  const paragraphs = [
    `Um PDF do seu Consultório no Faísca foi baixado em ${formatWhen(when)} (horário de Brasília)${device ? `, pelo ${device}` : ''}.`,
    'Se foi você, está tudo certo. Guarde o arquivo em um lugar seguro: quem tiver o arquivo consegue ler.',
    'Se não foi você, crie uma senha nova agora: abra o Faísca e toque em "Esqueci minha senha" na tela de entrada. A senha nova tira da sua conta todos os aparelhos conectados.',
  ];
  return {
    to,
    subject: 'Um arquivo do seu Consultório foi baixado',
    html: layout([`Olá, ${name}.`, ...paragraphs].map(escapeHtml)),
    text: [`Olá, ${name}.`, ...paragraphs].join('\n\n'),
  };
}
