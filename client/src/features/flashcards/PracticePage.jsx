import { useState } from 'react';
import { useParams } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { useFocusPage } from '../../layout/useFocusPage.js';
import { shuffled } from '../../lib/shuffled.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { CardFace } from './CardFace.jsx';
import { useCardKeys } from './useCardKeys.js';
import { useDeck } from './useFlashcards.js';

const choices = [
  { knew: false, label: "Didn't know it", variant: 'danger' },
  { knew: true, label: 'Knew it', variant: 'sky' },
];

function PracticeCard({ card, label, onChoose }) {
  const [answerShown, setAnswerShown] = useState(false);
  useCardKeys({ answerShown, onShow: () => setAnswerShown(true), choices, onChoose });

  return (
    <>
      <CardFace
        card={card}
        label={label}
        answerShown={answerShown}
        onShow={() => setAnswerShown(true)}
      />
      {answerShown && (
        <div role="group" aria-label="Did you know it?" className="grid grid-cols-2 gap-2">
          {choices.map((choice) => (
            <Button
              key={choice.label}
              variant={choice.variant}
              onClick={() => onChoose(choice)}
              className="w-full px-1"
            >
              {choice.label}
            </Button>
          ))}
        </div>
      )}
      <p className="text-sm text-muted max-desk:hidden">
        {answerShown ? 'Or press 1 or 2.' : 'Or press Space.'}
      </p>
    </>
  );
}

function scoreText(knownCount, count) {
  if (knownCount < count) return `You knew ${knownCount} of ${count}.`;
  return count === 1 ? 'You knew it.' : `You knew all ${count}.`;
}

function Score({ round, allCount, onPractice }) {
  useFocusPage();
  const { cards, missed } = round;

  return (
    <>
      <StatusMessage kind="success">
        {scoreText(cards.length - missed.length, cards.length)}
      </StatusMessage>
      <div className="flex flex-wrap gap-2.5">
        {missed.length > 0 && missed.length < allCount && (
          <Button onClick={() => onPractice('missed')}>Practice the {missed.length} you missed</Button>
        )}
        <Button variant="plain" onClick={() => onPractice('all')}>
          {allCount === 1 ? 'Practice again' : `Practice all ${allCount} again`}
        </Button>
      </div>
    </>
  );
}

const newRound = (cards) => ({ cards: shuffled(cards), index: 0, missed: [] });

function Practice({ deck, cards }) {
  // The cards as they were at the start, so a change elsewhere does not disturb a round.
  const [allCards, setAllCards] = useState(cards);
  const [round, setRound] = useState(() => newRound(allCards));
  // The deck was empty and has just got its first cards.
  if (allCards.length === 0 && cards.length > 0) {
    setAllCards(cards);
    setRound(newRound(cards));
  }
  if (allCards.length === 0) {
    return <StatusMessage kind="empty">This deck has no cards yet.</StatusMessage>;
  }
  const leftCount = round.cards.length - round.index;
  const card = round.cards[round.index];

  function choose({ knew }) {
    setRound(({ cards: list, index, missed }) => ({
      cards: list,
      index: index + 1,
      missed: knew ? missed : [...missed, list[index]],
    }));
  }

  return (
    <>
      <p>Practice doesn't change when cards come back.</p>
      {card ? (
        <>
          <p className="-mb-2 font-semibold">{`${leftCount.toLocaleString('en')} left`}</p>
          <PracticeCard key={card.id} card={card} label={deck.name} onChoose={choose} />
        </>
      ) : (
        <Score
          round={round}
          allCount={allCards.length}
          onPractice={(which) => setRound(newRound(which === 'all' ? allCards : round.missed))}
        />
      )}
    </>
  );
}

export function PracticePage() {
  usePageTitle('Practice');
  const { deckId } = useParams();
  const deck = useDeck(deckId);
  // A round that is already going on needs nothing more from the server.
  const isMissing = !deck.data && deck.error?.code === 'not_found';

  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-5.5">
      <div className="-mb-4">
        {isMissing ? (
          <TextLink to="/flashcards">All decks</TextLink>
        ) : (
          <TextLink to={`/flashcards/${encodeURIComponent(deckId)}`}>Back to the deck</TextLink>
        )}
      </div>
      <PageHeading>Practice</PageHeading>
      {isMissing ? (
        <StatusMessage kind="empty">This deck doesn't exist any more.</StatusMessage>
      ) : (
        <Loaded query={deck} loading="Getting your cards">
          {(data) => <Practice {...data} />}
        </Loaded>
      )}
    </div>
  );
}
