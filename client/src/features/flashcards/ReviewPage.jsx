import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { PageHeading } from '../../components/PageHeading.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { counted } from '../../lib/counted.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { ReviewCard } from './ReviewCard.jsx';
import { useReviews } from './useFlashcards.js';

function NothingLeft({ reviewedCount, againInSeconds, onAgain }) {
  // Gets the missed cards once the first of them is due.
  useEffect(() => {
    if (againInSeconds === null) return;
    const timer = setTimeout(onAgain, againInSeconds * 1000);
    return () => clearTimeout(timer);
  }, [againInSeconds, onAgain]);

  return (
    <>
      {reviewedCount > 0 ? (
        <StatusMessage kind="success">
          {`Done for now. You reviewed ${counted(reviewedCount, 'card')}.`}
        </StatusMessage>
      ) : (
        <StatusMessage kind="empty">Nothing is due right now.</StatusMessage>
      )}
      {againInSeconds !== null && (
        <p>
          {`Missed cards come back in about ${counted(Math.ceil(againInSeconds / 60), 'minute')}. They appear here by themselves.`}
        </p>
      )}
    </>
  );
}

export function ReviewPage() {
  usePageTitle('Review');
  const { deckId } = useParams();
  const reviews = useReviews(deckId);
  const [reviewedCount, setReviewedCount] = useState(0);
  const { cards, dueCount, againInSeconds } = reviews.data ?? { cards: [] };

  function content() {
    if (cards.length > 0) {
      return (
        <ReviewCard
          key={cards[0].id}
          card={cards[0]}
          onRated={() => {
            setReviewedCount((count) => count + 1);
            reviews.drop();
          }}
          onGone={reviews.drop}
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
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <PageHeading>Review</PageHeading>
        {cards.length > 0 && <p className="font-semibold">{`${dueCount.toLocaleString('en')} left`}</p>}
      </header>
      {content()}
    </div>
  );
}
