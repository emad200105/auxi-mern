import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { todayIn } from '../../lib/days.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useAccount } from '../accounts/useAccount.js';
import { TaskDialog } from './TaskDialog.jsx';
import { TaskItem } from './TaskItem.jsx';
import { groupOf, groups, useTasks } from './useTasks.js';

export function TasksPage() {
  usePageTitle('Tasks');
  const { account } = useAccount();
  const today = todayIn(account.timeZone);
  const query = useTasks();
  // The dialog that is open: { task } to change one, {} for a new one.
  const [open, setOpen] = useState(null);

  const items = (tasks) =>
    tasks.map((task) => (
      <TaskItem key={task.id} task={task} today={today} onEdit={() => setOpen({ task })} />
    ));

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <PageHeading>Tasks</PageHeading>
        <Button onClick={() => setOpen({})}>New task</Button>
      </header>
      <Loaded query={query} loading="Getting your tasks">
        {(tasks) => {
          const done = tasks.filter((task) => task.done);
          return (
            <>
              <div className="grid gap-4 desk:grid-cols-2">
                {groups.map((group) => {
                  const own = tasks.filter((task) => !task.done && groupOf(task) === group);
                  return (
                    <section
                      key={group.id}
                      aria-labelledby={`group-${group.id}`}
                      className={`flex min-w-0 flex-col gap-3 rounded-desk border-2 border-ink p-4 desk:min-h-52 desk:p-5.5 ${group.look}`}
                    >
                      <h2 id={`group-${group.id}`} className="leading-tight">
                        <span className="block text-xl font-bold">{group.name}</span>{' '}
                        <span className="text-sm">{group.what}</span>
                      </h2>
                      {own.length > 0 ? (
                        <ul className="flex flex-col">{items(own)}</ul>
                      ) : (
                        <p>Nothing here.</p>
                      )}
                    </section>
                  );
                })}
              </div>
              {done.length > 0 && (
                <details className="rounded-desk border-2 border-ink p-4">
                  <summary className="min-h-11 cursor-pointer content-center font-semibold">
                    {`Finished (${done.length === 50 ? 'the last 50' : done.length})`}
                  </summary>
                  <ul aria-label="Finished tasks" className="flex flex-col pt-2">
                    {items(done)}
                  </ul>
                </details>
              )}
            </>
          );
        }}
      </Loaded>
      {open && <TaskDialog task={open.task} onClose={() => setOpen(null)} />}
    </>
  );
}
