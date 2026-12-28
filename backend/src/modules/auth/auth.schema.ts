import { z } from 'zod';
import { professionalKindSchema } from '../links/links.schema.js';
import { ANNOUNCEMENTS } from './announcements.js';

// Texto curto, conferido no service contra a versão atual (DEC-105).
const privacyVersionSchema = z.string().max(20).optional();

// Normaliza antes de validar: "  Ana@Exemplo.com " e "ana@exemplo.com" são a mesma conta.
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Informe um e-mail válido.' }).max(254));

// Política da DEC-025: mínimo de 8 caracteres, sem exigir símbolos (recomendação do NIST).
// O bcrypt ignora o que passa de 72 bytes, então o limite é em bytes, não em caracteres.
const newPasswordSchema = z
  .string()
  .min(8, { error: 'A senha precisa ter pelo menos 8 caracteres.' })
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    error: 'A senha está longa demais.',
  });

const tokenSchema = z.string().min(1).max(200);

export const signupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: 'Conta pra gente como podemos te chamar.' })
    .max(100, { error: 'O nome pode ter até 100 caracteres.' }),
  email: emailSchema,
  password: newPasswordSchema,
  profiles: z
    .object({ patient: z.boolean(), therapist: z.boolean() })
    .refine((p) => p.patient || p.therapist, { error: 'Escolha pelo menos um perfil.' }),
  // Tipo de profissional, para quem marca o perfil de terapeuta (DEC-097). Sem ele, psicóloga.
  professionalKind: professionalKindSchema.optional(),
  // Consentimento específico com o aviso de privacidade (LGPD, dado de saúde; DEC-036).
  acceptPrivacy: z.literal(true, { error: 'Para criar a conta, é preciso concordar com o aviso de privacidade.' }),
  // A versão do aviso que o app mostrou (DEC-105). Sem ela (app antigo), grava a anterior.
  privacyVersion: privacyVersionSchema,
  // Cadastro aberto pelo link de convite (SPEC, "Convite por e-mail"): o vínculo é criado quando
  // o e-mail for confirmado, e o aceite ativa o perfil de terapeuta se faltar (DEC-031).
  inviteToken: tokenSchema.optional(),
});

// No login a senha não passa pela política: contas antigas podem ter regras diferentes.
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});

export const emailOnlySchema = z.object({ email: emailSchema });


// Confirmação de e-mail (DEC-072): a senha do cadastro que gerou o link.
export const confirmEmailSchema = z.object({
  token: tokenSchema,
  password: z.string().min(1, { error: 'Digite a senha que você escolheu no cadastro.' }).max(200),
});

// Ativa o perfil que não foi escolhido no cadastro (SPEC, "Contas e perfis").
export const addProfileSchema = z.strictObject({
  profile: z.enum(['patient', 'therapist']),
  // Ao ativar o perfil de terapeuta (DEC-097); sem ele, psicóloga.
  professionalKind: professionalKindSchema.optional(),
});

// "Sair de todos os aparelhos" pede a senha de novo (DEC-085). Como no login, sem a política de senha nova.
export const logoutAllSchema = z.strictObject({ password: z.string().min(1).max(200) });

// Excluir a conta também (DEC-035). Quem tem registros de sessão no Consultório confirma antes que já guardou
// os que precisa manter (DEC-201).
export const deleteAccountSchema = logoutAllSchema.extend({ practiceNotesKept: z.literal(true).optional() });

// "Trocar senha" com a sessão aberta (DEC-085): a atual como no login, a nova com a política do cadastro.
export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(200),
  newPassword: newPasswordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// Novo aceite do aviso de privacidade (DEC-039): o mesmo consentimento explícito do cadastro.
export const acceptPrivacySchema = z.strictObject({
  acceptPrivacy: z.literal(true, { error: 'Para continuar, é preciso concordar com o aviso de privacidade.' }),
  // A versão do aviso que o app mostrou (DEC-105).
  privacyVersion: privacyVersionSchema,
});
export type AcceptPrivacyInput = z.infer<typeof acceptPrivacySchema>;

// Card de Novidades (DEC-054, DEC-058): só a novidade que está aparecendo para a pessoa pode ser
// marcada como vista (o service confere). Id desconhecido é 400 já aqui.
export const announcementSeenSchema = z.strictObject({
  announcement: z.enum(ANNOUNCEMENTS, { error: 'Esta novidade não está mais valendo.' }),
});

export const resetPasswordSchema = z.object({
  token: tokenSchema,
  password: newPasswordSchema,
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type AddProfileInput = z.infer<typeof addProfileSchema>;

// Ligar ou desligar o aviso de login novo (DEC-091).
export const loginAlertSchema = z.strictObject({ enabled: z.boolean() });

export const announcementEmailsSchema = z.strictObject({ enabled: z.boolean() });
