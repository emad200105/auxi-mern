import { useRef } from 'react';
import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { api } from '../../lib/api.js';
import { useForm } from '../../lib/useForm.js';
import { explainMissing } from '../../lib/missing.js';
import { useRefreshFlashcards } from './useFlashcards.js';

const empty = { front: '', back: '' };

// Adds a card to the deck, or changes `card` if there is one.
export function CardForm({ deckId, card, onSaved }) {
  const refresh = useRefreshFlashcards();
  const frontRef = useRef(null);
  const form = useForm({
    initialValues: card ? { front: card.front, back: card.back } : empty,
    send: async (body) => {
      if (card) {
        await api(`/cards/${card.id}`, { method: 'PATCH', body }).catch(explainMissing('card'));
        await refresh();
        return onSaved();
      }
      await api(`/decks/${deckId}/cards`, { method: 'POST', body }).catch(explainMissing('deck'));
      // Not waited for, so the form is ready for the next card right away.
      refresh();
      frontRef.current?.focus();
      return { values: empty, done: 'Card added.' };
    },
  });

  // Not while saving: what is typed then would mix with the card that is being saved.
  const sideProps = (name) => ({
    ...form.fieldProps(name),
    as: 'textarea',
    rows: 3,
    readOnly: form.busy,
  });

  function saveWithKeys(event) {
    // Enter alone starts a new line.
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.repeat) return;
    event.preventDefault();
    if (!form.busy) event.currentTarget.requestSubmit();
  }

  return (
    <form {...form.formProps} onKeyDown={saveWithKeys} className="flex flex-col gap-4">
      <Field {...sideProps('front')} ref={frontRef} label="Front" />
      <Field
        {...sideProps('back')}
        label="Back"
        // Of no use on a phone.
        hint={
          <span className="max-desk:hidden">
            Ctrl and Enter also saves the card. On a Mac, Cmd and Enter.
          </span>
        }
      />
      <FormResult result={form.result} />
      <Button type="submit" busy={form.busy}>
        {card ? 'Save card' : 'Add card'}
      </Button>
    </form>
  );
}
