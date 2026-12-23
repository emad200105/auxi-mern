import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { api } from '../../lib/api.js';
import { CardForm } from './CardForm.jsx';
import { useRefreshFlashcards } from './useFlashcards.js';

// A deck can hold thousands of cards, which would make the page slow.
const partSize = 50;

function dayText(day) {
  // A day has no time zone, so it is read and written in the same one.
  const date = new Date(`${day}T00:00:00Z`);
  const thisYear = date.getUTCFullYear() === new Date().getFullYear();
  const year = thisYear ? undefined : 'numeric';
  return date.toLocaleDateString('en', { month: 'short', day: 'numeric', year, timeZone: 'UTC' });
}

function comesBack(card) {
  if (card.isNew) return 'New';
  if (card.isDue) return 'Due now';
  if (card.againAt) return 'Back in a few minutes';
  return dayText(card.dueDay);
}

// Tells the buttons of different cards apart for screen readers.
function shortened(text) {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > 40 ? `${oneLine.slice(0, 40)}…` : oneLine;
}

function CardRow({ card, onEdit, onDelete }) {
  return (
    <li className="flex flex-col gap-3 border-t-2 border-ink py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="font-semibold wrap-anywhere whitespace-pre-wrap">{card.front}</p>
        <p className="wrap-anywhere whitespace-pre-wrap">{card.back}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="mr-auto text-sm text-muted">{comesBack(card)}</p>
        <Button variant="plain" aria-label={`Edit ${shortened(card.front)}`} onClick={onEdit}>
          Edit
        </Button>
        <Button variant="plain" aria-label={`Delete ${shortened(card.front)}`} onClick={onDelete}>
          Delete
        </Button>
      </div>
    </li>
  );
}

export function CardList({ cards }) {
  const refresh = useRefreshFlashcards();
  const [shownCount, setShownCount] = useState(partSize);
  // The card a dialog is open for: { action: 'edit' | 'delete', card }.
  const [open, setOpen] = useState(null);
  const [deletedCount, setDeletedCount] = useState(0);
  const listRef = useRef(null);
  const close = () => setOpen(null);

  // The pressed button is gone with its card, so the focus needs a new place.
  useEffect(() => {
    if (deletedCount > 0) listRef.current.focus();
  }, [deletedCount]);

  async function deleteCard() {
    await api(`/cards/${open.card.id}`, { method: 'DELETE' }).catch((error) => {
      // Already deleted somewhere else, which is just as good.
      if (error.code !== 'not_found') throw error;
    });
    await refresh();
  }

  return (
    <div ref={listRef} tabIndex={-1} className="flex flex-col gap-4">
      {cards.length === 0 ? (
        <StatusMessage kind="empty">This deck has no cards yet.</StatusMessage>
      ) : (
        <ul aria-label="Cards">
          {cards.slice(0, shownCount).map((card) => (
            <CardRow
              key={card.id}
              card={card}
              onEdit={() => setOpen({ action: 'edit', card })}
              onDelete={() => setOpen({ action: 'delete', card })}
            />
          ))}
        </ul>
      )}
      {cards.length > shownCount && (
        <Button variant="plain" onClick={() => setShownCount(shownCount + partSize)}>
          Show more cards
        </Button>
      )}

      {open?.action === 'edit' && (
        <Dialog open title="Edit card" onClose={close}>
          <CardForm card={open.card} onSaved={close} />
        </Dialog>
      )}
      {open?.action === 'delete' && (
        <ConfirmDialog
          title="Delete this card?"
          confirmLabel="Delete card"
          cancelLabel="Keep card"
          onConfirm={deleteCard}
          onConfirmed={() => {
            close();
            setDeletedCount(deletedCount + 1);
          }}
          onClose={close}
        >
          <p className="wrap-anywhere">“{shortened(open.card.front)}” can't be brought back.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
