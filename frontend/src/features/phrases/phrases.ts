// Frases de acolhimento (DEC-167). Lista fixa, escrita e aprovada pelo usuário: nada de IA, nada de
// autor famoso (direito autoral e atribuição errada). Fica de fora tudo que pode ferir quem está mal:
// ordens ("supere"), promessas de que tudo passa, comparação, produtividade e morte ou sofrimento em
// tom poético. A escolha nunca olha humor nem registros da pessoa.

// `quemCuida` (DEC-171): "cuidar de quem cuida", só na tela da profissional. Não cita pacientes nem casos.
type Group = 'presenca' | 'acolhimento' | 'vida' | 'reflexao' | 'gentileza' | 'esperanca' | 'quemCuida';
// Quem vê a frase do dia: o paciente (Meus registros) ou a profissional (Meus pacientes).
export type PhraseAudience = 'patient' | 'professional';
// `literal`: sem figura de linguagem, a única parte da lista mostrada com Linguagem direta (DEC-076).
// `id`: código fixo guardado na gaveta (DEC-168). Nunca reaproveite um código: frase nova ganha o
// próximo número, e frase retirada leva o código junto (some da gaveta sem erro).
export type Phrase = { id: string; text: string; group: Group; literal?: true };

export const phrases: readonly Phrase[] = [
  { id: 'f01', group: 'presenca', text: 'Hoje não precisa ser um dia grande. Pode ser só um dia habitado.' },
  { id: 'f02', group: 'presenca', text: 'Há beleza nas coisas pequenas que a pressa não deixa ver.' },
  { id: 'f03', group: 'presenca', text: 'Uma xícara quente e cinco minutos de silêncio também são um jeito de cuidar de si.' },
  { id: 'f04', group: 'presenca', text: 'O agora é um lugar onde você pode descansar um pouco.' },
  { id: 'f05', group: 'presenca', text: 'Nem tudo precisa de resposta hoje. Algumas coisas só pedem companhia.' },
  { id: 'f06', group: 'acolhimento', literal: true, text: 'Você pode sentir o que sente sem ter que explicar.' },
  { id: 'f07', group: 'acolhimento', literal: true, text: 'Tudo bem não estar bem.' },
  { id: 'f08', group: 'acolhimento', text: 'Existe um lugar em você que continua sendo gentil, mesmo nos dias difíceis.' },
  { id: 'f09', group: 'acolhimento', text: 'Ser cuidado não é fraqueza. É um jeito humano de seguir.' },
  { id: 'f10', group: 'acolhimento', literal: true, text: 'Seu ritmo é o seu ritmo, e ele merece respeito.' },
  { id: 'f11', group: 'vida', text: 'A vida cabe inteira num pôr do sol, num abraço ou numa risada à toa.' },
  { id: 'f12', group: 'vida', text: 'Também existem dias bonitos, mesmo que hoje não seja um deles.' },
  { id: 'f13', group: 'vida', text: 'Viver é feito de recomeços miúdos que ninguém vê.' },
  { id: 'f14', group: 'vida', text: 'Há luz que entra devagar, no tempo dela.' },
  { id: 'f15', group: 'vida', text: 'Gostar da vida também pode ser silencioso.' },
  { id: 'f16', group: 'reflexao', text: 'Cada pessoa é um livro que ainda está sendo escrito, e você pode virar a página no seu tempo.' },
  { id: 'f17', group: 'reflexao', text: 'Entre o que aconteceu e o que a gente sente, existe um espaço onde cabe escolher como olhar.' },
  { id: 'f18', group: 'reflexao', text: 'As palavras que a gente diz a si mesmo também moram em nós. Dá para falar consigo com um pouco mais de calma.' },
  { id: 'f19', group: 'reflexao', text: 'Às vezes a coragem é só um passo bem pequeno dado com delicadeza.' },
  { id: 'f20', group: 'reflexao', text: 'Escutar-se também pode ser uma companhia.' },
  { id: 'f21', group: 'gentileza', literal: true, text: 'Trate o seu dia como trataria alguém que você ama: com paciência.' },
  { id: 'f22', group: 'gentileza', text: 'O que você sente e faz em silêncio também conta.' },
  { id: 'f23', group: 'gentileza', text: 'Parar também é parte do caminho.' },
  { id: 'f24', group: 'gentileza', text: 'Seus sentimentos não são problemas. São mensagens que pedem tempo.' },
  { id: 'f25', group: 'gentileza', literal: true, text: 'Cuidar de si não precisa de motivo, e muito menos de merecimento.' },
  { id: 'f26', group: 'esperanca', text: 'Nada precisa mudar hoje.' },
  { id: 'f27', group: 'esperanca', text: 'O que você está construindo devagar também é construção.' },
  { id: 'f28', group: 'esperanca', text: 'Chegar devagar também é chegar.' },
  { id: 'f29', group: 'esperanca', text: 'A gente aprende o caminho enquanto anda, e isso não é falta de plano.' },
  { id: 'f30', group: 'esperanca', text: 'Que haja leveza no seu dia, mesmo que seja só por um instante.' },
  { id: 'f31', group: 'quemCuida', literal: true, text: 'Quem cuida também merece ser cuidado.' },
  { id: 'f32', group: 'quemCuida', literal: true, text: 'Seu descanso também faz parte do seu trabalho.' },
  { id: 'f33', group: 'quemCuida', literal: true, text: 'Escutar com atenção cansa. Tudo bem precisar de uma pausa.' },
  { id: 'f34', group: 'quemCuida', text: 'Entre um atendimento e outro, cabe um respiro inteiro.' },
  { id: 'f35', group: 'quemCuida', literal: true, text: 'Limites também são uma forma de cuidado.' },
  { id: 'f36', group: 'quemCuida', text: 'Nem todo encontro termina com uma resposta. Às vezes, estar presente já foi muito.' },
  { id: 'f37', group: 'quemCuida', text: 'Sua escuta é um lugar seguro para alguém. Que você também encontre os seus.' },
  { id: 'f38', group: 'quemCuida', text: 'Encerrar o dia de atendimentos também é voltar para si.' },
  { id: 'f39', group: 'quemCuida', text: 'Antes da profissional, existe uma pessoa, e ela também precisa de colo.' },
  { id: 'f40', group: 'quemCuida', literal: true, text: 'Cuidar de si não é tirar tempo de ninguém.' },
];

