import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { Checkbox } from '../../components/Checkbox.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { api } from '../../lib/api.js';
import { explainMissing, ignoreMissing } from '../../lib/missing.js';
import { useDraft } from '../../lib/useDraft.js';
import { useFlash } from '../../lib/useFlash.js';
import { useForm } from '../../lib/useForm.js';
import { useIsOpen } from '../../lib/useIsOpen.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useNote, useRefreshNotes } from './useNotes.js';

const empty = { title: '', text: '', shared: false };
const fields = Object.keys(empty);

// Writes a new note, or changes `note` if there is one.
function NoteForm({ note }) {
  const flash = useFlash();
  const refresh = useRefreshNotes();
  const navigate = useNavigate();
  const isOpen = useIsOpen();
  const { draft, keep } = useDraft(`note ${note?.id ?? 'new'}`);
  const [saved, setSaved] = useState(() => note ?? empty);

  const form = useForm({
    initialValues: draft ?? { title: saved.title, text: saved.text, shared: saved.shared },
    send: async (body) => {
      if (note) {
        const { note: changed } = await api(`/notes/${note.id}`, { method: 'PATCH', body }).catch(
          explainMissing('note'),
        );
        setSaved(changed);
        refresh();
        const { title, text, shared } = changed;
        return { values: { title, text, shared }, done: 'Note saved.' };
      }
      const { note: added } = await api('/notes', { method: 'POST', body });
      keep(null);
      refresh();
      if (isOpen()) {
        navigate(`/notes/${added.id}`, { replace: true, state: { flash: 'Note saved.' } });
      }
    },
  });

  const isChanged = fields.some((field) => form.values[field] !== saved[field]);
  useEffect(() => keep(isChanged ? form.values : null));

  return (
    <form {...form.formProps} className="flex max-w-200 flex-col gap-5">
      {draft && isChanged && (
        <StatusMessage kind="notice">Your unsaved changes are back.</StatusMessage>
      )}
      {flash && !isChanged && !form.result && (
        <StatusMessage kind="success">{flash}</StatusMessage>
      )}
      <Field {...form.fieldProps('title')} label="Title" autoComplete="off" readOnly={form.busy} />
      <Field
        {...form.fieldProps('text')}
        label="Note"
        as="textarea"
        rows={16}
        readOnly={form.busy}
      />
      <Checkbox
        {...form.checkProps('shared')}
        disabled={form.busy}
        label="Share with followers"
        hint="Anyone can follow you, so treat a shared note as public."
      />
      <FormResult result={form.result} />
      <Button type="submit" busy={form.busy}>
        Save note
      </Button>
    </form>
  );
}

export function NewNotePage() {
  usePageTitle('New note');
  return (
    <>
      <div className="-mb-4">
        <TextLink to="/notes">All notes</TextLink>
      </div>
      <PageHeading>New note</PageHeading>
      <NoteForm />
    </>
  );
}

function OpenNote({ note }) {
  const refresh = useRefreshNotes();
  const navigate = useNavigate();
  const [isAsking, setIsAsking] = useState(false);

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <PageHeading>{note.title}</PageHeading>
        <Button variant="plain" onClick={() => setIsAsking(true)}>
          Delete note
        </Button>
      </header>
      <NoteForm note={note} />
      {isAsking && (
        <ConfirmDialog
          title="Delete this note?"
          confirmLabel="Delete note"
          cancelLabel="Keep note"
          onConfirm={() => api(`/notes/${note.id}`, { method: 'DELETE' }).catch(ignoreMissing)}
          onConfirmed={() => {
            navigate('/notes', { state: { flash: 'Note deleted.' } });
            refresh();
          }}
          onClose={() => setIsAsking(false)}
        >
          <p>It can't be brought back.</p>
        </ConfirmDialog>
      )}
    </>
  );
}

export function NotePage() {
  const { noteId } = useParams();
  const note = useNote(noteId);
  usePageTitle(note.data?.title ?? 'Note');
  // A note on screen stays, so that typed text is never lost.
  const isMissing = !note.data && note.error?.code === 'not_found';

  return (
    <>
      <div className="-mb-4">
        <TextLink to="/notes">All notes</TextLink>
      </div>
      {isMissing ? (
        <StatusMessage kind="empty">This note doesn't exist any more.</StatusMessage>
      ) : (
        <Loaded query={note} loading="Getting your note">
          {(data) => <OpenNote key={data.id} note={data} />}
        </Loaded>
      )}
    </>
  );
}
