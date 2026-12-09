import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../auth/use-session';
import {
  addFavoritePhrase,
  fetchFavoritePhrases,
  removeFavoritePhrase,
  type FavoritePhrases,
} from './favorite-phrases-api';

export function favoritePhrasesKey(userId: string | undefined) {
  return ['favorite-phrases', userId] as const;
}

// Só o paciente tem gaveta (DEC-168): para a profissional a API responde 403, então nem pergunta.
export function useFavoritePhrases(enabled = true) {
  const { data: user } = useSession();
  return useQuery({
    queryKey: favoritePhrasesKey(user?.id),
    queryFn: ({ signal }) => fetchFavoritePhrases(signal),
    enabled: enabled && Boolean(user?.profiles.patient),
    retry: false,
  });
}

// Guardar ou tirar: a resposta já traz a lista nova, que substitui a do cache. Depois de erro, a
// lista é buscada de novo, para a tela não mostrar um estado que o servidor não tem.
export function useToggleFavoritePhrase() {
  const queryClient = useQueryClient();
  const { data: user } = useSession();
  const key = favoritePhrasesKey(user?.id);
  return useMutation({
    mutationFn: ({ phraseId, save }: { phraseId: string; save: boolean }) =>
      save ? addFavoritePhrase(phraseId) : removeFavoritePhrase(phraseId),
    onSuccess: (data) => queryClient.setQueryData<FavoritePhrases>(key, data),
    onError: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
