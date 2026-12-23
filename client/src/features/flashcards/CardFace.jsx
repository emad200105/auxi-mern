import { useEffect, useRef } from 'react';
import { Button } from '../../components/Button.jsx';
import { Flashcard } from './Flashcard.jsx';

// Focused by the page, so that a screen reader reads it out; it is not a control.
const readOut = 'wrap-anywhere whitespace-pre-wrap outline-none focus-visible:shadow-none';

// The question, and the answer once it is asked for. Used by reviews and by practice.
export function CardFace({ card, label, answerShown, onShow }) {
  const questionRef = useRef(null);
  const answerRef = useRef(null);

  useEffect(() => questionRef.current.focus(), []);
  useEffect(() => {
    if (answerShown) answerRef.current.focus();
  }, [answerShown]);

  return (
    <Flashcard label={label} className="min-h-56 desk:p-7">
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
        <Button className="mt-auto w-full" onClick={onShow}>
          Show answer
        </Button>
      )}
    </Flashcard>
  );
}
