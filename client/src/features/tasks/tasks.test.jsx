import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { fakeServer, offline, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';

const essay = { id: 't1', title: 'Essay', dueDay: '2020-01-05', urgent: true, important: true, done: false };
const group = (name) => within(screen.getByRole('region', { name }));
const dialog = () => within(screen.getByRole('dialog'));
const button = (name) => screen.getByRole('button', { name });

// A server that keeps the tasks, so that every change shows.
async function openTasks(start = [essay], answers) {
  let tasks = start;
  const change = (body) => {
    tasks = tasks.map((task) => (task.id === 't1' ? { ...task, ...body } : task));
    return reply(200, { task: tasks[0] });
  };
  const server = fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    'GET /api/tasks': () => reply(200, { tasks }),
    'PATCH /api/tasks/t1': change,
    'DELETE /api/tasks/t1': () => {
      tasks = [];
      return reply(204);
    },
    'POST /api/tasks': (body) => {
      tasks = [...tasks, { ...body, id: 't2', done: false }];
      return reply(201, { task: tasks.at(-1) });
    },
    ...answers,
  });
  renderApp('/tasks');
  await screen.findByRole('region', { name: /Do first/ });
  return server;
}

test('each task is in its group, with what is late named as such', async () => {
  await openTasks([essay, { ...essay, id: 't2', title: 'Tidy up', dueDay: null, urgent: false, important: false }]);
  expect(group(/Do first/).getByText('Essay')).toBeInTheDocument();
  expect(group(/Do first/).getByText('Overdue since Jan 5, 2020')).toBeInTheDocument();
  expect(group(/Maybe later/).getByText('Tidy up')).toBeInTheDocument();
  expect(group(/Plan/).getByText('Nothing here.')).toBeInTheDocument();
});

test('ticking off moves it to the finished ones, and back', async () => {
  await openTasks();
  await userEvent.click(screen.getByRole('checkbox', { name: 'Essay' }));
  await screen.findByText('Finished (1)');
  expect(group(/Do first/).queryByText('Essay')).not.toBeInTheDocument();
  await userEvent.click(screen.getByText('Finished (1)'));
  await userEvent.click(screen.getByRole('checkbox', { name: 'Essay' }));
  await waitFor(() => expect(group(/Do first/).getByText('Essay')).toBeInTheDocument());
});

test('ticking shows at once, and goes back with a message if it fails', async () => {
  let answer;
  await openTasks([essay], { 'PATCH /api/tasks/t1': () => new Promise((resolve) => (answer = resolve)) });
  const box = screen.getByRole('checkbox', { name: 'Essay' });
  await userEvent.click(box);
  expect(box).toBeChecked();
  await act(async () => answer(offline));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach Auxi.');
  expect(box).not.toBeChecked();
});

test('a new task can do without a day', async () => {
  const { requests } = await openTasks();
  await userEvent.click(button('New task'));
  await userEvent.type(dialog().getByLabelText('Task'), 'Read chapter 4');
  await userEvent.selectOptions(dialog().getByLabelText('Group'), 'plan');
  await userEvent.click(dialog().getByRole('button', { name: 'Add task' }));
  await waitFor(() => expect(group(/^Plan/).getByText('Read chapter 4')).toBeInTheDocument());
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(requests.find(({ method }) => method === 'POST').body).toEqual({
    title: 'Read chapter 4',
    dueDay: null,
    urgent: false,
    important: true,
  });
});

test('changing the group moves it, and deleting asks first', async () => {
  await openTasks();
  await userEvent.click(button('Change Essay'));
  await userEvent.selectOptions(dialog().getByLabelText('Group'), 'later');
  await userEvent.click(dialog().getByRole('button', { name: 'Save task' }));
  await waitFor(() => expect(group(/Maybe later/).getByText('Essay')).toBeInTheDocument());

  await userEvent.click(button('Change Essay'));
  await userEvent.click(dialog().getByRole('button', { name: 'Delete task' }));
  await userEvent.click(dialog().getByRole('button', { name: 'Delete task' }));
  await waitFor(() => expect(screen.queryByText('Essay')).not.toBeInTheDocument());
});

test('the focus stays near a task that was ticked off or deleted', async () => {
  await openTasks([essay, { ...essay, id: 't2', title: 'Report' }]);
  await userEvent.click(screen.getByRole('checkbox', { name: 'Essay' }));
  await screen.findByText('Finished (1)');
  await waitFor(() => expect(screen.getByRole('region', { name: /Do first/ })).toContainElement(document.activeElement));
  expect(document.body).not.toHaveFocus();
});

test('the name of the app in the menu leads to Home', async () => {
  await openTasks();
  await userEvent.click(screen.getByRole('link', { name: 'Auxi' }));
  expect(await screen.findByRole('heading', { name: 'Hello, Sam' })).toBeInTheDocument();
});