// Ao salvar, só os grupos que acolhem o momento, sem convite a olhar a paisagem.
const saveGroups: readonly Group[] = ['acolhimento', 'gentileza', 'esperanca'];

// O paciente nunca vê as frases de quem cuida; a profissional vê todas (DEC-171).
const patientGroups: readonly Group[] = ['presenca', 'acolhimento', 'vida', 'reflexao', 'gentileza', 'esperanca'];

function available(directLanguage: boolean, groups: readonly Group[] | undefined) {
  return phrases.filter((phrase) => (!directLanguage || phrase.literal) && (!groups || groups.includes(phrase.group)));
}

// Uma por dia, a mesma o dia todo e diferente da de ontem: conta os dias desde 1970 a partir da data
// no fuso do app ("AAAA-MM-DD"), sem depender da hora do aparelho. A lista da profissional é maior
// (30 + 10), então a mesma conta pode ver frases diferentes nas duas telas.
export function dailyPhrase(date: string, directLanguage: boolean, audience: PhraseAudience = 'patient'): Phrase {
  const list = available(directLanguage, audience === 'patient' ? patientGroups : undefined);
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return list[((day % list.length) + list.length) % list.length]!;
}

// Frase pelo código da gaveta; código que saiu da lista devolve undefined.
export function phraseById(id: string): Phrase | undefined {
  return phrases.find((phrase) => phrase.id === id);
}

export function savePhrase(directLanguage: boolean, random: () => number = Math.random): string {
  const list = available(directLanguage, saveGroups);
  return list[Math.floor(random() * list.length) % list.length]!.text;
}

// Preferência só deste aparelho, por conta, como o som ao salvar (DEC-135): ligada por padrão.
const storageKey = (userId: string) => `faisca:phrases:${userId}`;

export function readPhrasesEnabled(userId?: string): boolean {
  if (!userId) return false;
  try {
    return localStorage.getItem(storageKey(userId)) !== 'off';
  } catch {
    return true;
  }
}

export function savePhrasesEnabled(userId: string, enabled: boolean): boolean {
  try {
    if (enabled) localStorage.removeItem(storageKey(userId));
    else localStorage.setItem(storageKey(userId), 'off');
    return true;
  } catch {
    return false;
  }
}
