import type { ExternalLink, ExternalLinkKind } from '../external-videos/external-video';
import { api } from '../../lib/api';
import type { RecordMentionInput } from '../record-links/record-links-api';

// Chamadas às rotas /tension-episodes (DEC-042). O backend decide o dono pela sessão:
// o front nunca manda id de usuário.

export type TensionEpisode = {
  id: string;
  episodeDate: string;
  // 'HH:MM' no relógio de São Paulo, ou null quando a pessoa não informou.
  episodeTime: string | null;
  situation: string;
  // Até 3 links, na ordem da pessoa, cada um com tipo e aviso (DEC-185). Os campos de um link só
  // abaixo trazem o primeiro, até a limpeza; leia os links com recordLinksOf.
  externalLinks?: ExternalLink[];
  externalVideoUrl?: string | null;
  // Tipo do link (DEC-180); opcional, só com link.
  externalLinkKind?: ExternalLinkKind | null;
  // Aviso de conteúdo sensível no link e motivo (DEC-181).
  externalLinkSensitive?: boolean;
  externalLinkSensitiveReason?: string | null;
  tensionLevel: number;
  vocalizeUrge: number;
  behavior: string;
  consequence: string;
  // A API diz se ainda dá para editar ou excluir (só no dia em que foi registrado).
  editable: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TensionEpisodeInput = {
  episodeDate: string;
  episodeTime: string | null;
  situation: string;
  // Até 3 links (DEC-185): a lista inteira substitui a guardada, e [] apaga todos.
  externalLinks?: ExternalLink[];
  tensionLevel: number;
  vocalizeUrge: number;
  behavior: string;
  consequence: string;
  repeatFromId?: string;
  mentions?: RecordMentionInput[];
};

export async function fetchTensionEpisodes(from: string, to: string): Promise<TensionEpisode[]> {
  const { data } = await api.get<{ tensionEpisodes: TensionEpisode[] }>('/tension-episodes', { params: { from, to } });
  return data.tensionEpisodes;
}

export async function fetchTensionEpisode(id: string): Promise<TensionEpisode> {
  const { data } = await api.get<{ tensionEpisode: TensionEpisode }>(`/tension-episodes/${id}`);
  return data.tensionEpisode;
}

export async function createTensionEpisode(input: TensionEpisodeInput): Promise<TensionEpisode> {
  const { data } = await api.post<{ tensionEpisode: TensionEpisode }>('/tension-episodes', input);
  return data.tensionEpisode;
}

// A edição manda o formulário inteiro; episodeTime: null apaga a hora.
export async function updateTensionEpisode(id: string, input: TensionEpisodeInput): Promise<TensionEpisode> {
  const { data } = await api.patch<{ tensionEpisode: TensionEpisode }>(`/tension-episodes/${id}`, input);
  return data.tensionEpisode;
}

export async function deleteTensionEpisode(id: string): Promise<void> {
  await api.delete(`/tension-episodes/${id}`);
}
