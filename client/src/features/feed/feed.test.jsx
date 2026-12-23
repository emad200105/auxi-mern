import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { failure, fakeServer, offline, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';

const ann = { id: 'a1', name: 'Ann', pictureUrl: null, points: 3 };
const post = {
  id: 'p1',
  author: ann,
  text: 'Exam week!',
  pictureUrl: '/uploads/a.webp',
  createdAt: '2020-01-05T10:00:00.000Z',
  editedAt: null,
  commentCount: 2,
  isOwn: false,
};
const comment = {
  id: 'c1',
  author: ann,
  text: 'Good luck',
  createdAt: '2020-01-05T10:00:00.000Z',
  editedAt: null,
  isOwn: false,
  mayDelete: false,
};
const posts = (...list) => reply(200, { posts: list, hasMore: false });
const button = (name) => screen.getByRole('button', { name });
const heading = (name) => screen.findByRole('heading', { level: 1, name });
const inPage = (text) => screen.findByText(text, { selector: 'main *' });

async function open(address, title, answers) {
  const server = fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    'GET /api/posts': posts(post),
    'GET /api/posts/p1': reply(200, { post }),
    'GET /api/posts/p1/comments?skip=0': reply(200, { comments: [comment], count: 1 }),
    ...answers,
  });
  const app = renderApp(address);
  await heading(title);
  return { ...server, ...app };
}

test('posts show who, when, the text, the picture and the comments', async () => {
  await open('/feed', 'Feed');
  const card = within(await screen.findByRole('article', { name: 'Post by Ann' }));
  expect(card.getByText('Exam week!')).toBeInTheDocument();
  expect(card.getByText('Jan 5, 2020')).toBeInTheDocument();
  expect(card.getByRole('link', { name: '2 comments' })).toHaveAttribute('href', '/feed/p1');
  expect(card.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
  await userEvent.click(card.getByRole('button', { name: 'Show larger: Picture by Ann' }));
  expect(screen.getByRole('dialog', { name: 'Picture by Ann' })).toBeInTheDocument();
});

test('older posts are asked for after the last one', async () => {
  await open('/feed', 'Feed', {
    'GET /api/posts': reply(200, { posts: [post], hasMore: true }),
    'GET /api/posts?before=p1': posts({ ...post, id: 'p0', text: 'Older' }),
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Show older posts' }));
  expect(await screen.findByText('Older')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Show older posts' })).not.toBeInTheDocument();
});

test('a post with a picture clears the form; a failure keeps both', async () => {
  const { answers, requests } = await open('/feed', 'Feed', { 'POST /api/posts': offline });
  await userEvent.type(screen.getByLabelText('What do you want to share?'), 'Hi');
  const file = new File(['picture'], 'me.png', { type: 'image/png' });
  fireEvent.change(screen.getByLabelText('Picture file'), { target: { files: [file] } });
  await screen.findByAltText('The chosen picture');
  await userEvent.click(button('Post'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach Auxi.');
  expect(screen.getByAltText('The chosen picture')).toBeInTheDocument();

  answers['POST /api/posts'] = reply(201, { post });
  await userEvent.click(button('Post'));
  expect(await inPage('Posted.')).toBeInTheDocument();
  expect(screen.getByLabelText('What do you want to share?')).toHaveValue('');
  expect(screen.queryByAltText('The chosen picture')).not.toBeInTheDocument();
  const { body } = requests.findLast(({ method }) => method === 'POST');
  expect([body.get('text'), body.get('picture')]).toEqual(['Hi', file]);
});

test('an empty post says what is missing', async () => {
  const text = 'Write something or add a picture.';
  await open('/feed', 'Feed', { 'POST /api/posts': failure(400, 'empty_post', text, { text }) });
  await userEvent.click(button('Post'));
  expect(await screen.findByText(text)).toBeInTheDocument();
});

test('comments can be added', async () => {
  const { requests } = await open('/feed/p1', 'Post', { 'POST /api/posts/p1/comments': reply(201, { comment }) });
  expect(await screen.findByText('Good luck')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Your comment'), 'Thanks');
  await userEvent.click(button('Add comment'));
  expect(await inPage('Comment added.')).toBeInTheDocument();
  expect(requests.find(({ method }) => method === 'POST').body).toEqual({ text: 'Thanks' });
});

test('your own post can be changed, and deleting it leads back to the feed', async () => {
  const own = { ...post, isOwn: true };
  const { answers, address } = await open('/feed/p1', 'Post', {
    'GET /api/posts/p1': reply(200, { post: own }),
    'DELETE /api/posts/p1': reply(204),
  });
  answers['PATCH /api/posts/p1'] = ({ text }) => {
    answers['GET /api/posts/p1'] = reply(200, { post: { ...own, text, editedAt: post.createdAt } });
    return reply(200, { post: own });
  };
  await userEvent.click(await screen.findByRole('button', { name: 'Edit post' }));
  const dialog = within(screen.getByRole('dialog'));
  await userEvent.type(dialog.getByLabelText('Text'), '!!');
  await userEvent.click(dialog.getByRole('button', { name: 'Save post' }));
  expect(await screen.findByText('Exam week!!!')).toBeInTheDocument();
  expect(screen.getByText('Jan 5, 2020, changed')).toBeInTheDocument();

  await userEvent.click(button('Delete post'));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete post' }));
  await heading('Feed');
  expect(address()).toBe('/feed');
  expect(await inPage('Post deleted.')).toBeInTheDocument();
});

test('under your own post, comments of others can only be deleted', async () => {
  const { requests } = await open('/feed/p1', 'Post', {
    'GET /api/posts/p1/comments?skip=0': reply(200, { comments: [{ ...comment, mayDelete: true }], count: 1 }),
    'DELETE /api/comments/c1': reply(204),
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Delete comment' }));
  expect(screen.queryByRole('button', { name: 'Edit comment' })).not.toBeInTheDocument();
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete comment' }));
  await waitFor(() => expect(requests.some(({ method }) => method === 'DELETE')).toBe(true));
});
