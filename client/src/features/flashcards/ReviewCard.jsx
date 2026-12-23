import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { api } from '../../lib/api.js';
import { Flashcard } from './Flashcard.jsx';
import { isRating, ratingKey } from './rating.js';
import { useReviewKeys } from './useReviewKeys.js';

const choices = [
  { choice: 'again', label: 'Again', variant: 'danger' },
  { choice: 'hard', label: 'Hard', variant: 'yellow' },
  { choice: 'good', label: 'Good', variant: 'sky' },
  { choice: 'easy', label: 'Easy', variant: 'plain' },
];

// Focused by the page, so that a screen reader reads it out; it is not a control.
const readOut = 'wrap-anywhere whitespace-pre-wrap outline-none focus-visible:shadow-none';

const goneCodes = ['not_due', 'not_found'];

// One card. `onRated` is called when the choice is saved, with what is needed to undo it
// or with null if that is not possible. `onGone` is called when the card turned out to be
// rated or deleted somewhere else.
export function ReviewCard({ card, startWithAnswer = false, onRated, onGone }) {
  const queryClient = useQueryClient();
  const [answerShown, setAnswerShown] = useState(startWithAnswer);
  const questionRef = useRef(null);
  const answerRef = useRef(null);
  const hasFailed = useRef(false);

  const rate = useMutation({
    mutationKey: ratingKey,
    mutationFn: (choice) => api(`/cards/${card.id}/review`, { method: 'POST', body: { choice } }),
    onSuccess: ({ reviewCount }, choice) => {
      const { label } = choices.find((item) => item.choice === choice);
      onRated({ card, label, reviewCount });
    },
    onError: (error) => {
      if (!goneCodes.includes(error.code)) hasFailed.current = true;
      // The server had saved the first try after all; only its answer got lost.
      else if (error.code === 'not_due' && hasFailed.current) onRated(null);
      else onGone();
    },
  });
  const failed = rate.error && !goneCodes.includes(rate.error.code);

  function choose(choice) {
    if (!isRating(queryClient)) rate.mutate(choice);
  }

  useEffect(() => questionRef.current.focus(), []);
  useEffect(() => {
    if (answerShown) answerRef.current.focus();
  }, [answerShown]);

  useReviewKeys({ answerShown, onShow: () => setAnswerShown(true), onChoose: choose });

  return (
    <>
      <Flashcard label={card.deckName} className="min-h-56 desk:p-7">
        <p
          ref={questionRef}
          tabIndex={-1}
          className={`text-[22px] leading-snug font-semibold ${readOut}`}
        >
          {card.front}
        </p>
        {answerShown ? (
          <p
            ref={answerRef}
            tabIndex={-1}
            className={`border-t-2 border-ink pt-4 text-lg leading-snug ${readOut}`}
          >
            {card.back}
          </p>
        ) : (
          // Inside the card, away from the choices that appear below it. Otherwise the
          // second press of a double click would choose one.
          <Button className="mt-auto w-full" onClick={() => setAnswerShown(true)}>
            Show answer
          </Button>
        )}
      </Flashcard>

      {failed && <StatusMessage kind="error">{rate.error.message}</StatusMessage>}

      {answerShown && (
        <div role="group" aria-label="How well did you know it?" className="grid grid-cols-4 gap-2">
          {choices.map(({ choice, label, variant }) => (
            <Button
              key={choice}
              variant={variant}
              busy={rate.isPending && rate.variables === choice}
              onClick={() => choose(choice)}
              className="w-full px-1"
            >
              <span className="block">{label}</span>{' '}
              <span className="block text-sm font-normal">{card.comesBack[choice]}</span>
            </Button>
          ))}
        </div>
      )}
      <p className="text-sm text-muted max-desk:hidden">
        {answerShown ? 'Or press 1, 2, 3 or 4.' : 'Or press Space.'}
      </p>
    </>
  );
}
