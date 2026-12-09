import { api } from '../../lib/api';

// Gaveta de frases (DEC-168): só os códigos das frases, do mais recente ao mais antigo.
export type FavoritePhrases = { phraseIds: string[] };

export async function fetchFavoritePhrases(signal?: AbortSignal): Promise<FavoritePhrases> {
  const { data } = await api.get<FavoritePhrases>('/phrases/favorites', { signal });
  return data;
}

export async function addFavoritePhrase(phraseId: string): Promise<FavoritePhrases> {
  const { data } = await api.put<FavoritePhrases>(`/phrases/favorites/${encodeURIComponent(phraseId)}`);
  return data;
}

export async function removeFavoritePhrase(phraseId: string): Promise<FavoritePhrases> {
  const { data } = await api.delete<FavoritePhrases>(`/phrases/favorites/${encodeURIComponent(phraseId)}`);
  return data;
}
