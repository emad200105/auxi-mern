import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { api } from '../../lib/api.js';
import { explainMissing, ignoreMissing } from '../../lib/missing.js';
import { useForm } from '../../lib/useForm.js';
import { useRefresh } from '../../lib/useRefresh.js';
import { groupOf, groups } from './useTasks.js';

function TaskForm({ task, onSaved }) {
  const refresh = useRefresh('tasks');
  const form = useForm({
    initialValues: {
      title: task?.title ?? '',
      dueDay: task?.dueDay ?? '',
      group: task ? groupOf(task).id : 'do',
    },
    send: async ({ title, dueDay, group }) => {
      const { urgent, important } = groups.find(({ id }) => id === group);
      const body = { title, dueDay: dueDay || null, urgent, important };
      if (task) {
        await api(`/tasks/${task.id}`, { method: 'PATCH', body }).catch(explainMissing('task'));
      } else {
        await api('/tasks', { method: 'POST', body });
      }
      await refresh();
      onSaved();
    },
  });

  return (
    <form {...form.formProps} className="flex flex-col gap-4">
      <Field {...form.fieldProps('title')} label="Task" autoComplete="off" />
      <Field {...form.fieldProps('dueDay')} label="Due" hint="Can be left empty." type="date" />
      <Field {...form.fieldProps('group')} label="Group" as="select">
        {groups.map(({ id, name, what }) => (
          <option key={id} value={id}>
            {`${name}: ${what.toLowerCase()}`}
          </option>
        ))}
      </Field>
      <FormResult result={form.result} />
      <Button type="submit" busy={form.busy}>
        {task ? 'Save task' : 'Add task'}
      </Button>
    </form>
  );
}

// Adds a task, or changes or deletes `task` if there is one.
export function TaskDialog({ task, onClose }) {
  const refresh = useRefresh('tasks');
  const [isDeleting, setIsDeleting] = useState(false);

  if (isDeleting) {
    return (
      <ConfirmDialog
        title="Delete this task?"
        confirmLabel="Delete task"
        cancelLabel="Keep task"
        onConfirm={async () => {
          await api(`/tasks/${task.id}`, { method: 'DELETE' }).catch(ignoreMissing);
          await refresh();
        }}
        onConfirmed={onClose}
        onClose={onClose}
      >
        <p className="wrap-anywhere">“{task.title}” can't be brought back.</p>
      </ConfirmDialog>
    );
  }
  return (
    <Dialog open title={task ? 'Change task' : 'New task'} onClose={onClose}>
      <TaskForm task={task} onSaved={onClose} />
      {task && (
        <Button variant="plain" onClick={() => setIsDeleting(true)}>
          Delete task
        </Button>
      )}
    </Dialog>
  );
}
