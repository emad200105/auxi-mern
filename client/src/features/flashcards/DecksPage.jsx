import { Link, useNavigate } from 'react-router';
import { ButtonLink } from '../../components/Button.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { Columns } from '../../layout/Columns.jsx';
import { counted } from '../../lib/counted.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { DeckForm } from './DeckForm.jsx';
import { useDecks } from './useFlashcards.js';

function DeckLink({ deck }) {
  return (
    <li className="flex">
      <Link
        to={`/flashcards/${deck.id}`}
        className="flex min-h-28 min-w-0 flex-1 flex-col justify-between gap-4 rounded-desk border-2 border-ink bg-white p-4 no-underline hover:bg-grey"
      >
        <span className="text-xl leading-tight font-bold wrap-anywhere">{deck.name}</span>{' '}
        <span className="flex flex-wrap items-center justify-between gap-2">
          {counted(deck.cardCount, 'card')}{' '}
          {deck.dueCount > 0 && (
            <span className="rounded-desk bg-yellow px-2.5 py-0.5 font-semibold">
              {deck.dueCount.toLocaleString('en')} due
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

export function DecksPage() {
  usePageTitle('Flashcards');
  const decks = useDecks();
  const navigate = useNavigate();
  const dueCount = (decks.data ?? []).reduce((total, deck) => total + deck.dueCount, 0);

  return (
    <>
      <header className="flex min-h-13 flex-wrap items-center justify-between gap-4">
        <PageHeading>Flashcards</PageHeading>
        {dueCount > 0 && (
          <ButtonLink variant="accent" to="/flashcards/review">
            Review {counted(dueCount, 'card')}
          </ButtonLink>
        )}
      </header>

      <Loaded query={decks} loading="Getting your decks">
        {(list) => {
          const form = (
            <Panel title={list.length > 0 ? 'New deck' : 'Make your first deck'}>
              {list.length === 0 && (
                <p>
                  A deck holds cards with a question on the front and the answer on the back.
                  Auxi shows each card again just before you would forget it.
                </p>
              )}
              <DeckForm onSaved={(deck) => navigate(`/flashcards/${deck.id}`)} />
            </Panel>
          );
          if (list.length === 0) return form;
          return (
            <Columns side={form}>
              <ul
                aria-label="Decks"
                className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4"
              >
                {list.map((deck) => (
                  <DeckLink key={deck.id} deck={deck} />
                ))}
              </ul>
            </Columns>
          );
        }}
      </Loaded>
    </>
  );
}
