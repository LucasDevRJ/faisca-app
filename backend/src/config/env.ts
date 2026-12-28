import { z } from 'zod';
import { isKeyRing } from '../lib/encrypted-text.js';

// Só as variáveis usadas até agora. VAPID entra aqui na etapa dos lembretes,
// para a API não exigir segredo que ainda não usa.
const envSchema = z.object({
  HELP_ASSISTANT_ENABLED: z.enum(['true', 'false']).default('false'),
  HELP_ASSISTANT_RETENTION_CONFIRMED: z.enum(['true', 'false']).default('false'),
  OPENAI_API_KEY: z.string().optional(),
  HELP_ASSISTANT_MODEL: z.preprocess((value) => value === '' ? undefined : value, z.string().trim().min(1).max(100).optional()),
  // Síntese do período com IA (DEC-152): começa desligada. O job só chama o provedor com as quatro
  // primeiras configuradas; a retenção confirmada é a do contrato com a OpenAI para dado de saúde.
  // Chave e projeto próprios, separados da ajuda (DEC-145).
  AI_SYNTHESIS_ENABLED: z.enum(['true', 'false']).default('false'),
  AI_SYNTHESIS_RETENTION_CONFIRMED: z.enum(['true', 'false']).default('false'),
  AI_SYNTHESIS_OPENAI_API_KEY: z.preprocess((value) => value === '' ? undefined : value, z.string().optional()),
  AI_SYNTHESIS_MODEL: z.preprocess((value) => value === '' ? undefined : value, z.string().trim().min(1).max(100).optional()),
  // Teto de chamadas ao provedor por mês, somando todos os vínculos.
  AI_SYNTHESIS_MONTHLY_LIMIT: z.coerce.number().int().min(0).max(100_000).default(200),
  // Revisão leve opcional com IA nos textos do paciente (DEC-160). Começa desligada.
  // Chave e projeto próprios na OpenAI, separados da ajuda e da síntese.
  AI_TEXT_REVIEW_ENABLED: z.enum(['true', 'false']).default('false'),
  AI_TEXT_REVIEW_RETENTION_CONFIRMED: z.enum(['true', 'false']).default('false'),
  AI_TEXT_REVIEW_OPENAI_API_KEY: z.preprocess((value) => (value === '' ? undefined : value), z.string().optional()),
  AI_TEXT_REVIEW_MODEL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().trim().min(1).max(100).optional(),
  ),
  AI_TEXT_REVIEW_DAILY_LIMIT: z.coerce.number().int().min(1).max(100).default(15),
  AI_TEXT_REVIEW_MONTHLY_LIMIT: z.coerce.number().int().min(0).max(100_000).default(1000),
  // Minha jornada com IA (DEC-173): leitura longitudinal sob demanda para o próprio paciente.
  // Começa desligada; chave e projeto próprios na OpenAI.
  AI_JOURNEY_ENABLED: z.enum(['true', 'false']).default('false'),
  AI_JOURNEY_RETENTION_CONFIRMED: z.enum(['true', 'false']).default('false'),
  AI_JOURNEY_OPENAI_API_KEY: z.preprocess((value) => (value === '' ? undefined : value), z.string().optional()),
  AI_JOURNEY_MODEL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().trim().min(1).max(100).optional(),
  ),
  AI_JOURNEY_MONTHLY_LIMIT: z.coerce.number().int().min(0).max(100_000).default(200),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3333),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  FRONTEND_URL: z.url(),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // Quantos proxies ficam na frente da API. Em produção: Vercel + borda do Railway (DEC-023).
  // O rate limit depende disso para enxergar o IP real de quem fez a requisição.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  // HS256 exige pelo menos 256 bits; 32 caracteres é o mínimo aceito.
  // O placeholder do .env.example é recusado, para ninguém subir a API com um segredo público.
  JWT_SECRET: z
    .string()
    .min(32)
    .refine((value) => !value.startsWith('CHANGE_ME')),
  // Chave do HMAC dos códigos de vínculo (DEC-031). Separada do JWT_SECRET: trocar uma não
  // invalida a outra. Mesmas regras: 32 caracteres ou mais e nada de placeholder.
  LINK_CODE_SECRET: z
    .string()
    .min(32)
    .refine((value) => !value.startsWith('CHANGE_ME')),
  RESEND_API_KEY: z.string().min(1),
  // IDs separados por vírgula; só liberar cada novidade depois de ela estar disponível no front.
  ANNOUNCEMENT_EMAIL_RELEASES: z.string().default(''),
  // O domínio de exemplo nunca é aceito pelo Resend: melhor falhar ao subir do que no primeiro cadastro.
  EMAIL_FROM: z
    .string()
    .min(1)
    .refine((value) => !value.includes('seu-dominio.com')),
  // Quem recebe os alertas de segurança (DEC-141): o dono do Faísca. Vazio desliga o e-mail, e o
  // alerta fica só no log (dev e testes).
  SECURITY_ALERT_EMAIL: z.preprocess((value) => (value === '' ? undefined : value), z.email().optional()),
  // Commit em produção, preenchido sozinho pelo Railway em cada deploy. O /health o devolve para
  // conferir qual versão da API está no ar (DEC-056). Fora do Railway, fica vazio.
  RAILWAY_GIT_COMMIT_SHA: z.string().optional(),
  // Web Push (DEC-089): opcionais quando nenhuma das três foi configurada (ou ainda estão com o
  // placeholder do .env.example); quando configuradas, as três precisam vir juntas e válidas.
  VAPID_PUBLIC_KEY: z.string().min(60).optional(),
  VAPID_PRIVATE_KEY: z.string().min(32).optional(),
  VAPID_SUBJECT: z
    .string()
    .regex(/^(mailto:.+@.+\..+|https:\/\/.+)$/)
    .optional(),
  // Verificação em duas etapas (DEC-092): chave de onde saem a do segredo do app autenticador e
  // a do HMAC dos códigos. Opcional para a API subir antes de ela ser cadastrada no Railway; sem
  // ela (ou com o placeholder do .env.example), só o 2FA fica indisponível.
  TWO_FACTOR_SECRET: z.string().min(32).optional(),
  // Issue #220 / DEC-113: contas autorizadas a moderar somente a comunidade; exige 2FA.
  COMMUNITY_MODERATOR_EMAILS: z.string().default(''),
  // Issue #183 / #400 / DEC-155: contas da equipe autorizadas ao mural da equipe e suporte; exige 2FA.
  TEAM_SUPPORT_EMAILS: z.string().default(''),
  PRACTICE_ACCESS_EMAILS: z.string().default(''),
  // Registros de sessão do Consultório (DEC-193): psicólogas com a área aberta, separadas por vírgula.
  // Vazia, ninguém escreve: só lê quem já escreveu algum (DEC-201).
  PRACTICE_NOTES_EMAILS: z.string().default(''),
  // Chaves que cifram esses registros, separadas por vírgula: a primeira grava e todas leem. Sem ela
  // (ou com o placeholder do .env.example), a área responde 503 e nada é gravado em texto aberto.
  PRACTICE_NOTES_KEYS: z.string().refine(isKeyRing).optional(),
  // Issue #332 / DEC-142: destino das mensagens do formulário "Fale com a equipe" (Zoho Mail, DEC-093).
  SUPPORT_EMAIL: z.email().default('suporte@minhafaisca.com.br'),
  ACTION_VIDEOS_ENABLED: z.enum(['true', 'false']).default('false'),
  ACTIVITY_VIDEOS_ENABLED: z.enum(['true', 'false']).default('false'),
  RECORD_ATTACHMENTS_ENABLED: z.enum(['true', 'false']).default('false'),
});

