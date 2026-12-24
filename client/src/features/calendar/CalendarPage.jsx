import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { counted } from '../../lib/counted.js';
import { addMonths, longDayText, monthOf, monthText, todayIn, weeksOf } from '../../lib/days.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useAccount } from '../accounts/useAccount.js';
import { EventDialog } from './EventDialog.jsx';
import { EventList } from './EventList.jsx';
import { useEvents, useNextEvents } from './useEvents.js';

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function DayButton({ day, events, isToday, isSelected, isOtherMonth, onSelect }) {
  return (
    <button
      type="button"
      aria-label={`${longDayText(day)}${events.length > 0 ? `, ${counted(events.length, 'event')}` : ''}`}
      aria-pressed={isSelected}
      aria-current={isToday ? 'date' : undefined}
      onClick={onSelect}
      className={`flex min-h-13 w-full min-w-0 flex-col gap-1 rounded-desk border-2 p-1 text-left desk:p-1.5 desk:min-h-24 ${
        isSelected ? 'border-ink bg-yellow' : 'border-transparent hover:bg-grey'
      }`}
    >
      <span
        className={`grid size-7 shrink-0 place-items-center rounded-desk ${
          isToday ? 'bg-ink font-bold text-white' : ''
        } ${isOtherMonth ? 'opacity-70' : 'font-semibold'}`}
      >
        {Number(day.slice(8))}
      </span>
      {events.length > 0 && (
        <span aria-hidden="true" className="ml-2.5 size-2 rounded-full bg-ink desk:hidden" />
      )}
      {events.slice(0, 2).map((event) => (
        <span
          key={event.id}
          className="w-full truncate rounded-[4px] bg-sky px-1.5 text-[13px] leading-5 max-desk:hidden"
        >
          {event.title}
        </span>
      ))}
      {events.length > 2 && (
        <span className="text-[13px] max-desk:hidden">{`${events.length - 2} more`}</span>
      )}
    </button>
  );
}

function Month({ month, today, selectedDay, events, onSelect }) {
  return (
    <table className="w-full table-fixed border-separate border-spacing-0.5">
      <caption className="sr-only">{monthText(month)}</caption>
      <thead>
        <tr>
          {weekdays.map((name) => (
            <th key={name} scope="col" className="pb-1 text-center text-sm font-semibold">
              <span className="sr-only">{name}</span>
              <span aria-hidden="true">{name.slice(0, 3)}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeksOf(month).map((week) => (
          <tr key={week[0]}>
            {week.map((day) => (
              <td key={day} className="p-0 align-top">
                <DayButton
                  day={day}
                  events={events.filter((event) => event.day === day)}
                  isToday={day === today}
                  isSelected={day === selectedDay}
                  isOtherMonth={monthOf(day) !== month}
                  onSelect={() => onSelect(day)}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const arrowLook =
  'grid size-11 shrink-0 place-items-center rounded-desk border-2 border-ink bg-white hover:bg-grey';

export function CalendarPage() {
  usePageTitle('Calendar');
  const { account } = useAccount();
  const today = todayIn(account.timeZone);
  const [selectedDay, setSelectedDay] = useState(today);
  const [month, setMonth] = useState(monthOf(today));
  // The dialog that is open: { event } to change one, {} for a new one.
  const [open, setOpen] = useState(null);

  const weeks = weeksOf(month);
  const query = useEvents(weeks[0][0], weeks.at(-1)[6]);
  const next = useNextEvents();
  const ofDay = (query.data ?? []).filter((event) => event.day === selectedDay);

  // The month before it stays on screen while the next one loads, but says nothing about
  // the chosen day.
  const isKnown = Boolean(query.data) && !query.isPlaceholderData;

  // Today if it is in that month, otherwise its first day.
  function showMonth(next) {
    show(monthOf(today) === next ? today : `${next}-01`);
  }

  function show(day) {
    setSelectedDay(day);
    setMonth(monthOf(day));
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <PageHeading>Calendar</PageHeading>
        <Button onClick={() => setOpen({})}>New event</Button>
      </header>

      <div className="flex flex-wrap items-start gap-5.5">
        <section
          aria-label="Month"
          className="flex min-w-0 flex-[3_1_34rem] flex-col gap-3.5 rounded-desk border-2 border-ink p-2.5 desk:p-5.5"
        >
          <div className="flex items-center gap-2 max-desk:pl-1.5">
            <h2 aria-live="polite" className="mr-auto min-w-0 text-lg leading-tight font-bold desk:text-xl">
              {monthText(month)}
            </h2>
            <Button variant="plain" className="px-3" onClick={() => show(today)}>
              Today
            </Button>
            <button
              type="button"
              aria-label="Month before"
              onClick={() => showMonth(addMonths(month, -1))}
              className={arrowLook}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Month after"
              onClick={() => showMonth(addMonths(month, 1))}
              className={arrowLook}
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
          {query.error && !query.isFetching && (
            <StatusMessage kind="error" onRetry={query.refetch}>
              {query.error.message}
            </StatusMessage>
          )}
          <Month
            month={month}
            today={today}
            selectedDay={selectedDay}
            events={query.data ?? []}
            onSelect={show}
          />
        </section>

        <div className="flex min-w-0 flex-[1_1_17rem] flex-col gap-5.5">
          <Panel title={longDayText(selectedDay)}>
            {!isKnown && !query.error && (
              <StatusMessage kind="loading">Getting the events</StatusMessage>
            )}
            {!isKnown && query.error && <p>Could not be loaded.</p>}
            {isKnown && ofDay.length > 0 && (
              <EventList
                label="Events of the day"
                events={ofDay}
                onOpen={(event) => setOpen({ event })}
              />
            )}
            {isKnown && ofDay.length === 0 && <p>Nothing planned.</p>}
          </Panel>
          <Panel title="Upcoming">
            <Loaded query={next} loading="Getting what comes next">
              {(events) =>
                events.length > 0 ? (
                  <EventList label="Upcoming events" events={events} withDay />
                ) : (
                  <p>No events ahead.</p>
                )
              }
            </Loaded>
          </Panel>
        </div>
      </div>

      {open && (
        <EventDialog
          event={open.event}
          day={selectedDay}
          onSaved={(event) => {
            show(event.day);
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
