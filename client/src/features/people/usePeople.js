import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.js';
import { nextSkip } from '../../lib/parts.js';

const safe = encodeURIComponent;

export function usePeopleSearch(search) {
  return useQuery({
    queryKey: ['people', 'search', search],
    queryFn: async () => (await api(`/people?${new URLSearchParams({ search })}`)).people,
    enabled: search !== '',
    placeholderData: keepPreviousData,
  });
}

// `of` is 'following' or 'everyone'.
export function useRanking(of) {
  return useQuery({
    queryKey: ['people', 'ranking', of],
    queryFn: () => api(`/people/ranking?of=${of}`),
  });
}

export function usePerson(personId) {
  return useQuery({
    queryKey: ['people', 'one', personId],
    queryFn: async () => (await api(`/people/${safe(personId)}`)).person,
  });
}

export function useNotesOf(personId, enabled) {
  return useInfiniteQuery({
    queryKey: ['people', 'notes', personId],
    queryFn: ({ pageParam }) => api(`/people/${safe(personId)}/notes?skip=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: nextSkip('notes'),
    enabled,
  });
}

export function useNoteOf(personId, noteId) {
  return useQuery({
    queryKey: ['people', 'note', personId, noteId],
    queryFn: async () => (await api(`/people/${safe(personId)}/notes/${safe(noteId)}`)).note,
  });
}

export function useBlocked() {
  return useQuery({
    queryKey: ['people', 'blocked'],
    queryFn: async () => (await api('/people/blocked')).people,
  });
}
