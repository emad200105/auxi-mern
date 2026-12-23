import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';
import { nextSkip } from '../../lib/parts.js';

const notes = 'notes';

export function useNotes(search) {
  return useInfiniteQuery({
    queryKey: [notes, 'list', search],
    queryFn: ({ pageParam }) =>
      api(`/notes?${new URLSearchParams({ search, skip: pageParam })}`),
    initialPageParam: 0,
    getNextPageParam: nextSkip('notes'),
    // So the list does not vanish with every letter that is typed in the search.
    placeholderData: keepPreviousData,
  });
}

export function useNote(noteId) {
  return useQuery({
    queryKey: [notes, 'one', noteId],
    queryFn: async () => (await api(`/notes/${encodeURIComponent(noteId)}`)).note,
  });
}

export function useRefreshNotes() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [notes] });
}

// After saving one: shows it at once, and loads the lists again.
export function useStoreNote() {
  const queryClient = useQueryClient();
  const refresh = useRefreshNotes();
  return async (note) => {
    const queryKey = [notes, 'one', note.id];
    // One that is still on its way is older than this.
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData(queryKey, note);
    refresh();
  };
}
