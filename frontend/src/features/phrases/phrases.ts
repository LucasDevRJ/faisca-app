// Frases de acolhimento (DEC-167). Lista fixa, escrita e aprovada pelo usuário: nada de IA, nada de
// autor famoso (direito autoral e atribuição errada). Fica de fora tudo que pode ferir quem está mal:
// ordens ("supere"), promessas de que tudo passa, comparação, produtividade e morte ou sofrimento em
// tom poético. A escolha nunca olha humor nem registros da pessoa.

type Group = 'presenca' | 'acolhimento' | 'vida' | 'reflexao' | 'gentileza' | 'esperanca';
// `literal`: sem figura de linguagem, a única parte da lista mostrada com Linguagem direta (DEC-076).
type Phrase = { text: string; group: Group; literal?: true };

export const phrases: readonly Phrase[] = [
  { group: 'presenca', text: 'Hoje não precisa ser um dia grande. Pode ser só um dia habitado.' },
  { group: 'presenca', text: 'Há beleza nas coisas pequenas que a pressa não deixa ver.' },
  { group: 'presenca', text: 'Uma xícara quente e cinco minutos de silêncio também são um jeito de cuidar de si.' },
  { group: 'presenca', text: 'O agora é um lugar onde você pode descansar um pouco.' },
  { group: 'presenca', text: 'Nem tudo precisa de resposta hoje. Algumas coisas só pedem companhia.' },
  { group: 'acolhimento', literal: true, text: 'Você pode sentir o que sente sem ter que explicar.' },
  { group: 'acolhimento', literal: true, text: 'Tudo bem não estar bem.' },
  { group: 'acolhimento', text: 'Existe um lugar em você que continua sendo gentil, mesmo nos dias difíceis.' },
  { group: 'acolhimento', text: 'Ser cuidado não é fraqueza. É um jeito humano de seguir.' },
  { group: 'acolhimento', literal: true, text: 'Seu ritmo é o seu ritmo, e ele merece respeito.' },
  { group: 'vida', text: 'A vida cabe inteira num pôr do sol, num abraço ou numa risada à toa.' },
  { group: 'vida', text: 'Também existem dias bonitos, mesmo que hoje não seja um deles.' },
  { group: 'vida', text: 'Viver é feito de recomeços miúdos que ninguém vê.' },
  { group: 'vida', text: 'Há luz que entra devagar, no tempo dela.' },
  { group: 'vida', text: 'Gostar da vida também pode ser silencioso.' },
  { group: 'reflexao', text: 'Cada pessoa é um livro que ainda está sendo escrito, e você pode virar a página no seu tempo.' },
  { group: 'reflexao', text: 'Entre o que aconteceu e o que a gente sente, existe um espaço onde cabe escolher como olhar.' },
  { group: 'reflexao', text: 'As palavras que a gente diz a si mesmo também moram em nós. Dá para falar consigo com um pouco mais de calma.' },
  { group: 'reflexao', text: 'Às vezes a coragem é só um passo bem pequeno dado com delicadeza.' },
  { group: 'reflexao', text: 'Escutar-se também pode ser uma companhia.' },
  { group: 'gentileza', literal: true, text: 'Trate o seu dia como trataria alguém que você ama: com paciência.' },
  { group: 'gentileza', text: 'O que você sente e faz em silêncio também conta.' },
  { group: 'gentileza', text: 'Parar também é parte do caminho.' },
  { group: 'gentileza', text: 'Seus sentimentos não são problemas. São mensagens que pedem tempo.' },
  { group: 'gentileza', literal: true, text: 'Cuidar de si não precisa de motivo, e muito menos de merecimento.' },
  { group: 'esperanca', text: 'Nada precisa mudar hoje.' },
  { group: 'esperanca', text: 'O que você está construindo devagar também é construção.' },
  { group: 'esperanca', text: 'Chegar devagar também é chegar.' },
  { group: 'esperanca', text: 'A gente aprende o caminho enquanto anda, e isso não é falta de plano.' },
  { group: 'esperanca', text: 'Que haja leveza no seu dia, mesmo que seja só por um instante.' },
];

// Ao salvar, só os grupos que acolhem o momento, sem convite a olhar a paisagem.
const saveGroups: readonly Group[] = ['acolhimento', 'gentileza', 'esperanca'];

function available(directLanguage: boolean, groups?: readonly Group[]) {
  return phrases.filter((phrase) => (!directLanguage || phrase.literal) && (!groups || groups.includes(phrase.group)));
}

// Uma por dia, a mesma o dia todo e diferente da de ontem: conta os dias desde 1970 a partir da data
// no fuso do app ("AAAA-MM-DD"), sem depender da hora do aparelho.
export function dailyPhrase(date: string, directLanguage: boolean): string {
  const list = available(directLanguage);
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return list[((day % list.length) + list.length) % list.length]!.text;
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
