import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

export function useTasks() {
  return useQuery({ queryKey: ['tasks'], queryFn: async () => (await api('/tasks')).tasks });
}

// The four groups of the Eisenhower matrix, in the order they should be looked at.
export const groups = [
  { id: 'do', name: 'Do first', what: 'Urgent and important', urgent: true, important: true, look: 'bg-coral' },
  { id: 'plan', name: 'Plan', what: 'Important, not urgent', urgent: false, important: true, look: 'bg-yellow' },
  { id: 'quick', name: 'Get it over with', what: 'Urgent, not important', urgent: true, important: false, look: 'bg-sky' },
  { id: 'later', name: 'Maybe later', what: 'Neither', urgent: false, important: false, look: 'bg-grey' },
];

export const groupOf = (task) =>
  groups.find(({ urgent, important }) => urgent === task.urgent && important === task.important);
