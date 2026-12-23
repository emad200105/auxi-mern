import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

export function useEvents(from, to) {
  return useQuery({
    queryKey: ['events', from, to],
    queryFn: async () => (await api(`/events?${new URLSearchParams({ from, to })}`)).events,
    // The month stays on screen until the next one has loaded.
    placeholderData: keepPreviousData,
  });
}

export function useNextEvents() {
  return useQuery({
    queryKey: ['events', 'next'],
    queryFn: async () => (await api('/events/next')).events,
  });
}
