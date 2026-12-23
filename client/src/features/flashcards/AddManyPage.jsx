import { useDeferredValue, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { api } from '../../lib/api.js';
import { counted } from '../../lib/counted.js';
import { useForm } from '../../lib/useForm.js';
import { useIsOpen } from '../../lib/useIsOpen.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { explainMissing } from '../../lib/missing.js';
import { readCards } from './readCards.js';
import { useDeck, useRefreshFlashcards } from './useFlashcards.js';

const shownCount = 20;

// The first items of a list that can be long, and how many more there are.
function ListStart({ label, items, children }) {
  return (
    <>
      <ul aria-label={label} className="flex flex-col">
        {items.slice(0, shownCount).map(children)}
      </ul>
      {items.length > shownCount && <p>{`And ${items.length - shownCount} more.`}</p>}
    </>
  );
}

function Preview({ cards, skippedCount, problems }) {
  return (
    <Panel title="Preview">
      {problems.length > 0 && (
        <div className="flex flex-col gap-2 rounded-desk border-2 border-ink bg-coral/15 p-4">
          <p className="font-semibold">Fix this first</p>
          <ListStart label="Problems" items={problems}>
            {({ line, message }) => (
              <li key={line ?? message}>{line ? `Line ${line}: ${message}` : message}</li>
            )}
          </ListStart>
        </div>
      )}
      {skippedCount > 0 && (
        <p>
          {`${counted(skippedCount, 'card')} ${skippedCount === 1 ? 'is' : 'are'} already there and will be skipped.`}
        </p>
      )}
      {cards.length > 0 && (
        <ListStart label="Preview" items={cards}>
          {({ front, back }, index) => (
            <li
              key={index}
              className="grid gap-x-4 border-t-2 border-ink py-2.5 wrap-anywhere first:border-t-0 desk:grid-cols-2"
            >
              <span className="min-w-0 font-semibold">{front}</span>
              <span className="min-w-0">{back}</span>
            </li>
          )}
        </ListStart>
      )}
      {cards.length + skippedCount + problems.length === 0 && (
        <p>Your cards appear here before anything is saved.</p>
      )}
    </Panel>
  );
}

function AddMany({ deck, existingCards, onFailed }) {
  const refresh = useRefreshFlashcards();
  const navigate = useNavigate();
  const isOpen = useIsOpen();
  const textRef = useRef(null);

  const form = useForm({
    initialValues: { text: '' },
    send: async ({ text }) => {
      const { cards } = readCards(text, existingCards);
      try {
        const { addedCount } = await api(`/decks/${deck.id}/cards/many`, {
          method: 'POST',
          body: { cards },
        }).catch(explainMissing('deck'));
        refresh();
        const flash =
          addedCount > 0
            ? `${counted(addedCount, 'card')} added.`
            : 'All of these cards were already in this deck.';
        if (isOpen()) navigate(`/flashcards/${deck.id}`, { state: { flash } });
      } catch (error) {
        // Perhaps the cards did arrive and only the answer got lost. The preview then
        // shows that they will be skipped, as the server does too.
        await onFailed();
        // The button can be switched off by that, which would lose the focus.
        textRef.current?.focus();
        throw error;
      }
    },
  });

  // A long text takes a moment to read, which should not slow down the typing.
  const text = useDeferredValue(form.values.text);
  const { cards, skippedCount, problems } = useMemo(
    () => readCards(text, existingCards),
    [text, existingCards],
  );
  const isReady = cards.length > 0 && problems.length === 0 && text === form.values.text;

  return (
    <form {...form.formProps} className="flex flex-wrap items-start gap-5.5">
      <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-4">
        <Field
          {...form.fieldProps('text')}
          ref={textRef}
          label="Cards, one per line"
          as="textarea"
          rows={12}
          wrap="off"
          readOnly={form.busy}
          placeholder={'409 | Conflict\n404 | Not found'}
          hint='The front, then " | ", then the back. Two columns from a spreadsheet work too.'
        />
        <FormResult result={form.result} />
        <Button type="submit" busy={form.busy} disabled={!isReady && !form.busy}>
          {cards.length > 0 ? `Add ${counted(cards.length, 'card')}` : 'Add cards'}
        </Button>
      </div>
      <div className="min-w-0 flex-[1_1_24rem]">
        <Preview cards={cards} skippedCount={skippedCount} problems={problems} />
      </div>
    </form>
  );
}

export function AddManyPage() {
  usePageTitle('Add many cards');
  const { deckId } = useParams();
  const deck = useDeck(deckId);
  // With a deck on screen the form stays, so that typed text is never lost.
  const isMissing = !deck.data && deck.error?.code === 'not_found';

  return (
    <>
      <div className="-mb-4">
        {isMissing ? (
          <TextLink to="/flashcards">All decks</TextLink>
        ) : (
          <TextLink to={`/flashcards/${encodeURIComponent(deckId)}`}>Back to the deck</TextLink>
        )}
      </div>
      <PageHeading>Add many cards</PageHeading>
      {isMissing ? (
        <StatusMessage kind="empty">This deck doesn't exist any more.</StatusMessage>
      ) : (
        <Loaded query={deck} loading="Getting your deck">
          {(data) => (
            <AddMany deck={data.deck} existingCards={data.cards} onFailed={deck.refetch} />
          )}
        </Loaded>
      )}
    </>
  );
}
