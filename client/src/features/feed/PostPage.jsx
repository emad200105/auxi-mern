import { useNavigate, useParams } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { Columns } from '../../layout/Columns.jsx';
import { api } from '../../lib/api.js';
import { explainMissing } from '../../lib/missing.js';
import { useForm } from '../../lib/useForm.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useRefresh } from '../../lib/useRefresh.js';
import { PostCard } from './PostCard.jsx';
import { useComments, usePost } from './useFeed.js';
import { Byline, ChangeButtons } from './Written.jsx';

function CommentForm({ postId }) {
  const refresh = useRefresh('posts');
  const form = useForm({
    initialValues: { text: '' },
    send: async (body) => {
      await api(`/posts/${postId}/comments`, { method: 'POST', body }).catch(explainMissing('post'));
      refresh();
      return { values: { text: '' }, done: 'Comment added.' };
    },
  });
  return (
    <form {...form.formProps} className="flex flex-col gap-4">
      <Field
        {...form.fieldProps('text')}
        label="Your comment"
        as="textarea"
        rows={2}
        readOnly={form.busy}
      />
      <FormResult result={form.result} />
      <Button type="submit" busy={form.busy}>
        Add comment
      </Button>
    </form>
  );
}

function Comments({ postId }) {
  const query = useComments(postId);
  return (
    <>
      <Loaded query={query} loading="Getting the comments">
        {({ pages }) => {
          const comments = pages.flatMap((page) => page.comments);
          if (comments.length === 0) return <p>No comments yet.</p>;
          return (
            <ul aria-label="Comments" className="flex flex-col">
              {comments.map((comment) => (
                <li
                  key={comment.id}
                  className="flex flex-col gap-2 border-t-2 border-ink py-3 first:border-t-0"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Byline item={comment} />
                    <ChangeButtons
                      what="comment"
                      address={`/comments/${comment.id}`}
                      item={comment}
                      mayChange={comment.isOwn}
                      mayDelete={comment.mayDelete}
                    />
                  </div>
                  <p className="wrap-anywhere whitespace-pre-wrap">{comment.text}</p>
                </li>
              ))}
            </ul>
          );
        }}
      </Loaded>
      {query.hasNextPage && (
        <Button variant="plain" busy={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
          Show more comments
        </Button>
      )}
    </>
  );
}

export function PostPage() {
  usePageTitle('Post');
  const { postId } = useParams();
  const query = usePost(postId);
  const navigate = useNavigate();
  const refresh = useRefresh('posts');

  return (
    <>
      <div className="-mb-4">
        <TextLink to="/feed">All posts</TextLink>
      </div>
      <PageHeading>Post</PageHeading>
      {query.error?.code === 'not_found' ? (
        <StatusMessage kind="empty">This post doesn't exist any more.</StatusMessage>
      ) : (
        <Loaded query={query} loading="Getting the post">
          {(post) => (
            <Columns
              side={
                <Panel title="Comments">
                  <Comments postId={post.id} />
                  <CommentForm postId={post.id} />
                </Panel>
              }
            >
              <PostCard
                post={post}
                isOpen
                onDeleted={() => {
                  navigate('/feed', { state: { flash: 'Post deleted.' } });
                  refresh();
                }}
              />
            </Columns>
          )}
        </Loaded>
      )}
    </>
  );
}
