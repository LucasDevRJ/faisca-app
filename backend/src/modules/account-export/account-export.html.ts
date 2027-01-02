import type { ExportData } from './account-export.data.js';

// O arquivo abre offline em qualquer navegador. O conteúdo de registros é sempre texto escapado,
// inclusive URLs: nenhum script, fonte, imagem remota ou HTML informado pela pessoa é executado.
function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function renderExportErrorPage(message: string) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Baixar meus dados · Faísca</title><style>body{margin:0;background:#f8f4ed;color:#253331;font:16px/1.55 system-ui,sans-serif}main{max-width:520px;margin:48px auto;padding:24px}a{display:inline-flex;align-items:center;min-height:44px;color:#365741;font-weight:600}@media(prefers-color-scheme:dark){body{background:#10252a;color:#f2f7f5}a{color:#a3c7ad}}</style></head><body><main><p>Faísca</p><h1>Não foi possível baixar a cópia</h1><p>${escape(message)}</p><a href="/conta/baixar-dados">Voltar para Baixar meus dados</a></main></body></html>`;
}

const labels: Record<string, string> = {
  id: 'Identificador', name: 'Nome', email: 'E-mail', fullName: 'Nome completo', createdAt: 'Criado em', updatedAt: 'Atualizado em',
  privacyVersion: 'Versão do aviso de privacidade', privacyAcceptedAt: 'Aceite de privacidade', hasPatientProfile: 'Perfil de paciente',
  hasTherapistProfile: 'Perfil profissional', professionalKind: 'Tipo profissional', councilNumber: 'Conselho profissional',
  activityDate: 'Data da atividade', actionDate: 'Data da ação', situationDate: 'Data da situação', episodeDate: 'Data do episódio',
  appointmentDate: 'Data da consulta', checkInDate: 'Data do registro', situation: 'Situação', automaticThought: 'Pensamento automático',
  alternativeExplanation: 'Explicação alternativa', beliefLevel: 'Crença', behavior: 'Comportamento', consequence: 'Consequência',
  emotion: 'Emoção', emotions: 'Emoções', intensity: 'Intensidade', intensityAfter: 'Intensidade depois', observation: 'Comentário',
  expectation: 'Esperava', wantBefore: 'Vontade antes', pleasure: 'Prazer', achievement: 'Realização', status: 'Situação',
  title: 'Título', description: 'Descrição', body: 'Texto', questions: 'Perguntas', answers: 'Respostas', aboutMe: 'Sobre mim',
  goals: 'Objetivos', habits: 'Hábitos', mood: 'Humor', moodWord: 'Palavra do dia', sleepQuality: 'Qualidade do sono',
  path: 'Arquivo no ZIP', type: 'Tipo', caption: 'Legenda', sensitive: 'Conteúdo sensível', sensitiveReason: 'Aviso de conteúdo',
  sharedAreas: 'Áreas compartilhadas', role: 'Perfil no vínculo', mine: 'Enviada por mim', topic: 'Assunto', url: 'Endereço',
  emailConfirmedAt: 'E-mail confirmado em', directLanguage: 'Linguagem direta', oneThingAtATime: 'Uma coisa por vez', comfortableReading: 'Leitura confortável',
  noTimePressure: 'Sem pressão de tempo', reducedMotion: 'Menos movimento', livelyMotion: 'Animações vivas', palette: 'Paleta de cores',
  tracksMedication: 'Acompanha remédio do dia', listsMedications: 'Lista de remédios', messageEmailEnabled: 'E-mail de mensagens',
  messagePushEnabled: 'Push de mensagens', messageRecordTopicsEnabled: 'Mensagens sobre registros', loginAlertEnabled: 'Aviso de novo acesso',
  announcementEmailsEnabled: 'Novidades por e-mail', announcementEmailsEnabledAt: 'Preferência de novidades registrada em', tipsDisabled: 'Dicas desativadas',
  seenAnnouncement: 'Última novidade vista', hasLoggedIn: 'Já entrou', twoFactorEmail: 'Verificação por e-mail', totpEnabledAt: 'Aplicativo autenticador ligado em',
  aiJourneyConsentAt: 'Aceite da jornada com IA', channel: 'Canal', morningEnabled: 'Lembrete da manhã', eveningEnabled: 'Lembrete da noite',
  morningTime: 'Hora da manhã', eveningTime: 'Hora da noite', quietHoursEnabled: 'Horário silencioso', quietStart: 'Início do silêncio', quietEnd: 'Fim do silêncio',
  pausedUntil: 'Pausado até', referenceDate: 'Dia de referência', channelUsed: 'Canal utilizado', sentAt: 'Enviado em', announcementId: 'Novidade',
  phraseId: 'Frase', tipId: 'Dica', seenAt: 'Visto em', day: 'Dia', count: 'Quantidade', consentVersion: 'Versão do aceite', consentedAt: 'Aceite em',
  version: 'Versão', acceptedAt: 'Aceito em', expiresAt: 'Expira em', usedAt: 'Usado em', completedAt: 'Finalizado em', photosDeadlineAt: 'Prazo para fotos',
  readRequest: 'Pedido de leitura', requestedAt: 'Solicitado em', alternativeAddedAt: 'Explicação adicionada em', alternativeDeadlineAt: 'Prazo da explicação',
  externalVideoUrl: 'Endereço externo', externalLinkKind: 'Tipo de link externo', externalLinkSensitive: 'Link com conteúdo sensível', externalLinkSensitiveReason: 'Aviso do link',
  externalLinks: 'Links externos', otherLabel: 'Outra emoção', position: 'Posição', kind: 'Tipo', tensionLevel: 'Nível de tensão', vocalizeUrge: 'Vontade de vocalizar',
  episodeTime: 'Hora do episódio', category: 'Categoria', evaluatedAt: 'Avaliado em', archivedAt: 'Arquivado em', planId: 'Identificador do plano',
  entryDate: 'Data do registro', entryTime: 'Hora do registro', agreedLinkId: 'Vínculo associado', responseStatus: 'Situação da resposta', responseText: 'Resposta',
  respondedAt: 'Respondido em', responseDeadlineAt: 'Prazo da resposta', bedTime: 'Hora de dormir', wakeTime: 'Hora de acordar', medication: 'Remédio do dia',
  schedule: 'Horários', medicationId: 'Identificador do remédio', changeDate: 'Data da mudança', dose: 'Dose', note: 'Observação', startedOn: 'Início',
  endedOn: 'Fim', symptomId: 'Identificador do sintoma', checkedOn: 'Data do registro', appointmentTime: 'Hora da consulta', startDate: 'Data inicial', time: 'Hora',
  frequency: 'Frequência', endDate: 'Data final', endReason: 'Motivo do encerramento', scheduleId: 'Identificador da agenda', originalDate: 'Data original',
  newDate: 'Nova data', newTime: 'Nova hora', reason: 'Motivo', returnDate: 'Data de retorno', sourceId: 'Registro de origem', targetId: 'Registro de destino',
  sourceType: 'Tipo de origem', targetType: 'Tipo de destino', mentions: 'Menções', field: 'Campo', offset: 'Posição no texto', order: 'Ordem', markedAt: 'Marcado em',
  thoughtRecordId: 'Identificador do pensamento', tensionEpisodeId: 'Identificador do episódio', actionId: 'Identificador da ação', aboutId: 'Identificador de Sobre mim',
  planEntryId: 'Identificador do registro de plano', taskId: 'Identificador da tarefa', activityId: 'Identificador da atividade', method: 'Método', revokedAt: 'Encerrado em',
  messagesSeenAt: 'Conversas vistas até', readReceiptsRequestedAt: 'Pedido de leituras em', readReceiptsSharedAt: 'Leituras liberadas em', readReceiptsNotNowAt: 'Leituras adiadas em',
  aiSynthesisConsentAt: 'Aceite da síntese em', aiSynthesisPatientVisible: 'Síntese visível ao paciente', aiJourneySharedAt: 'Jornada compartilhada em', linkId: 'Identificador do vínculo',
  recordType: 'Tipo de registro', recordId: 'Identificador do registro', canceledAt: 'Cancelado em', readAt: 'Lido em', senderRole: 'Autoria', communityId: 'Identificador da comunidade',
  announcedModerator: 'Moderação anunciada', therapistModerationEnabled: 'Moderação pela profissional', therapistAvatarKey: 'Figura da profissional', displayName: 'Apelido', avatarKey: 'Figura',
  adultConfirmedAt: 'Maioridade confirmada em', acceptedRulesAt: 'Regras aceites em', announceOnJoin: 'Avisar ao entrar', invitedAt: 'Convidado em', joinedAt: 'Entrou em', leftAt: 'Saiu em',
  authorKind: 'Tipo de autoria', authorDisplayName: 'Apelido da autoria', moderationMessage: 'Mensagem de moderação', reviewedAt: 'Revisado em', postId: 'Identificador da publicação',
  commentId: 'Identificador do comentário', details: 'Detalhes', startsAt: 'Início da consulta', attachmentId: 'Identificador do anexo', keepAudio: 'Áudio mantido', isGif: 'GIF',
  periodFrom: 'Início do período', periodTo: 'Fim do período', generatedAt: 'Gerado em', base: 'Base do resumo', content: 'Conteúdo', monthlyMetrics: 'Indicadores mensais',
  failures: 'Vezes seguidas', lastFailedAt: 'Última vez em',
};

