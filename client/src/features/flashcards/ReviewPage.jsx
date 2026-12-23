import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { PageHeading } from '../../components/PageHeading.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { useFocusPage } from '../../layout/useFocusPage.js';
import { counted } from '../../lib/counted.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { ReviewCard } from './ReviewCard.jsx';
import { UndoBar } from './UndoBar.jsx';
import { useReviews } from './useFlashcards.js';

function NothingLeft({ reviewedCount, againInSeconds, onAgain }) {
  // Gets the missed cards once the first of them is due.
  useEffect(() => {
    if (againInSeconds === null) return;
    const timer = setTimeout(onAgain, againInSeconds * 1000);
    return () => clearTimeout(timer);
  }, [againInSeconds, onAgain]);

  useFocusPage();

  const minutes = againInSeconds !== null && counted(Math.ceil(againInSeconds / 60), 'minute');
  const text = [
    reviewedCount > 0
      ? `Done for now. You reviewed ${counted(reviewedCount, 'card')}.`
      : 'Nothing is due right now.',
    minutes && `Missed cards come back in about ${minutes}. They appear here by themselves.`,
  ];
  return (
    <StatusMessage kind={reviewedCount > 0 ? 'success' : 'empty'}>
      {text.filter(Boolean).join(' ')}
    </StatusMessage>
  );
}

export function ReviewPage() {
  usePageTitle('Review');
  const { deckId } = useParams();
  const reviews = useReviews(deckId);
  const [reviewedCount, setReviewedCount] = useState(0);
  // The last rating, as long as it can be undone.
  const [lastRating, setLastRating] = useState(null);
  const [undoneId, setUndoneId] = useState(null);
  // Goes up whenever another card comes to the front.
  const [turn, setTurn] = useState(0);
  const { cards, dueCount, againInSeconds } = reviews.data ?? { cards: [] };

  // A missed card can be back by itself, and is then simply rated again.
  const canUndo = lastRating && cards.every((card) => card.id !== lastRating.card.id);

  function goOn() {
    setTurn((number) => number + 1);
    setUndoneId(null);
    reviews.drop();
  }

  function putBack(card) {
    setTurn((number) => number + 1);
    // First, because the card looks at it when it appears.
    setUndoneId(card.id);
    setReviewedCount((count) => count - 1);
    setLastRating(null);
    return reviews.putBack(card);
  }

  function content() {
    if (cards.length > 0) {
      return (
        <ReviewCard
          // The id alone is not enough, because the same card can come twice in a row.
          key={`${turn} ${cards[0].id}`}
          card={cards[0]}
          startWithAnswer={cards[0].id === undoneId}
          onRated={(rating) => {
            setReviewedCount((count) => count + 1);
            setLastRating(rating);
            goOn();
          }}
          onGone={goOn}
        />
      );
    }
    if (reviews.isFetching) return <StatusMessage kind="loading">Getting your cards</StatusMessage>;
    if (reviews.error?.code === 'not_found') {
      return <StatusMessage kind="empty">This deck doesn't exist any more.</StatusMessage>;
    }
    if (reviews.error) {
      return (
        <StatusMessage kind="error" onRetry={reviews.refetch}>
          {reviews.error.message}
        </StatusMessage>
      );
    }
    return (
      <NothingLeft
        reviewedCount={reviewedCount}
        againInSeconds={againInSeconds}
        onAgain={reviews.refetch}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-5.5">
      <div className="-mb-4">
        {deckId && reviews.error?.code !== 'not_found' ? (
          <TextLink to={`/flashcards/${encodeURIComponent(deckId)}`}>Back to the deck</TextLink>
        ) : (
          <TextLink to="/flashcards">All decks</TextLink>
        )}
      </div>
      <PageHeading>Review</PageHeading>
      {/* Always as high as the Undo button, so the card does not move when that comes and
          goes. Above the card, so that the second tap of a double tap can hit neither a
          choice nor Undo by accident. */}
      <div className="-my-2 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
        {cards.length > 0 && (
          <p className="font-semibold">{`${dueCount.toLocaleString('en')} left`}</p>
        )}
        {canUndo && (
          <UndoBar key={lastRating.ratingId} rating={lastRating} onUndone={putBack} />
        )}
      </div>
      {content()}
    </div>
  );
}
