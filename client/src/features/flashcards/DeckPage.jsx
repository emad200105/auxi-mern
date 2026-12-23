import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { Button, ButtonLink } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { api } from '../../lib/api.js';
import { counted } from '../../lib/counted.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { CardForm } from './CardForm.jsx';
import { CardList } from './CardList.jsx';
import { DeckForm } from './DeckForm.jsx';
import { ignoreMissing } from './missing.js';
import { useDeck, useRefreshFlashcards } from './useFlashcards.js';

function Deck({ deck, cards }) {
  const refresh = useRefreshFlashcards();
  const navigate = useNavigate();
  // Set by the page that adds many cards. Taken out of the browser's history at once, so
  // it is not said again after Back or a reload.
  const { pathname, state } = useLocation();
  const [addedCount] = useState(state?.addedCount);
  useEffect(() => {
    if (state) navigate(pathname, { replace: true, state: null });
  }, [state, pathname, navigate]);
  // Which dialog is open: 'rename', 'delete' or none.
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const dueCount = cards.filter((card) => card.isDue).length;

  function leave() {
    navigate('/flashcards');
    refresh();
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <PageHeading>{deck.name}</PageHeading>
        <div className="flex flex-wrap gap-2.5">
          {dueCount > 0 && (
            <ButtonLink variant="accent" to={`/flashcards/${deck.id}/review`}>
              Review {counted(dueCount, 'card')}
            </ButtonLink>
          )}
          {cards.length > 0 && (
            <ButtonLink variant="plain" to={`/flashcards/${deck.id}/practice`}>
              Practice
            </ButtonLink>
          )}
          <Button variant="plain" onClick={() => setOpen('rename')}>
            Rename
          </Button>
          <Button variant="plain" onClick={() => setOpen('delete')}>
            Delete deck
          </Button>
        </div>
      </header>

      {addedCount !== undefined && (
        <StatusMessage kind="success">
          {addedCount > 0
            ? `${counted(addedCount, 'card')} added.`
            : 'All of these cards were already in this deck.'}
        </StatusMessage>
      )}

      <div className="flex flex-wrap items-start gap-5.5">
        <div className="min-w-0 flex-[1_1_20rem]">
          <Panel title="Add a card">
            <CardForm deckId={deck.id} />
            <TextLink to={`/flashcards/${deck.id}/add`}>Add many at once</TextLink>
          </Panel>
        </div>
        <div className="min-w-0 flex-[2_1_24rem]">
          <Panel title={counted(cards.length, 'card')}>
            <CardList cards={cards} />
          </Panel>
        </div>
      </div>

      {open === 'rename' && (
        <Dialog open title="Rename deck" onClose={close}>
          <DeckForm deck={deck} onSaved={close} />
        </Dialog>
      )}
      {open === 'delete' && (
        <ConfirmDialog
          title="Delete this deck?"
          confirmLabel="Delete deck"
          cancelLabel="Keep deck"
          onConfirm={() => api(`/decks/${deck.id}`, { method: 'DELETE' }).catch(ignoreMissing)}
          onConfirmed={leave}
          onClose={close}
        >
          <p>
            {cards.length > 0
              ? `This deletes the deck and its ${counted(cards.length, 'card')}. It can't be undone.`
              : "This deck is empty. Deleting it can't be undone."}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

export function DeckPage() {
  const { deckId } = useParams();
  const deck = useDeck(deckId);
  const isMissing = deck.error?.code === 'not_found';
  usePageTitle(deck.data?.deck.name ?? 'Deck');

  return (
    <>
      <div className="-mb-4">
        <TextLink to="/flashcards">All decks</TextLink>
      </div>
      {isMissing ? (
        <StatusMessage kind="empty">This deck doesn't exist any more.</StatusMessage>
      ) : (
        <Loaded query={deck} loading="Getting your cards">
          {(data) => <Deck {...data} />}
        </Loaded>
      )}
    </>
  );
}
