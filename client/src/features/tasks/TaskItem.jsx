import { useMutation } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useId } from 'react';
import { api } from '../../lib/api.js';
import { dayText } from '../../lib/days.js';
import { useRefresh } from '../../lib/useRefresh.js';

function dueText(task, today) {
  if (!task.dueDay) return null;
  if (task.done || task.dueDay > today) return `Due ${dayText(task.dueDay)}`;
  return task.dueDay === today ? 'Due today' : `Overdue since ${dayText(task.dueDay)}`;
}

export function TaskItem({ task, today, onEdit }) {
  const refresh = useRefresh('tasks');
  const textId = useId();
  const tick = useMutation({
    mutationFn: async (done) => {
      await api(`/tasks/${task.id}`, { method: 'PATCH', body: { done } });
      await refresh();
    },
  });
  const due = dueText(task, today);

  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-start gap-1">
        <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3 py-2">
          <input
            type="checkbox"
            // Shows the choice right away, and goes back if it could not be saved.
            checked={tick.isPending ? tick.variables : task.done}
            onChange={(event) => !tick.isPending && tick.mutate(event.target.checked)}
            aria-describedby={due ? textId : undefined}
            className="mt-0.5 size-6 shrink-0 cursor-pointer accent-ink"
          />
          <span className={`min-w-0 font-medium wrap-anywhere ${task.done ? 'line-through' : ''}`}>
            {task.title}
          </span>
        </label>
        <button
          type="button"
          aria-label={`Change ${task.title}`}
          onClick={onEdit}
          className="grid size-11 shrink-0 place-items-center rounded-desk hover:bg-ink/10"
        >
          <Pencil aria-hidden="true" size={18} />
        </button>
      </div>
      {due && (
        <p id={textId} className="-mt-2 pb-1 pl-9 text-sm">
          {due}
        </p>
      )}
      {tick.error && (
        <p role="alert" className="pl-9 text-sm font-medium">
          {tick.error.message}
        </p>
      )}
    </li>
  );
}
