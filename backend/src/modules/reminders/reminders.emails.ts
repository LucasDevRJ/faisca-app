import { env } from '../../config/env.js';
import type { EmailMessage } from '../../lib/mailer.js';
import type { PushMessage } from '../../lib/web-push.js';
import type { ReminderType } from '../../generated/prisma/client.js';
import { escapeHtml, layout } from '../auth/auth.emails.js';

// Regra inviolável 3 (AGENTS.md, DEC-005, DEC-193): notificações e e-mails de lembrete nunca
// contêm nome de atividade, nome de ação, nome da profissional, assunto, motivo, notas ou
// observações. Os textos vêm exclusivamente destes templates fixos e respeitam o ajuste
// "Linguagem direta" (DEC-076, DEC-087).

export type ReminderMessageContext = {
  // Horário da consulta na agenda pessoal ('HH:MM'), opcional nas avulsas antigas sem hora.
  appointmentTime?: string | null;
};

function appointmentTimeSuffix(appointmentTime?: string | null): string {
  return appointmentTime ? ` às ${appointmentTime}` : '';
}

export function reminderPushMessage(
  type: ReminderType,
  directLanguage: boolean,
  context?: ReminderMessageContext,
): PushMessage {
  if (type === 'MANHA') {
    return {
      title: 'Faísca',
      body: directLanguage
        ? 'Bom dia! Há itens planejados para hoje no Faísca. Abra o aplicativo quando quiser.'
        : 'Bom dia! Você planejou algo para hoje no Faísca. Quando quiser, passe por lá.',
      url: '/registros',
    };
  }
  if (type === 'NOITE') {
    return {
      title: 'Faísca',
      body: directLanguage
        ? 'Olá! Há registros de hoje ou de dias anteriores abertos no Faísca. Abra o aplicativo quando puder.'
        : 'Oi! Como foi o seu dia? Quando puder, passe no Faísca para registrar.',
      url: '/registros',
    };
  }
  const timeSuffix = appointmentTimeSuffix(context?.appointmentTime);
  if (type === 'CONSULTA_VESPERA') {
    return {
      title: 'Faísca',
      body: directLanguage
        ? `Há uma consulta agendada para amanhã${timeSuffix} no Faísca.`
        : `Você tem uma consulta amanhã${timeSuffix}. Quando quiser, passe no Faísca para ver sua agenda.`,
      url: '/consultas',
    };
  }
  return {
    title: 'Faísca',
    body: directLanguage
      ? `Há uma consulta agendada para hoje${timeSuffix} no Faísca.`
      : context?.appointmentTime
        ? `Sua consulta de hoje é às ${context.appointmentTime}. Se quiser, passe no Faísca antes para olhar suas anotações.`
        : 'Você tem uma consulta marcada para hoje. Se quiser, passe no Faísca antes para olhar suas anotações.',
    url: '/consultas',
  };
}

export function reminderEmail(
  to: string,
  name: string,
  type: ReminderType,
  options: { directLanguage: boolean; fallbackFromPush: boolean; appointmentTime?: string | null },
): EmailMessage {
  const isAppointment = type === 'CONSULTA_VESPERA' || type === 'CONSULTA_2H';
  const targetUrl = new URL(isAppointment ? '/consultas' : '/registros', env.FRONTEND_URL).toString();
  const accountUrl = new URL('/conta', env.FRONTEND_URL).toString();
  const safeName = escapeHtml(name);
  const timeSuffix = appointmentTimeSuffix(options.appointmentTime);

  const subject =
    type === 'MANHA'
      ? 'Seu lembrete da manhã no Faísca'
      : type === 'NOITE'
        ? 'Seu lembrete da noite no Faísca'
        : type === 'CONSULTA_VESPERA'
          ? 'Lembrete da sua consulta amanhã no Faísca'
          : 'Lembrete da sua consulta hoje no Faísca';

  const mainParagraph =
    type === 'MANHA'
      ? options.directLanguage
        ? 'Há itens planejados para hoje no Faísca. Quando quiser, abra o aplicativo para consultar ou atualizar seus registros.'
        : 'Você planejou algo para hoje no Faísca. Quando quiser, passe por lá para ver o seu dia.'
      : type === 'NOITE'
        ? options.directLanguage
          ? 'Há registros de hoje ou de dias anteriores abertos no Faísca. Quando puder, abra o aplicativo para registrar.'
          : 'Como foi o seu dia? Quando puder, passe no Faísca para contar como foi — ou registrar que hoje não deu, sem pressa.'
        : type === 'CONSULTA_VESPERA'
          ? options.directLanguage
            ? `Há uma consulta agendada para amanhã${timeSuffix} no Faísca.`
            : `Você tem uma consulta amanhã${timeSuffix}. Quando quiser, passe no Faísca para ver sua agenda.`
          : options.directLanguage
            ? `Há uma consulta agendada para hoje${timeSuffix} no Faísca.`
            : options.appointmentTime
              ? `Sua consulta de hoje é às ${options.appointmentTime}. Se quiser, passe no Faísca antes para olhar suas anotações.`
              : 'Você tem uma consulta marcada para hoje. Se quiser, passe no Faísca antes para olhar suas anotações.';

  const ctaLabel = isAppointment ? 'Ver minha agenda' : 'Abrir o Faísca';

  const fallbackParagraph = options.fallbackFromPush
    ? 'Não conseguimos entregar a notificação no seu aparelho, por isso enviamos este lembrete por e-mail.'
    : null;

  const manageHtml = `Você pode mudar o horário, pausar ou desligar os lembretes a qualquer momento em <a href="${escapeHtml(accountUrl)}" style="color:#365346;text-decoration:underline">Conta</a>.`;
  const manageText = `Você pode mudar o horário, pausar ou desligar os lembretes a qualquer momento em Conta: ${accountUrl}`;

  const paragraphs = [
    `Olá, ${safeName}!`,
    mainParagraph,
    ...(fallbackParagraph ? [fallbackParagraph] : []),
    manageHtml,
  ];

  const textLines = [
    `Olá, ${name}!`,
    '',
    mainParagraph,
    '',
    `${ctaLabel}: ${targetUrl}`,
    ...(fallbackParagraph ? ['', fallbackParagraph] : []),
    '',
    manageText,
  ];

  return {
    to,
    subject,
    html: layout(paragraphs, { label: ctaLabel, url: targetUrl }),
    text: textLines.join('\n'),
  };
}
