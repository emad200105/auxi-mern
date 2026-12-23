import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { checkAccount } from '../features/accounts/accountCache.js';
import { openSocket } from './socket.js';

const tryAgainAfter = 5000;

// Keeps a connection to the server open while someone is logged in. The server says what
// kind of thing has changed, and whatever is on screen of that kind loads again. Used
// once, by the frame around all pages.
export function useLive() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const socket = openSocket();
    let timer;

    async function refresh(kind) {
      const queryKey = [kind];
      // A first answer that is still on its way may be from before the change, and would
      // not be asked for again.
      const isFirst = ({ state }) => state.data === undefined;
      await queryClient.cancelQueries({ queryKey, predicate: isFirst });
      await queryClient.invalidateQueries({ queryKey });
    }

    // After a lost connection Socket.IO comes back by itself, but not when the server
    // ended or refused it. The login may be over then, and asking for the account finds
    // out. If it is not, the connection is opened again.
    function askAgain() {
      checkAccount(queryClient);
      clearTimeout(timer);
      timer = setTimeout(() => socket.connect(), tryAgainAfter);
    }

    // Something may have changed while there was no connection.
    socket.on('connect', () => refresh('chats'));
    socket.on('changed', refresh);
    socket.on('disconnect', (reason) => reason === 'io server disconnect' && askAgain());
    socket.on('connect_error', () => !socket.active && askAgain());

    return () => {
      clearTimeout(timer);
      socket.disconnect();
    };
  }, [queryClient]);
}
