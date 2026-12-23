import { useRef, useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { PictureInput } from '../../components/PictureInput.jsx';
import { api } from '../../lib/api.js';
import { explainMissing, ignoreMissing } from '../../lib/missing.js';
import { useForm } from '../../lib/useForm.js';
import { useRefresh } from '../../lib/useRefresh.js';

function EventForm({ event, day, onSaved }) {
  const refresh = useRefresh('events');
  const [chosen, setChosen] = useState(null);
  const [isPictureRemoved, setIsPictureRemoved] = useState(false);
  // Set once the event exists, so that trying again after a failed picture changes it
  // instead of adding it a second time.
  const savedId = useRef(event?.id);

  async function savePicture(id) {
    if (chosen) {
      const body = new FormData();
      body.append('picture', chosen.file);
      await api(`/events/${id}/picture`, { method: 'PUT', body });
    } else if (isPictureRemoved) {
      await api(`/events/${id}/picture`, { method: 'DELETE' });
    }
  }

  const form = useForm({
    initialValues: {
      title: event?.title ?? '',
      day: event?.day ?? day,
      time: event?.time ?? '',
      notes: event?.notes ?? '',
    },
    send: async (values) => {
      const body = { ...values, time: values.time || null };
      const { event: saved } = savedId.current
        ? await api(`/events/${savedId.current}`, { method: 'PATCH', body }).catch(
            explainMissing('event'),
          )
        : await api('/events', { method: 'POST', body });
      savedId.current = saved.id;
      try {
        await savePicture(saved.id);
      } catch (error) {
        refresh();
        error.message = `The event is saved, but its picture is not. ${error.message}`;
        throw error;
      }
      await refresh();
      onSaved(saved);
    },
  });

  return (
    <form {...form.formProps} className="flex flex-col gap-4">
      <Field {...form.fieldProps('title')} label="Event" autoComplete="off" />
      <div className="grid gap-4 desk:grid-cols-2">
        <Field {...form.fieldProps('day')} label="Day" type="date" />
        <Field {...form.fieldProps('time')} label="Time" hint="Can be left empty." type="time" />
      </div>
      <Field {...form.fieldProps('notes')} label="Notes" as="textarea" rows={3} />
      <PictureInput
        chosen={chosen}
        currentUrl={isPictureRemoved ? null : event?.pictureUrl}
        onChoose={setChosen}
        onRemove={() => {
          setChosen(null);
          setIsPictureRemoved(true);
        }}
        disabled={form.busy}
      />
      <FormResult result={form.result} />
      <Button type="submit" busy={form.busy}>
        {event ? 'Save event' : 'Add event'}
      </Button>
    </form>
  );
}

// Adds an event on `day`, or changes or deletes `event` if there is one.
export function EventDialog({ event, day, onSaved, onClose }) {
  const refresh = useRefresh('events');
  const [isDeleting, setIsDeleting] = useState(false);

  if (isDeleting) {
    return (
      <ConfirmDialog
        title="Delete this event?"
        confirmLabel="Delete event"
        cancelLabel="Keep event"
        onConfirm={async () => {
          await api(`/events/${event.id}`, { method: 'DELETE' }).catch(ignoreMissing);
          await refresh();
        }}
        onConfirmed={onClose}
        onClose={onClose}
      >
        <p className="wrap-anywhere">“{event.title}” can't be brought back.</p>
      </ConfirmDialog>
    );
  }
  return (
    <Dialog open title={event ? 'Change event' : 'New event'} onClose={onClose}>
      <EventForm event={event} day={day} onSaved={onSaved} />
      {event && (
        <Button variant="plain" onClick={() => setIsDeleting(true)}>
          Delete event
        </Button>
      )}
    </Dialog>
  );
}
