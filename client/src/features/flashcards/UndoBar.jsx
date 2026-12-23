import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Button } from '../../components/Button.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { useFocusPage } from '../../layout/useFocusPage.js';
import { announce } from '../../lib/announce.js';
import { api } from '../../lib/api.js';
import { isRating, ratingKey } from './rating.js';

// Some keyboards type another letter, such as a Bengali one, in the place of Z.
const isZ = ({ key, code }) =>
  key.toLowerCase() === 'z' || (code === 'KeyZ' && !/^[a-z]$/i.test(key));

const isTooLate = (error) => ['cannot_undo', 'not_found'].includes(error?.code);

function TooLate() {
  // Takes the place of the button that was pressed.
  useFocusPage();
  return (
    <div className="basis-full">
      <StatusMessage kind="error">
        This card was changed somewhere else, so the rating stays.
      </StatusMessage>
    </div>
  );
}

// Offers to take back the last rating: { card, label, ratingId }. Belongs in a row that
// wraps.
export function UndoBar({ rating, onUndone }) {
  const queryClient = useQueryClient();
  const hasFailed = useRef(false);
  const { card, label, ratingId } = rating;
  const undo = useMutation({
    mutationKey: ratingKey,
    mutationFn: async () => {
      try {
        await api(`/cards/${card.id}/undo`, { method: 'POST', body: { ratingId } });
      } catch (error) {
        // The server had done it the first time after all; only its answer got lost.
        if (error.code === 'cannot_undo' && hasFailed.current) return;
        hasFailed.current = true;
        throw error;
      }
    },
    onSuccess: () => onUndone(card),
  });
  const tooLate = isTooLate(undo.error);

  function press() {
    if (!isRating(queryClient) && !tooLate) undo.mutate();
  }

  useEffect(() => announce(`Rated ${label}.`), [label]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (!isZ(event) || event.repeat || event.altKey || event.shiftKey) return;
      // Ctrl or Cmd may be held, as people are used to for undoing. The browser would
      // undo something of its own then.
      event.preventDefault();
      press();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });

  if (tooLate) return <TooLate />;
  return (
    <>
      <div className="ml-auto flex items-center gap-3">
        <p>{`Rated ${label}.`}</p>
        <Button variant="plain" busy={undo.isPending} onClick={press}>
          Undo
        </Button>
        <p className="text-sm text-muted max-desk:hidden">Or press Z.</p>
      </div>
      {undo.error && (
        <div className="basis-full">
          <StatusMessage kind="error">{undo.error.message}</StatusMessage>
        </div>
      )}
    </>
  );
}
