import { useEffect } from 'react';

// By what the key types, or by its place: some keyboards type other digits there, such
// as Bengali ones.
function numberOf({ key, code }) {
  return Number(key) || Number(code?.replace('Digit', ''));
}

// Space shows the answer; after that 1 is the first choice, 2 the second and so on.
export function useCardKeys({ answerShown, onShow, choices, onChoose }) {
  useEffect(() => {
    function onKeyDown(event) {
      // A key that is held down repeats, which would rate card after card.
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      const choice = choices[numberOf(event) - 1];
      if (answerShown && choice) onChoose(choice);
      // On a button or link, Space already presses it.
      if (!answerShown && event.key === ' ' && !event.target.closest?.('a, button')) {
        event.preventDefault();
        onShow();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [answerShown, onShow, choices, onChoose]);
}
