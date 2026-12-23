import { Loaded } from '../../components/Loaded.jsx';
import { Panel } from '../../components/Panel.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { counted } from '../../lib/counted.js';
import { EventList } from '../calendar/EventList.jsx';
import { useNextEvents } from '../calendar/useEvents.js';
import { groupOf, groups, useTasks } from '../tasks/useTasks.js';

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
