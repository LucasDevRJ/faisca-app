// Listas compartilhadas de temas delicados (crise: autolesão, suicídio e morte) e de rótulos
// diagnósticos/tratamento, usadas tanto na Síntese com IA (DEC-152) quanto na Revisão leve
// opcional (DEC-160).

// Sem acento, sem caracteres invisíveis, espaços colapsados e em minúsculas, para as listas
// valerem mesmo com quebras de linha, espaços duplos ou sem acento. O NFKD também troca formas
// de largura total pelas comuns ("９" vira "9").
export function normalizeForMatch(text: string): string {
  return text.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '').replace(/\s+/g, ' ').toLowerCase();
}

// Rótulos diagnósticos, de tratamento e de crise: a IA nunca introduz esses termos.
const DENIED_TERMS = [
  /\bdiagnost\w*/,
  /\btranstorno\w*/,
  /\bsindrome\w*/,
  /\bpatolog\w*/,
  /\bpsicopatolog\w*/,
  /\b(cid|dsm|tdah|toc|tept|tag|tea)\b/,
  /\bbipolar\w*/,
  /\bborderline\b/,
  /\bdepress(ao|oes|ivo|iva|ivos|ivas)\b/,
  /\besquizofren\w*/,
  /\bpsicos[ei]\w*/,
  /\bpsicotic\w*/,
  /\bautis(mo|ta|tas)\b/,
  /\bmedica(cao|coes|mento|mentos|mentoso|mentosa)\b/,
  /\bremedio\w*/,
  /\bdose\w*/,
  /\bantidepressiv\w*/,
  /\bansiolitic\w*/,
  /\bprescr\w*/,
  /\btratamento\w*/,
  /\bsuicid\w*/,
  /\bautoles\w*/,
  /\bautomutil\w*/,
  /\bcrise\w*/,
];

export function hasDeniedTerm(text: string): boolean {
  const normalized = normalizeForMatch(text);
  return DENIED_TERMS.some((term) => term.test(normalized));
}

// Quais padrões de rótulos diagnósticos/tratamento aparecem no texto (para conferir na revisão
// leve que a IA nunca introduz um termo clínico que não estava no texto original do paciente).
export function matchedDeniedTerms(text: string): Set<number> {
  const normalized = normalizeForMatch(text);
  const found = new Set<number>();
  DENIED_TERMS.forEach((term, index) => {
    if (term.test(normalized)) found.add(index);
  });
  return found;
}

// Temas delicados (autolesão, suicídio e morte): na síntese entram pela frase fixa neutra; na
// revisão leve impedem o envio do texto ao provedor de IA, mantendo-o como o paciente escreveu.
const SENSITIVE_TERMS = [
  /\bsuicid\w*/,
  /\bme matar\b/,
  /\bme mato\b/,
  /\bmatar-me\b/,
  /\btirar (a )?minha (propria )?vida\b/,
  /\bnao quero mais viver\b/,
  /\bacabar com tudo\b/,
  /\bmorr(er|i|eu|endo|o)\b/,
  /\bmort[eoa]s?\b/,
  /\bautoles\w*/,
  /\bautomutil\w*/,
  /\bme cort(ar|ei|o)\b/,
  /\bme machuc(ar|ei|o)\b/,
];

export function mentionsSensitiveTopic(text: string): boolean {
  const normalized = normalizeForMatch(text);
  return SENSITIVE_TERMS.some((term) => term.test(normalized));
}
