import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { api } from '../../lib/api.js';
import { momentText } from '../../lib/days.js';
import { ignoreMissing } from '../../lib/missing.js';
import { useRefresh } from '../../lib/useRefresh.js';
import { markRead, useOutbox } from './useChats.js';

const bubble = 'max-w-[85%] min-w-0 rounded-desk border-2 border-ink px-3.5 py-2 desk:max-w-[70%]';

function MessageItem({ message, name, onDelete }) {
  const { isOwn, isDeleted, text, createdAt } = message;
  return (
    <li className={`flex items-center gap-1 ${isOwn ? 'justify-end' : ''}`}>
      {isOwn && !isDeleted && (
        <button
          type="button"
          aria-label="Delete message"
          onClick={() => onDelete(message)}
          className="grid size-11 shrink-0 place-items-center rounded-desk hover:bg-grey"
        >
          <Trash2 aria-hidden="true" size={16} />
        </button>
      )}
      <div className={`${bubble} ${isDeleted ? 'border-dashed' : isOwn ? 'bg-sky' : 'bg-white'}`}>
        <span className="sr-only">{isOwn ? 'You' : name}: </span>
        <p className={`wrap-anywhere whitespace-pre-wrap ${isDeleted ? 'italic' : ''}`}>
          {isDeleted ? 'Message deleted' : text}
        </p>
        <time dateTime={createdAt} className="block text-right text-xs">
          {momentText(createdAt)}
        </time>
      </div>
    </li>
  );
}

function WaitingItem({ message, onSendAgain, onDrop }) {
  const { text, error } = message;
  return (
    <li className="flex flex-col items-end gap-1">
      <div className={`${bubble} ${error ? 'border-dashed bg-white' : 'bg-sky'}`}>
        <span className="sr-only">You: </span>
        <p className="wrap-anywhere whitespace-pre-wrap">{text}</p>
        {!error && <p className="text-right text-xs">Sending</p>}
      </div>
      {error && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <p className="text-sm font-semibold">Not sent. {error}</p>
          <Button variant="accent" className="px-3" onClick={onSendAgain}>
            Send again
          </Button>
          <Button variant="plain" className="px-3" onClick={onDrop}>
            Remove
          </Button>
        </div>
      )}
    </li>
  );
}

function MessageForm({ name, onSend }) {
  const [text, setText] = useState('');
  function send(event) {
    event.preventDefault();
    if (text.trim() === '') return;
    onSend(text.trim());
    setText('');
  }
  function onKeyDown(event) {
    // On a phone Enter begins a new line, as there is no Shift+Enter there. While a word is
    // being composed, as in Japanese, Enter belongs to that word.
    const hasMouse = window.matchMedia?.('(pointer: fine)').matches;
    const isSend = event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing;
    if (isSend && hasMouse) send(event);
  }
  return (
    <form onSubmit={send} className="flex items-end gap-2.5 border-t-2 border-ink p-3">
      <textarea
        aria-label={`Message to ${name}`}
        placeholder="Write a message"
        rows={1}
        maxLength={2000}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-desk border-2 border-ink bg-white px-3 py-2 placeholder:text-muted"
      />
      <Button type="submit">Send</Button>
    </form>
  );
}

function presenceOf({ isDemoContact, isOnline }) {
  if (isDemoContact) return 'Demo contact, answers by itself';
  return isOnline ? 'Online' : 'Not online';
}

// Tells the server what has been seen, but only while the page is really in view.
function useMarkRead(personId, messages) {
  const newest = messages.find(({ isOwn, isRead, isDeleted }) => !isOwn && !isRead && !isDeleted)?.id;
  const refresh = useRefresh('chats');
  useEffect(() => {
    if (!newest) return;
    async function seen() {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', seen);
      try {
        await markRead(personId, newest);
        await refresh();
      } catch {
        // It stays unread and is tried again with the next message or visit.
      }
    }
    document.addEventListener('visibilitychange', seen);
    seen();
    return () => document.removeEventListener('visibilitychange', seen);
    // `refresh` always does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personId, newest]);
}

export function Conversation({ query }) {
  const { pages } = query.data;
  const { person } = pages[0];
  const messages = pages.flatMap((page) => page.messages);
  const { waiting, send, sendAgain, drop } = useOutbox(person.id);
  const refresh = useRefresh('chats');
  const [deleting, setDeleting] = useState(null);
  useMarkRead(person.id, messages);

  // For a moment a sent message can be in both lists.
  const arrived = new Set(messages.map(({ clientId }) => clientId));
  const unsent = waiting.filter(({ clientId }) => !arrived.has(clientId));
  // Also one that seemed to fail because only its answer got lost.
  const delivered = waiting.find(({ clientId }) => arrived.has(clientId))?.clientId;
  useEffect(() => {
    if (delivered) drop(delivered);
    // `drop` always does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delivered]);

  return (
    <section
      aria-label={`Chat with ${person.name}`}
      className="flex h-[calc(100dvh-9.5rem-var(--banner))] min-h-80 min-w-0 flex-col rounded-desk border-2 border-ink desk:h-[calc(100dvh-5rem-var(--banner))]"
    >
      <header className="flex items-center gap-3 border-b-2 border-ink p-3">
        <Link to={`/people/${person.id}`} aria-label={`Profile of ${person.name}`}>
          <Avatar name={person.name} pictureUrl={person.pictureUrl} />
        </Link>
        <div className="min-w-0 flex-1">
          <PageHeading size="small">{person.name}</PageHeading>
          <p className="text-sm">{presenceOf(person)}</p>
        </div>
        <div className="desk:hidden">
          <TextLink to="/chat">All chats</TextLink>
        </div>
      </header>

      {/* Upside down, so the browser itself keeps the newest message in view, and the place
          when older ones are added above. The messages inside are in their normal order. */}
      <div
        role="log"
        aria-label="Messages"
        tabIndex={0}
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto p-3"
      >
        <div className="flex flex-col gap-2.5">
          {query.hasNextPage && (
            <div className="self-center">
              <Button
                variant="plain"
                busy={query.isFetchingNextPage}
                onClick={() => query.fetchNextPage()}
              >
                Show older messages
              </Button>
            </div>
          )}
          {messages.length + unsent.length === 0 && (
            <p className="text-center">No messages yet. Say hello.</p>
          )}
          <ol className="flex flex-col gap-2.5">
            {messages.toReversed().map((message) => (
              <MessageItem
                key={message.id}
                message={message}
                name={person.name}
                onDelete={setDeleting}
              />
            ))}
            {unsent.map((message) => (
              <WaitingItem
                key={message.clientId}
                message={message}
                onSendAgain={() => sendAgain(message)}
                onDrop={() => drop(message.clientId)}
              />
            ))}
          </ol>
        </div>
      </div>

      <MessageForm name={person.name} onSend={send} />

      {deleting && (
        <ConfirmDialog
          title="Delete this message?"
          confirmLabel="Delete message"
          cancelLabel="Keep message"
          onConfirm={async () => {
            await api(`/chats/messages/${deleting.id}`, { method: 'DELETE' }).catch(ignoreMissing);
            await refresh();
          }}
          onConfirmed={() => setDeleting(null)}
          onClose={() => setDeleting(null)}
        >
          <p>It is deleted for both of you, and can't be brought back.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
