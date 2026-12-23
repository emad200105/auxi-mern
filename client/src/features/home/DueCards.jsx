import { ButtonLink } from '../../components/Button.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { counted } from '../../lib/counted.js';
import { dayText, todayIn } from '../../lib/days.js';
import { Flashcard } from '../flashcards/Flashcard.jsx';
import { useDecks, useFirstDueCard } from '../flashcards/useFlashcards.js';
import { EmptyDesk } from './EmptyDesk.jsx';

function Due({ decks, dueCount }) {
  // Only for the picture of the first card, so the page does without it if it fails.
  const firstCard = useFirstDueCard().data;
  const names = decks.filter((deck) => deck.dueCount > 0).map((deck) => deck.name);
  const [number, ...words] = counted(dueCount, 'card').split(' ');

  return (
    <section
      aria-labelledby="due-cards"
      className="flex flex-wrap items-center gap-7 rounded-desk border-2 border-ink bg-coral p-5.5 desk:p-7"
    >
      <div className="flex min-w-0 flex-[1_1_14rem] flex-col items-start gap-2">
        <h2 id="due-cards" className="text-[22px] leading-tight font-semibold">
          <span className="block text-7xl leading-none font-extrabold">{number}</span>{' '}
          {words.join(' ')} to review today
        </h2>
        <p className="mb-3 line-clamp-2 wrap-anywhere">{names.join(', ')}</p>
        <ButtonLink to="/flashcards/review">Start review</ButtonLink>
      </div>
      {firstCard && (
        <div className="min-w-0 flex-[1_1_16rem]">
          <Flashcard label={firstCard.deckName} className="min-h-47 -rotate-2">
            <p className="my-auto line-clamp-4 text-[21px] leading-tight font-semibold wrap-anywhere">
              {firstCard.front}
            </p>
          </Flashcard>
        </div>
      )}
    </section>
  );
}

function nextCardText(decks, timeZone) {
  // Days are texts that sort in the right order.
  const [nextDay] = decks.flatMap((deck) => deck.nextDueDay ?? []).sort();
  if (!nextDay) return 'Your decks have no cards yet.';
  // Nothing is due, so a card of today is one that was missed a moment ago.
  if (nextDay <= todayIn(timeZone)) return 'A card you missed comes back in a few minutes.';
  return `Your next card comes back on ${dayText(nextDay)}.`;
}

function NothingDue({ decks, timeZone }) {
  const isFirst = decks.length === 0;
  return (
    <section
      aria-labelledby="empty-desk"
      className="flex flex-wrap items-center gap-x-10 gap-y-7 rounded-desk border-2 border-ink bg-sky p-5.5 desk:p-7"
    >
      <div className="flex min-w-0 flex-[2_1_15rem] flex-col items-start gap-2">
        <h2 id="empty-desk" className="text-[28px] leading-tight font-bold">
          {isFirst ? 'Make your first deck' : 'Your desk is clear'}
        </h2>
        <p className="mb-3 max-w-[44ch]">
          {isFirst
            ? 'Write a question on one side of a card and the answer on the other. Auxi shows each card again just before you would forget it.'
            : nextCardText(decks, timeZone)}
        </p>
        <ButtonLink to="/flashcards">{isFirst ? 'Go to flashcards' : 'See your decks'}</ButtonLink>
      </div>
      <div className="flex flex-[1_1_12rem] justify-center">
        <EmptyDesk />
      </div>
    </section>
  );
}

export function DueCards({ timeZone }) {
  const query = useDecks();
  return (
    <Loaded query={query} loading="Getting your cards">
      {(decks) => {
        const dueCount = decks.reduce((total, deck) => total + deck.dueCount, 0);
        return dueCount > 0 ? (
          <Due decks={decks} dueCount={dueCount} />
        ) : (
          <NothingDue decks={decks} timeZone={timeZone} />
        );
      }}
    </Loaded>
  );
}
