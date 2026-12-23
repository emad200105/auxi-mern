import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { api } from '../../lib/api.js';
import { useIsOpen } from '../../lib/useIsOpen.js';
import { useForm } from '../../lib/useForm.js';
import { explainMissing } from '../../lib/missing.js';
import { useRefreshFlashcards } from './useFlashcards.js';

// Makes a new deck, or renames `deck` if there is one.
export function DeckForm({ deck, onSaved }) {
  const refresh = useRefreshFlashcards();
  const isOpen = useIsOpen();
  const form = useForm({
    initialValues: { name: deck?.name ?? '' },
    send: async (body) => {
      const { deck: saved } = deck
        ? await api(`/decks/${deck.id}`, { method: 'PATCH', body }).catch(explainMissing('deck'))
        : await api('/decks', { method: 'POST', body });
      await refresh();
      // The person may have gone somewhere else meanwhile.
      if (isOpen()) onSaved(saved);
    },
  });

  return (
    <form {...form.formProps} className="flex flex-col gap-4">
      <Field
        {...form.fieldProps('name')}
        label="Deck name"
        hint={deck ? undefined : 'For example a course or a chapter.'}
        autoComplete="off"
      />
      <FormResult result={form.result} />
      <Button type="submit" busy={form.busy}>
        {deck ? 'Save name' : 'Make deck'}
      </Button>
    </form>
  );
}
