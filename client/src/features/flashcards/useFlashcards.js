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

// Only to look at. A review loads its own cards, so it never starts with an old list.
export function useFirstDueCard() {
  return useQuery({
    queryKey: [flashcards, 'first due'],
    queryFn: async () => (await api('/reviews')).cards[0] ?? null,
  });
}

// The cards that are due, in one deck or in all. `drop()` takes the first one away once
// it is rated, and gets the next ones when the last is gone.
// `putBack(card)` undoes that.
export function useReviews(deckId) {
  const queryClient = useQueryClient();
  const queryKey = [flashcards, 'reviews', deckId ?? 'all'];
  const query = useQuery({
    queryKey,
    queryFn: () => api(deckId ? `/reviews?deck=${encodeURIComponent(deckId)}` : '/reviews'),
    // Loading again by itself could swap the card while the person is thinking.
    staleTime: Infinity,
    gcTime: 0,
  });

  function drop() {
    const current = queryClient.getQueryData(queryKey);
    // The person left while the rating was being saved.
    if (!current) return;
    const { cards, dueCount } = current;
    const rest = { cards: cards.slice(1), dueCount: dueCount - 1, againInSeconds: null };
    queryClient.setQueryData(queryKey, rest);
    if (rest.cards.length === 0) query.refetch();
  }

  async function putBack(card) {
    // A load that is still running does not know about the undo and would take the card
    // away again.
    await queryClient.cancelQueries({ queryKey });
    const current = queryClient.getQueryData(queryKey);
    // The person left while the undo was running.
    if (!current) return;
    // A load that was just finished can have the card already.
    const others = current.cards.filter(({ id }) => id !== card.id);
    const isNew = others.length === current.cards.length;
    queryClient.setQueryData(queryKey, {
      cards: [card, ...others],
      dueCount: current.dueCount + (isNew ? 1 : 0),
      againInSeconds: null,
    });
  }
  return { ...query, drop, putBack };
}

// To be called after a change. What is on screen loads again right away, the rest when
// it is next shown.
export function useRefreshFlashcards() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [flashcards] });
}
