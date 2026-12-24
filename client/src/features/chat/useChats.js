import { skipToken, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';
import { useAccount } from '../accounts/useAccount.js';

const addressOf = (personId) => `/chats/${encodeURIComponent(personId)}`;
const chatKey = (personId) => ['chats', 'with', personId];

export function useChats() {
  return useQuery({
    queryKey: ['chats', 'list'],
    queryFn: async () => (await api('/chats')).chats,
  });
}

export function useUnreadCount() {
  const { data = [] } = useChats();
  return data.reduce((total, { unreadCount }) => total + unreadCount, 0);
}

export function useChat(personId) {
  return useInfiniteQuery({
    queryKey: chatKey(personId),
    queryFn: ({ pageParam }) =>
      api(`${addressOf(personId)}${pageParam ? `?before=${pageParam}` : ''}`),
    initialPageParam: null,
    getNextPageParam: ({ messages, hasMore }) => (hasMore ? messages.at(-1)?.id : undefined),
  });
}

export async function markRead(personId, upTo) {
  await api(`${addressOf(personId)}/read`, { method: 'PUT', body: { upTo } });
}

// Messages that are being sent or could not be: { clientId, text, error }. They are kept
// with the other data, so they are still there after a look at another page, and gone
// when somebody else logs in.
export function useOutbox(personId) {
  const { account } = useAccount();
  const queryClient = useQueryClient();
  const queryKey = ['outbox', account.id, personId];
  const { data: waiting } = useQuery({
    queryKey,
    // It never comes from the server.
    queryFn: skipToken,
    initialData: [],
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const change = (next) => queryClient.setQueryData(queryKey, (current = []) => next(current));
  const drop = (clientId) => change((all) => all.filter((one) => one.clientId !== clientId));

  const { mutate } = useMutation({
    // One after the other, so they arrive in the order in which they were written.
    scope: { id: `chat ${personId}` },
    mutationFn: ({ clientId, text }) =>
      api(addressOf(personId), { method: 'POST', body: { clientId, text } }),
    onSuccess: async (_, { clientId }) => {
      // The message comes back with the chat, and only then does it leave this list.
      await queryClient.invalidateQueries({ queryKey: ['chats'] });
      drop(clientId);
    },
    onError: (error, { clientId }) =>
      change((all) =>
        all.map((one) => (one.clientId === clientId ? { ...one, error: error.message } : one)),
      ),
  });

  return {
    waiting,
    send(text) {
      const message = { clientId: newId(), text };
      change((all) => [...all, message]);
      mutate(message);
    },
    // With the same id, so that a message whose answer got lost is not there twice.
    sendAgain({ clientId, text }) {
      change((all) => all.map((one) => (one.clientId === clientId ? { clientId, text } : one)));
      mutate({ clientId, text });
    },
    drop,
  };
}

// crypto.randomUUID is missing when a phone opens a computer's test server over http.
function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
