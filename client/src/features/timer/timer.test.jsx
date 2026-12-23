import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { failure, fakeServer, offline, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';
import { clockText } from './useTimer.js';

const minute = 60_000;
const running = (remainingMs) => reply(200, { timer: { minutes: 25, isRunning: true, remainingMs } });
const paused = reply(200, { timer: { minutes: 25, isRunning: false, remainingMs: 10 * minute } });
const none = reply(200, { timer: null });
const button = (name) => screen.getByRole('button', { name });
const notice = (text) => screen.findByText(text, { selector: '.bg-yellow *' });

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

async function openTimer(answers, address = '/timer') {
  const server = fakeServer({ 'GET /api/account': reply(200, { account: sam }), ...answers });
  renderApp(address);
  await screen.findByRole('timer');
  return server;
}
const go = (milliseconds) => act(() => vi.advanceTimersByTimeAsync(milliseconds));

test.each([
  [25 * minute, '25:00'],
  [25 * minute - 1, '25:00'],
  [61_000, '01:01'],
  [1, '00:01'],
  [0, '00:00'],
])('%i milliseconds are %s', (milliseconds, text) => {
  expect(clockText(milliseconds)).toBe(text);
});

test('counts down from what the server says is left', async () => {
  await openTimer({ 'GET /api/timer': running(10 * minute) });
  expect(screen.getByRole('timer')).toHaveTextContent(/^(10:00|09:59)$/);
  await go(60_000);
  expect(screen.getByRole('timer')).toHaveTextContent(/^08:5\d|09:00$/);
  expect(document.title).toMatch(/^\d\d:\d\d Focus timer · Auxi$/);
});

test('start, pause, go on and reset', async () => {
  const { requests } = await openTimer({
    'POST /api/timer': running(25 * minute),
    'POST /api/timer/pause': paused,
    'POST /api/timer/resume': running(10 * minute),
    'DELETE /api/timer': none,
  });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(button('Start 25 minutes'));
  await user.click(await screen.findByRole('button', { name: 'Pause' }));
  await user.click(await screen.findByRole('button', { name: 'Go on' }));
  expect(screen.getByRole('timer')).toHaveTextContent('10:00');
  await screen.findByRole('button', { name: 'Pause' });
  await user.click(button('Reset'));
  expect(await screen.findByRole('button', { name: 'Start 5 minutes' })).toBeInTheDocument();
  expect(requests.find(({ method }) => method === 'POST').body).toEqual({ minutes: 25 });
});

test('the end is told on any page, once, with the new points', async () => {
  const { answers } = await openTimer({ 'GET /api/timer': running(5000) }, '/');
  const earned = { action: 'timer', points: 25, total: 25, isLast: false };
  answers['GET /api/timer'] = reply(200, { timer: null, finished: { minutes: 25 }, earned });
  await go(5400);
  expect(await notice('Well done, 25 minutes of focus. +25 points.')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('banner')).toHaveTextContent('25 points'));
});

test('a timer that was started elsewhere is shown instead of an error alone', async () => {
  const { answers } = await openTimer({
    'POST /api/timer': failure(409, 'timer_running', 'A timer is already running.'),
  });
  answers['GET /api/timer'] = running(10 * minute);
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(button('Start 25 minutes'));
  expect(await screen.findByRole('button', { name: 'Pause' })).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('A timer is already running.');
});

test('a press that fails says so', async () => {
  await openTimer({ 'GET /api/timer': paused, 'POST /api/timer/resume': offline });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(button('Go on'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach Auxi.');
});

test('points show at once and say when the day is full, then the message goes', async () => {
  await openTimer(
    {
      'POST /api/notes': reply(201, {
        note: { id: 'n1', title: 'T', text: '', shared: false },
        earned: { action: 'note', points: 1, total: 5, isLast: true },
      }),
      'GET /api/notes/n1': reply(200, { note: { id: 'n1', title: 'T', text: '', shared: false } }),
    },
    '/',
  );
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(screen.getByRole('link', { name: 'Notes' }));
  await user.click(await screen.findByRole('link', { name: 'New note' }));
  await user.type(screen.getByLabelText('Title'), 'T');
  await user.click(button('Save note'));
  const text = '+1 point. You have the most points for notes today.';
  expect(await notice(text)).toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: 'Home' }));
  expect(within(await screen.findByRole('banner')).getByText('5')).toBeInTheDocument();
  await go(6100);
  expect(screen.queryByText(text)).not.toBeInTheDocument();
});

test('without a connection at the end, it is tried again until it works', async () => {
  const { answers } = await openTimer({ 'GET /api/timer': running(5000) });
  answers['GET /api/timer'] = offline;
  await go(5400);
  expect(screen.getByRole('timer')).toHaveTextContent('00:00');
  answers['GET /api/timer'] = reply(200, { timer: null, finished: { minutes: 25 }, earned: null });
  await go(10_100);
  expect(await notice('Well done, 25 minutes of focus.')).toBeInTheDocument();
});

test('starting keeps the focus near, and new points load the ranking again', async () => {
  const { answers, requests } = await openTimer({ 'POST /api/timer': running(5000) }, '/');
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(button('5 min'));
  await screen.findByRole('button', { name: 'Pause' });
  await waitFor(() => expect(screen.getByRole('region', { name: 'Focus timer' })).toHaveFocus());

  const looks = () => requests.filter(({ path }) => path.includes('ranking')).length;
  const before = looks();
  const earned = { action: 'timer', points: 5, total: 5, isLast: false };
  answers['GET /api/timer'] = reply(200, { timer: null, finished: { minutes: 5 }, earned });
  await go(5400);
  await waitFor(() => expect(looks()).toBe(before + 1));
});
