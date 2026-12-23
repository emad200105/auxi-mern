import { useEffect } from 'react';

const choiceByKey = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' };

// Space shows the answer; after that 1 to 4 choose.
export function useReviewKeys({ answerShown, onShow, onChoose }) {
  useEffect(() => {
    function onKeyDown(event) {
      // A key that is held down repeats, which would rate card after card.
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      if (answerShown && choiceByKey[event.key]) onChoose(choiceByKey[event.key]);
      // On a button or link, Space already presses it.
      if (!answerShown && event.key === ' ' && !event.target.closest?.('a, button')) {
        event.preventDefault();
        onShow();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [answerShown, onShow, onChoose]);
}
