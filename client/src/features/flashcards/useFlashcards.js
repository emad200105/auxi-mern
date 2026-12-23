import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Everything about flashcards is kept under this key, so one refresh covers it all.
const flashcards = 'flashcards';

export function useDecks() {
  return useQuery({
    queryKey: [flashcards, 'decks'],
    queryFn: async () => (await api('/decks')).decks,
  });
}

export function useDeck(deckId) {
  return useQuery({
    queryKey: [flashcards, 'deck', deckId],
    // The id comes from the address, so it can hold anything.
    queryFn: () => api(`/decks/${encodeURIComponent(deckId)}`),
  });
}

// To be called after a change. What is on screen loads again right away, the rest when
// it is next shown.
export function useRefreshFlashcards() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [flashcards] });
}