const dateFields = new Set(['activityDate', 'actionDate', 'situationDate', 'episodeDate', 'appointmentDate', 'checkInDate', 'entryDate', 'startDate', 'endDate', 'originalDate', 'newDate', 'returnDate', 'changeDate', 'startedOn', 'endedOn', 'checkedOn', 'referenceDate', 'day', 'periodFrom', 'periodTo']);
const timeFields = new Set(['appointmentTime', 'episodeTime', 'entryTime', 'time', 'newTime', 'morningTime', 'eveningTime', 'quietStart', 'quietEnd', 'bedTime', 'wakeTime']);
const dayFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' });
const timeFormat = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short', timeZone: 'UTC' });
const instantFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });

function title(key: string) {
  return labels[key] ?? key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (first) => first.toUpperCase());
}

function valueToHtml(value: unknown, key = ''): string {
  if (value === null || value === undefined) return '<span class="muted">Sem informação</span>';
  if (value instanceof Date) return escape((dateFields.has(key) ? dayFormat : timeFields.has(key) ? timeFormat : instantFormat).format(value));
  if (Array.isArray(value)) return value.length ? `<ul>${value.map((entry) => `<li>${valueToHtml(entry)}</li>`).join('')}</ul>` : '<span class="muted">Nenhum</span>';
  if (typeof value === 'object') return `<dl>${Object.entries(value).map(([field, item]) => `<div><dt>${escape(title(field))}</dt><dd>${valueToHtml(item, field)}</dd></div>`).join('')}</dl>`;
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (key === 'path' && typeof value === 'string' && /^anexos\/[a-z0-9/-]+\.(webp|mp4)$/.test(value)) return `<a href="${escape(value)}">${escape(value)}</a>`;
  return escape(String(value));
}

