import { Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button, ButtonLink } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { useFlash } from '../../lib/useFlash.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useSettled } from '../../lib/useSettled.js';
import { useNotes } from './useNotes.js';

function NoteLink({ note }) {
  return (
    <li className="flex">
      <Link
        to={`/notes/${note.id}`}
        className="flex min-h-36 min-w-0 flex-1 flex-col gap-2 rounded-desk border-2 border-ink p-4 no-underline hover:bg-grey"
      >
        <span className="text-xl leading-tight font-bold wrap-anywhere">{note.title}</span>{' '}
        <span className="line-clamp-3 wrap-anywhere">{note.excerpt}</span>{' '}
        {note.shared && (
          <span className="mt-auto flex w-fit items-center gap-1.5 rounded-desk bg-sky px-2.5 py-0.5 text-sm font-semibold">
            <Users aria-hidden="true" size={16} />
            Shared
          </span>
        )}
      </Link>
    </li>
  );
}

export function NotesPage() {
  usePageTitle('Notes');
  const flash = useFlash();
  const [typed, setTyped] = useState('');
  const search = useSettled(typed.trim());
  const query = useNotes(search);

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <PageHeading>Notes</PageHeading>
        <ButtonLink to="/notes/new">New note</ButtonLink>
      </header>
      {flash && <StatusMessage kind="success">{flash}</StatusMessage>}
      <div className="max-w-120">
        <Field
          label="Search"
          name="search"
          type="search"
          autoComplete="off"
          maxLength={100}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </div>
      <Loaded query={query} loading="Getting your notes">
        {({ pages }) => {
          const list = pages.flatMap((page) => page.notes);
          if (list.length === 0) {
            return (
              <StatusMessage kind="empty">
                {search
                  ? 'No note has these words.'
                  : 'No notes yet. What you write here is private unless you share it.'}
              </StatusMessage>
            );
          }
          return (
            <ul
              aria-label="Notes"
              className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4"
            >
              {list.map((note) => (
                <NoteLink key={note.id} note={note} />
              ))}
            </ul>
          );
        }}
      </Loaded>
      {query.hasNextPage && (
        <Button variant="plain" busy={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
          Show more notes
        </Button>
      )}
    </>
  );
}
