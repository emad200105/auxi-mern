import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { PictureInput } from '../../components/PictureInput.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { api } from '../../lib/api.js';
import { useFlash } from '../../lib/useFlash.js';
import { useForm } from '../../lib/useForm.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useRefresh } from '../../lib/useRefresh.js';
import { Columns } from '../../layout/Columns.jsx';
import { EventsPanel, RankingPanel } from '../home/HomePanels.jsx';
import { PostCard } from './PostCard.jsx';
import { usePosts } from './useFeed.js';

function NewPost() {
  const refresh = useRefresh('posts');
  const [chosen, setChosen] = useState(null);
  const form = useForm({
    initialValues: { text: '' },
    send: async ({ text }) => {
      const body = new FormData();
      body.append('text', text);
      if (chosen) body.append('picture', chosen.file);
      await api('/posts', { method: 'POST', body });
      setChosen(null);
      refresh();
      return { values: { text: '' }, done: 'Posted.' };
    },
  });
  return (
    <Panel title="New post">
      <form {...form.formProps} className="flex flex-col gap-4">
        <Field
          {...form.fieldProps('text')}
          label="What do you want to share?"
          as="textarea"
          rows={3}
          readOnly={form.busy}
        />
        <PictureInput
          chosen={chosen}
          onChoose={setChosen}
          onRemove={() => setChosen(null)}
          disabled={form.busy}
        />
        <FormResult result={form.result} />
        <Button type="submit" busy={form.busy}>
          Post
        </Button>
      </form>
    </Panel>
  );
}

export function FeedPage() {
  usePageTitle('Feed');
  const flash = useFlash();
  const query = usePosts();
  return (
    <>
      <PageHeading>Feed</PageHeading>
      {flash && <StatusMessage kind="success">{flash}</StatusMessage>}
      <Columns
        isExtra
        side={
          <>
            <RankingPanel />
            <EventsPanel />
          </>
        }
      >
        <NewPost />
        <Loaded query={query} loading="Getting the posts">
          {({ pages }) => {
            const posts = pages.flatMap((page) => page.posts);
            if (posts.length === 0) {
              return <StatusMessage kind="empty">Nobody has posted yet. Be the first.</StatusMessage>;
            }
            return posts.map((post) => <PostCard key={post.id} post={post} />);
          }}
        </Loaded>
        {query.hasNextPage && (
          <Button variant="plain" busy={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
            Show older posts
          </Button>
        )}
      </Columns>
    </>
  );
}
