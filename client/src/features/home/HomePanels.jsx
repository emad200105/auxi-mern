import { Loaded } from '../../components/Loaded.jsx';
import { Panel } from '../../components/Panel.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { counted } from '../../lib/counted.js';
import { EventList } from '../calendar/EventList.jsx';
import { useNextEvents } from '../calendar/useEvents.js';
import { Ranking } from '../people/Ranking.jsx';
import { TimerFace } from '../timer/TimerFace.jsx';
import { useTimer } from '../timer/useTimer.js';
import { groupOf, groups, useTasks } from '../tasks/useTasks.js';

export function TimerPanel() {
  const query = useTimer();
  return (
    <section
      aria-labelledby="home-timer"
      className="flex min-w-0 flex-col justify-between gap-4 rounded-desk border-2 border-ink bg-sky p-5.5"
    >
      <h2 id="home-timer" className="text-lg leading-tight font-semibold">
        Focus timer
      </h2>
      <Loaded query={query} loading="Getting your timer">
        {(timer) => <TimerFace timer={timer} />}
      </Loaded>
    </section>
  );
}

export function RankingPanel() {
  return (
    <Panel title="People you follow">
      <Ranking of="following" limit={5} />
      <TextLink to="/people">Find people</TextLink>
    </Panel>
  );
}

export function TasksPanel() {
  const query = useTasks();
  return (
    <Panel title="Tasks">
      <Loaded query={query} loading="Getting your tasks">
        {(tasks) => (
          <ul className="grid grid-cols-2 gap-2.5">
            {groups.map((group) => {
              const own = tasks.filter((task) => !task.done && groupOf(task) === group);
              return (
                <li
                  key={group.id}
                  className={`flex min-h-26 min-w-0 flex-col gap-1 rounded-desk p-3 ${group.look}`}
                >
                  <span className="text-sm">{group.what}</span>
                  <span className="mt-auto line-clamp-2 font-semibold wrap-anywhere">
                    {own[0]?.title ?? 'Nothing here'}
                  </span>
                  {own.length > 1 && <span className="text-sm">{`and ${own.length - 1} more`}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </Loaded>
      <TextLink to="/tasks">Open tasks</TextLink>
    </Panel>
  );
}

export function EventsPanel() {
  const query = useNextEvents();
  return (
    <Panel title="Upcoming">
      <Loaded query={query} loading="Getting what comes next">
        {(events) =>
          events.length > 0 ? (
            <>
              <EventList label="Upcoming events" events={events.slice(0, 4)} withDay />
              {events.length > 4 && <p>{`${counted(events.length - 4, 'more event')} ahead.`}</p>}
            </>
          ) : (
            <p>No events ahead.</p>
          )
        }
      </Loaded>
      <TextLink to="/calendar">Open calendar</TextLink>
    </Panel>
  );
}
