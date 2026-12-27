import { pino } from 'pino';
import { env } from '../config/env.js';

// Rede de segurança para a regra 7 do AGENTS.md: mesmo que um objeto com dado
// sensível chegue ao log, estes campos saem como [REDACTED].
// Não substitui o cuidado de não logar esses dados.
// Revisar a lista quando novos models com dado sensível forem criados.
// Não use 'code' genérico: apagaria o err.code (ex.: P2002 do Prisma).
const SENSITIVE_KEYS = [
  'mentions', 'textHash',
  'question', 'answer', 'input', 'output', 'OPENAI_API_KEY', 'csrfToken',
  // Busca em registros (Issue #152): termos podem revelar informação sobre saúde e nunca ficam no log.
  'term',
  // Mensagens (DEC-127): a prévia da última mensagem é conteúdo privado da conversa (o texto já está
  // abaixo, em 'body').
  'preview',
  'lastMessage',
  // Sono, humor e remédio (DEC-107): a palavra do dia é texto do paciente, e as notas, os horários e
  // o remédio são dado de saúde (achado do revisor-regras).
  'moodWord',
  'mood',
  'sleepQuality',
  'bedTime',
  'wakeTime',
  'medication',
  'tracksMedication',
  // Remédios e o que sinto (DEC-114): nome, descrição, notas e intensidade já estão abaixo.
  'dose',
  'schedule',
  'note',
  'changeDate',
  'startedOn',
  'endedOn',
  'checkedOn',
  'medicationId',
  'listsMedications',
  // As listas inteiras, porque o redact só pega um nível (achado do revisor-seguranca).
  'medications',
  'symptoms',
  'changes',
  'checks',
  'kind',
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  // Verificação em duas etapas (DEC-092): códigos, segredo do app autenticador e o link do QR.
  'otp',
  'secret',
  'uri',
  'recoveryCodes',
  'totpSecret',
  'totpPendingSecret',
  'emailCodeHash',
  // Senha do cadastro guardada no link de confirmação (DEC-072).
  'pendingPasswordHash',
  'pendingName',
  // Síntese com IA (DEC-152): o conteúdo e os números guardados, o envio e a resposta do provedor.
  'content',
  'metrics',
  'registros',
  'itens',
  'sensiveis',
  'texto',
  'text',
  'fields',
  'records',
  // Relatório do ciclo (#223): conteúdo do arquivo e identificação que aparece no documento.
  'patientName',
  'pdf',
  'AI_SYNTHESIS_OPENAI_API_KEY',
  // Minha jornada com IA (DEC-173): chave própria e payload/resposta longitudinal.
  'AI_JOURNEY_OPENAI_API_KEY',
  'monthlyMetrics',
  'journeyAnalyses',
  'sobreMim',
  'objetivos',
  'habitos',
  'resumoMensal',
  // Revisão leve com IA (DEC-160): chave própria e payload/resposta do texto.
  'AI_TEXT_REVIEW_OPENAI_API_KEY',
  'textoOriginal',
  'originalText',
  'reviewedText',
  // Vídeos externos em registros (DEC-176): o link pode indicar gatilhos ou temas clínicos.
  'externalVideoUrl',
  // Tipo do link (DEC-180): junto com o registro, também diz algo sobre o gatilho.
  'externalLinkKind',
  // Motivo do aviso de conteúdo sensível (DEC-181), escrito pela pessoa.
  'externalLinkSensitiveReason',
  // Ligado, diz que o link do registro é um gatilho para a pessoa (DEC-181).
  'externalLinkSensitive',
  // Até 3 links por registro (DEC-185): a lista inteira e o motivo de cada aviso.
  'externalLinks',
  // Anexos de Pensamentos e Tensão, inclusive a legenda opcional.
  'caption',
  'image',
  'attachment',
  'attachments',
  'sensitiveReason',
  'syntheses',
  'sections',
  'sensitive',
  'raw',
  'fontes',
  // "Sobre mim" do paciente (DEC-081): texto de saúde.
  'aboutMe',
  'goals',
  'habits',
  // Meus Planos (DEC-094): o nome do plano, as perguntas e as respostas são texto de saúde.
  'title',
  'questions',
  'answers',
  'planTitle',
  'description',
  'responseText',
  'responseStatus',
  'email',
  'token',
  'tokenHash',
  'inviteToken',
  'linkCode',
  // Vínculo (DEC-031): hash do código e e-mail para onde o convite foi.
  'codeHash',
  'therapistEmail',
  'name',
  // Nome completo do perfil (DEC-061).
  'fullName',
  'notes',
  'observation',
  // Ficha própria do Consultório (DEC-172); nome e observação já estão acima.
  'contact',
  // Financeiro do Consultório (DEC-177): valores e pagamentos de cada pessoa atendida, as somas e
  // as listas inteiras, porque o redact só pega um nível (achado do revisor-seguranca).
  'sessionFeeCents',
  'amountCents',
  'paidOn',
  'receivedCents',
  'pendingCents',
  'entries',
  'openBalance',
  'charge',
  // Resumo do ano (DEC-178): o total, as somas por mês e a lista de pagamentos.
  'totalCents',
  'months',
  'payments',
  // Registros de sessão do Consultório (DEC-193): o texto, o tipo e a lista de registros já estão em
  // 'text', 'content', 'kind' e 'notes'. Faltavam o dia do atendimento, as versões e as chaves.
  'occurredOn',
  'consultation',
  'previousVersions',
  'PRACTICE_NOTES_KEYS',
  // Notas da atividade: vontade, prazer e realização (DEC-028).
  'wantBefore',
  'pleasure',
  'achievement',
  // Registro de Pensamentos (DEC-039): os textos, a crença, as emoções e as intensidades.
  'situation',
  'automaticThought',
  'beliefLevel',
  'behavior',
  'consequence',
  'emotions',
  'intensity',
  'otherLabel',
  // Explicação alternativa e "como me sinto agora" (DEC-054).
  'alternativeExplanation',
  'intensityAfter',
  'emotionsAfter',
  // Episódios de tensão (DEC-042): as duas notas (situation, behavior e consequence já estão acima).
  'tensionLevel',
  'vocalizeUrge',
  // Agenda (DEC-045): motivo de desmarcar ou remarcar.
  'reason',
  // Ação (DEC-051): a expectativa (nome, prazer, realização e observação já estão acima).
  'expectation',
  // Mural da terapeuta (DEC-079), mensagens privadas (DEC-125), contato e conversa com a equipe (DEC-142, DEC-156): texto sensível.
  'body',
  'messages',
  'message',
  'topic',
  'lastTopic',
  'subject',
  'replyTo',
  // Comunidade (DEC-113): publicações, comentários, motivos de denúncia e mensagem de moderação.
  'moderationMessage',
  'details',
  'displayName',
  'authorDisplayName',
  // Web Push (DEC-089): endereço e chaves da inscrição do aparelho.
  'endpoint',
  'p256dh',
  'auth',
  'cookie',
  'authorization',
];

// Exportado para o teste do redact (logger.test.ts).
export const logRedactPaths = [
  ...SENSITIVE_KEYS,
  ...SENSITIVE_KEYS.map((key) => `*.${key}`),
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-attachment-caption"]',
  'req.headers["x-attachment-sensitive"]',
  'req.headers["x-attachment-sensitive-reason"]',
  'res.headers["set-cookie"]',
];

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: { paths: logRedactPaths, censor: '[REDACTED]' },
});