export type Env = z.infer<typeof envSchema>;

function isVapidPlaceholder(key: 'VAPID_PUBLIC_KEY' | 'VAPID_PRIVATE_KEY' | 'VAPID_SUBJECT', value: string | undefined) {
  if (!value) return true;
  if (value.startsWith('CHANGE_ME')) return true;
  if (key === 'VAPID_SUBJECT' && value.includes('seu-dominio.com')) return true;
  return false;
}

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const pubPlaceholder = isVapidPlaceholder('VAPID_PUBLIC_KEY', source.VAPID_PUBLIC_KEY);
  const privPlaceholder = isVapidPlaceholder('VAPID_PRIVATE_KEY', source.VAPID_PRIVATE_KEY);
  const subPlaceholder = isVapidPlaceholder('VAPID_SUBJECT', source.VAPID_SUBJECT);
  // Se todas ainda estão vazias ou com o placeholder do .env.example, o Web Push fica desligado.
  // Se só parte foi preenchida, valida todas como obrigatórias para apontar a que faltou.
  const allPlaceholders = pubPlaceholder && privPlaceholder && subPlaceholder;
  const normalized: NodeJS.ProcessEnv = allPlaceholders
    ? {
        ...source,
        VAPID_PUBLIC_KEY: undefined,
        VAPID_PRIVATE_KEY: undefined,
        VAPID_SUBJECT: undefined,
      }
    : {
        ...source,
        VAPID_PUBLIC_KEY: pubPlaceholder ? '' : source.VAPID_PUBLIC_KEY,
        VAPID_PRIVATE_KEY: privPlaceholder ? '' : source.VAPID_PRIVATE_KEY,
        VAPID_SUBJECT: subPlaceholder ? '' : source.VAPID_SUBJECT,
      };

  if (!normalized.TWO_FACTOR_SECRET || normalized.TWO_FACTOR_SECRET.startsWith('CHANGE_ME')) {
    normalized.TWO_FACTOR_SECRET = undefined;
  }
  if (!normalized.PRACTICE_NOTES_KEYS || normalized.PRACTICE_NOTES_KEYS.startsWith('CHANGE_ME')) {
    normalized.PRACTICE_NOTES_KEYS = undefined;
  }

  const result = envSchema.safeParse(normalized);
  if (!result.success) {
    // Lista só o nome das variáveis, nunca o valor (pode ser segredo).
    const invalid = Object.keys(z.flattenError(result.error).fieldErrors).join(', ');
    throw new Error(`Variáveis de ambiente ausentes ou inválidas: ${invalid}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);
