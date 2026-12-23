import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Button } from '../../components/Button.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { announce } from '../../lib/announce.js';
import { api } from '../../lib/api.js';
import { isRating, ratingKey } from './rating.js';

// Some keyboards type another letter, such as a Bengali one, in the place of Z.
const isZ = ({ key, code }) =>
  key.toLowerCase() === 'z' || (code === 'KeyZ' && !/^[a-z]$/i.test(key));

const tooLate = (error) => ['cannot_undo', 'not_found'].includes(error?.code);

// Offers to take back the last rating: { card, label, reviewCount }.
export function UndoBar({ rating, onUndone }) {
  const queryClient = useQueryClient();
  const { card, label, reviewCount } = rating;
  const undo = useMutation({
    mutationKey: ratingKey,
    mutationFn: () => api(`/cards/${card.id}/undo`, { method: 'POST', body: { reviewCount } }),
    onSuccess: () => onUndone(card),
  });

  function press() {
    if (!isRating(queryClient) && !tooLate(undo.error)) undo.mutate();
  }

  useEffect(() => announce(`Rated ${label}.`), [label]);

  useEffect(() => {
    // Ctrl or Cmd may be held, as people are used to for undoing.
    const onKeyDown = (event) => {
      if (isZ(event) && !event.repeat && !event.altKey && !event.shiftKey) press();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });

  if (tooLate(undo.error)) {
    return (
      <StatusMessage kind="error">
        This card was changed somewhere else, so the rating stays.
      </StatusMessage>
    );
  }
  return (
    <>
      {undo.error && <StatusMessage kind="error">{undo.error.message}</StatusMessage>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p>{`Rated ${label}.`}</p>
        <Button variant="plain" busy={undo.isPending} onClick={press}>
          Undo
        </Button>
        <p className="text-sm text-muted max-desk:hidden">Or press Z.</p>
      </div>
    </>
  );
}
