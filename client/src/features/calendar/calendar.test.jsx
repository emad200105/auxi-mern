import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fakeServer, offline, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';

const exam = { id: 'e1', title: 'Exam', day: '2027-01-05', time: '09:30', notes: 'Room 4', pictureUrl: null };
const january = 'GET /api/events?from=2026-12-28&to=2027-01-31';
const february = 'GET /api/events?from=2027-02-01&to=2027-02-28';
const dialog = () => within(screen.getByRole('dialog'));
const button = (name) => screen.getByRole('button', { name });

// Half past eleven in the evening of January 4 in UTC, which is the 5th for Sam in Dhaka.
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-04T23:30:00Z') }));
afterEach(() => vi.useRealTimers());

async function openCalendar(answers) {
  const server = fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    [january]: reply(200, { events: [exam] }),
    [february]: reply(200, { events: [] }),
    'GET /api/events/next': reply(200, { events: [exam] }),
    ...answers,
  });
  renderApp('/calendar');
  await screen.findByRole('list', { name: 'Events of the day' });
  return server;
}

test('opens on today, in the time zone of the person', async () => {
  await openCalendar();
  expect(screen.getByRole('heading', { name: 'Tuesday, January 5' })).toBeInTheDocument();
  expect(button('Tuesday, January 5, 1 event')).toHaveAttribute('aria-current', 'date');
  const list = within(screen.getByRole('list', { name: 'Events of the day' }));
  expect(list.getByText('09:30')).toBeInTheDocument();
  expect(list.getByText('Room 4')).toBeInTheDocument();
  expect(within(screen.getByRole('list', { name: 'Upcoming events' })).getByText('Exam')).toBeInTheDocument();
});

test('another day and another month', async () => {
  await openCalendar();
  await userEvent.click(button('Wednesday, January 6'));
  expect(screen.getByText('Nothing planned.')).toBeInTheDocument();
  await userEvent.click(button('Month after'));
  // Nothing is said about a day of a month that is not on screen.
  expect(screen.getByRole('heading', { name: 'Monday, February 1' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'February 2027' })).toBeInTheDocument();
  await userEvent.click(button('Today'));
  expect(screen.getByRole('heading', { name: 'January 2027' })).toBeInTheDocument();
  expect(button('Tuesday, January 5, 1 event')).toHaveAttribute('aria-pressed', 'true');
});

test('a new event starts on the chosen day, and its day is shown afterwards', async () => {
  const { requests } = await openCalendar({
    'POST /api/events': (body) => reply(201, { event: { ...exam, ...body, id: 'e2' } }),
  });
  await userEvent.click(button('Wednesday, January 6'));
  await userEvent.click(button('New event'));
  expect(dialog().getByLabelText('Day')).toHaveValue('2027-01-06');
  await userEvent.type(dialog().getByLabelText('Event'), 'Trip');
  fireEvent.change(dialog().getByLabelText('Day'), { target: { value: '2027-02-10' } });
  await userEvent.click(dialog().getByRole('button', { name: 'Add event' }));
  expect(await screen.findByRole('heading', { name: 'Wednesday, February 10' })).toBeInTheDocument();
  expect(requests.find(({ method }) => method === 'POST').body).toEqual({
    title: 'Trip',
    day: '2027-02-10',
    time: null,
    notes: '',
  });
});

test('a picture that fails says so, and trying again does not add the event twice', async () => {
  const saved = reply(201, { event: { ...exam, id: 'e2' } });
  const { answers, requests } = await openCalendar({
    'POST /api/events': saved,
    'PATCH /api/events/e2': saved,
    'PUT /api/events/e2/picture': offline,
  });
  await userEvent.click(button('New event'));
  await userEvent.type(dialog().getByLabelText('Event'), 'Exam');
  const file = new File(['picture'], 'me.png', { type: 'image/png' });
  fireEvent.change(dialog().getByLabelText('Picture file'), { target: { files: [file] } });
  await dialog().findByRole('img');
  await userEvent.click(dialog().getByRole('button', { name: 'Add event' }));
  expect(await dialog().findByRole('alert')).toHaveTextContent('The event is saved, but its picture is not.');

  answers['PUT /api/events/e2/picture'] = saved;
  await userEvent.click(dialog().getByRole('button', { name: 'Add event' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(requests.filter(({ method }) => method === 'POST')).toHaveLength(1);
});

test('an event can be changed and deleted', async () => {
  const { requests } = await openCalendar({
    'PATCH /api/events/e1': reply(200, { event: exam }),
    'DELETE /api/events/e1': reply(204),
  });
  await userEvent.click(button('Change Exam'));
  fireEvent.change(dialog().getByLabelText('Time'), { target: { value: '' } });
  await userEvent.click(dialog().getByRole('button', { name: 'Save event' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(requests.find(({ method }) => method === 'PATCH').body.time).toBeNull();

  await userEvent.click(button('Change Exam'));
  await userEvent.click(dialog().getByRole('button', { name: 'Delete event' }));
  await userEvent.click(dialog().getByRole('button', { name: 'Delete event' }));
  await waitFor(() => expect(requests.some(({ method }) => method === 'DELETE')).toBe(true));
});

test('a month that does not load is not called empty', async () => {
  await openCalendar({ [february]: offline });
  await userEvent.click(button('Month after'));
  expect(await screen.findByText('Could not be loaded.')).toBeInTheDocument();
  expect(screen.queryByText('Nothing planned.')).not.toBeInTheDocument();
  await userEvent.click(button('Month before'));
  expect(screen.getByRole('heading', { name: 'Tuesday, January 5' })).toBeInTheDocument();
});
