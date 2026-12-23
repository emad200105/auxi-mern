import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

const notes = 'notes';

export function useNotes(search) {
  return useInfiniteQuery({
    queryKey: [notes, 'list', search],
    queryFn: ({ pageParam }) =>
      api(`/notes?${new URLSearchParams({ search, skip: pageParam })}`),
    initialPageParam: 0,
    getNextPageParam: ({ count }, pages) => {
      const loaded = pages.flatMap((page) => page.notes).length;
      return loaded < count ? loaded : undefined;
    },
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
