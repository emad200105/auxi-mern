import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { api } from '../../lib/api.js';
import { CardFace } from './CardFace.jsx';
import { isRating, ratingKey } from './rating.js';
import { useCardKeys } from './useCardKeys.js';

const choices = [
  { choice: 'again', label: 'Again', variant: 'danger' },
  { choice: 'hard', label: 'Hard', variant: 'yellow' },
  { choice: 'good', label: 'Good', variant: 'sky' },
  { choice: 'easy', label: 'Easy', variant: 'plain' },
];

const goneCodes = ['not_due', 'not_found'];

// One card. `onRated` is called when the choice is saved, with what is needed to undo it
// or with null if that is not possible. `onGone` is called when the card turned out to be
// rated or deleted somewhere else.
export function ReviewCard({ card, startWithAnswer = false, onRated, onGone }) {
  const queryClient = useQueryClient();
  const [answerShown, setAnswerShown] = useState(startWithAnswer);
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

  useCardKeys({
    answerShown,
    onShow: () => setAnswerShown(true),
    choices,
    onChoose: ({ choice }) => choose(choice),
  });

  return (
    <>
      <CardFace
        card={card}
        label={card.deckName}
        answerShown={answerShown}
        onShow={() => setAnswerShown(true)}
      />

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