export function* renderAccountExportHtml(data: ExportData) {
  yield `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>Meus dados · Faísca</title><style>
    *{box-sizing:border-box}body{margin:0;background:#f8f4ed;color:#253331;font:16px/1.55 system-ui,sans-serif}main{max-width:850px;margin:auto;padding:32px 18px}h1,h2{line-height:1.25}header{padding-bottom:20px;border-bottom:1px solid #ddd4c8}.brand{display:flex;align-items:center;gap:12px;font-weight:750;font-size:23px}.mark{display:grid;place-items:center;width:42px;height:42px;border-radius:11px;background:#4e6d58;color:#fff;font-size:28px}nav ul{display:flex;gap:8px 18px;flex-wrap:wrap;padding:0;list-style:none}a{color:#365741}section{margin:25px 0}article{background:#fffdf9;border:1px solid #ded6ca;border-radius:14px;padding:15px;margin:10px 0;break-inside:avoid}dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin:0}dt{font-size:13px;color:#53625e}dd{margin:3px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}dd dl{grid-template-columns:1fr}ul{padding-left:22px}.muted{color:#53625e}@media print{body{background:white}main{max-width:none;padding:0}nav{display:none}}@media(prefers-color-scheme:dark){body{background:#10252a;color:#f2f7f5}article{background:#183239;border-color:#31515a}.muted,dt{color:#b0c5c4}a{color:#a3c7ad}}
    </style></head><body><main><header><div class="brand"><span class="mark" aria-hidden="true">✦</span>Faísca</div><h1>Meus dados</h1><p>Cópia pessoal · gerada em ${escape(new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(data.exportedAt)))}</p><p class="muted">Guarde este arquivo em local privado. As datas e os horários completos também estão no JSON.</p></header><nav aria-label="Índice"><h2>Índice</h2><ul>${data.sections.map((section) => `<li><a href="#${escape(section.key)}">${escape(section.title)}</a></li>`).join('')}</ul></nav>`;
  for (const section of data.sections) {
    yield `<section id="${escape(section.key)}"><h2>${escape(section.title)}</h2>`;
    if (!section.rows.length) yield '<p class="muted">Nenhum item disponível.</p>';
    for (const row of section.rows) yield `<article>${valueToHtml(row)}</article>`;
    yield '</section>';
  }
  yield '</main></body></html>';
}
