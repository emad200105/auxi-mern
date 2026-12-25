import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { Button, ButtonLink } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { Columns } from '../../layout/Columns.jsx';
import { api } from '../../lib/api.js';
import { counted } from '../../lib/counted.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useRefresh } from '../../lib/useRefresh.js';
import { PersonLine } from './PersonLine.jsx';
import { useRefreshSocial } from './useRefreshSocial.js';
import { useNoteOf, useNotesOf, usePerson } from './usePeople.js';

const gone = 'This person cannot be found.';

function SharedNotes({ person }) {
  const mayRead = person.isFollowing || person.isSelf;
  const query = useNotesOf(person.id, mayRead);
  if (!mayRead) return <p>Follow {person.name} to read the notes they share.</p>;
  return (
    <>
      <Loaded query={query} loading="Getting the notes">
        {({ pages }) => {
          const notes = pages.flatMap((page) => page.notes);
          if (notes.length === 0) return <p>No shared notes yet.</p>;
          return (
            <ul aria-label="Shared notes" className="flex flex-col">
              {notes.map((note) => (
                <li key={note.id} className="border-t-2 border-ink py-1.5 first:border-t-0">
                  <Link
                    to={`/people/${person.id}/notes/${note.id}`}
                    className="flex min-h-11 min-w-0 flex-col justify-center gap-0.5 rounded-desk p-1.5 no-underline hover:bg-grey"
                  >
                    <span className="font-semibold wrap-anywhere">{note.title}</span>{' '}
                    <span className="line-clamp-2 wrap-anywhere">{note.excerpt}</span>
                  </Link>
                </li>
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

function Person({ person }) {
  const refresh = useRefresh('people');
  const refreshSocial = useRefreshSocial();
  const navigate = useNavigate();
  const [isBlocking, setIsBlocking] = useState(false);
  const follow = useMutation({
    mutationFn: async () => {
      await api(`/people/${person.id}/follow`, { method: person.isFollowing ? 'DELETE' : 'PUT' });
      await refresh();
    },
  });

  return (
    <>
      <section
        aria-label="Profile"
        className="flex flex-wrap items-center gap-5.5 rounded-desk border-2 border-ink bg-sky p-5.5"
      >
        <Avatar name={person.name} pictureUrl={person.pictureUrl} size={96} />
        <div className="flex min-w-0 flex-[1_1_14rem] flex-col gap-1.5">
          <PageHeading>{person.name}</PageHeading>
          {person.isDemoContact && <p>A made-up person in this demo</p>}
          <p>
            {counted(person.points, 'point')}, {counted(person.followerCount, 'follower')},{' '}
            following {person.followingCount.toLocaleString('en')}
          </p>
        </div>
        {!person.isSelf && (
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant={person.isFollowing ? 'plain' : 'primary'}
              busy={follow.isPending}
              onClick={() => follow.mutate()}
            >
              {person.isFollowing ? 'Unfollow' : 'Follow'}
            </Button>
            <ButtonLink variant="plain" to={`/chat/${person.id}`}>
              Message
            </ButtonLink>
            <Button variant="plain" onClick={() => setIsBlocking(true)}>
              Block
            </Button>
          </div>
        )}
      </section>
      {follow.error && <StatusMessage kind="error">{follow.error.message}</StatusMessage>}
      <Panel title={person.isSelf ? 'What your followers can read' : 'Shared notes'}>
        <SharedNotes person={person} />
      </Panel>
      {isBlocking && (
        <ConfirmDialog
          title={`Block ${person.name}?`}
          confirmLabel="Block"
          cancelLabel="Don't block"
          onConfirm={() => api(`/people/${person.id}/block`, { method: 'PUT' })}
          onConfirmed={() => {
            navigate('/people');
            refreshSocial();
          }}
          onClose={() => setIsBlocking(false)}
        >
          <p>
            You will not see each other anywhere in Auxi, and neither follows the other any more.
            You can end this in Settings.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

export function PersonPage() {
  const { personId } = useParams();
  const query = usePerson(personId);
  usePageTitle(query.data?.name ?? 'Person');
  return (
    <>
      <div className="-mb-4">
        <TextLink to="/people">All people</TextLink>
      </div>
      {query.error?.code === 'not_found' ? (
        <StatusMessage kind="empty">{gone}</StatusMessage>
      ) : (
        <Loaded query={query} loading="Getting the profile">
          {(person) => <Person key={person.id} person={person} />}
        </Loaded>
      )}
    </>
  );
}

// Who wrote the note, and what else they share.
function MoreBy({ personId, noteId }) {
  const person = usePerson(personId).data;
  const notes = useNotesOf(personId, true).data?.pages.flatMap((page) => page.notes) ?? [];
  const others = notes.filter(({ id }) => id !== noteId).slice(0, 5);
  if (!person) return null;
  return (
    <Panel title="Written by">
      <PersonLine person={person} />
      {others.length > 0 && (
        <>
          <h3 className="font-semibold">Also shared</h3>
          <ul className="flex flex-col">
            {others.map(({ id, title }) => (
              <li key={id}>
                <TextLink to={`/people/${personId}/notes/${id}`}>{title}</TextLink>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

export function SharedNotePage() {
  const { personId, noteId } = useParams();
  const query = useNoteOf(personId, noteId);
  usePageTitle(query.data?.title ?? 'Shared note');
  const isGone = ['not_found', 'not_following'].includes(query.error?.code);
  return (
    <>
      <div className="-mb-4">
        <TextLink to={`/people/${encodeURIComponent(personId)}`}>Back to the profile</TextLink>
      </div>
      {isGone ? (
        <StatusMessage kind="empty">This note is not shared with you.</StatusMessage>
      ) : (
        <Loaded query={query} loading="Getting the note">
          {(note) => (
            <Columns side={<MoreBy personId={personId} noteId={noteId} />}>
              <article className="flex flex-col gap-5 rounded-desk border-2 border-ink p-4 desk:p-7">
                <PageHeading>{note.title}</PageHeading>
                <p className="max-w-[75ch] text-lg leading-relaxed wrap-anywhere whitespace-pre-wrap">
                  {note.text}
                </p>
              </article>
            </Columns>
          )}
        </Loaded>
      )}
    </>
  );
}
