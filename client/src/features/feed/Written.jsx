import { useState } from 'react';
import { Link } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { api } from '../../lib/api.js';
import { momentText } from '../../lib/days.js';
import { explainMissing, ignoreMissing } from '../../lib/missing.js';
import { useForm } from '../../lib/useForm.js';
import { useRefresh } from '../../lib/useRefresh.js';

// What posts and comments have in common: who wrote it and when, and changing and
// deleting it.

export function Byline({ item }) {
  const { author } = item;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Avatar name={author.name} pictureUrl={author.pictureUrl} />
      <p className="min-w-0 leading-tight">
        <Link
          to={`/people/${author.id}`}
          className="font-semibold wrap-anywhere no-underline hover:underline"
        >
          {author.name}
        </Link>
        <br />
        <time dateTime={item.createdAt} className="text-sm text-muted">
          {momentText(item.createdAt)}
          {item.editedAt && ', changed'}
        </time>
      </p>
    </div>
  );
}

function EditForm({ what, address, text, onSaved }) {
  const refresh = useRefresh('posts');
  const form = useForm({
    initialValues: { text },
    send: async (body) => {
      await api(address, { method: 'PATCH', body }).catch(explainMissing(what));
      await refresh();
      onSaved();
    },
  });
  return (
    <form {...form.formProps} className="flex flex-col gap-4">
      <Field {...form.fieldProps('text')} label="Text" as="textarea" rows={5} />
      <FormResult result={form.result} />
      <Button type="submit" busy={form.busy}>
        Save {what}
      </Button>
    </form>
  );
}

// `what` is 'post' or 'comment'. `onDeleted` runs in place of loading the page again.
export function ChangeButtons({ what, address, item, mayChange, mayDelete, onDeleted }) {
  const refresh = useRefresh('posts');
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const look = 'min-h-11 rounded-desk px-2 text-sm font-semibold underline underline-offset-3 hover:bg-grey';

  return (
    <div className="flex">
      {mayChange && (
        <button type="button" className={look} onClick={() => setOpen('edit')}>
          Edit <span className="sr-only">{what}</span>
        </button>
      )}
      {mayDelete && (
        <button type="button" className={look} onClick={() => setOpen('delete')}>
          Delete <span className="sr-only">{what}</span>
        </button>
      )}
      {open === 'edit' && (
        <Dialog open title={`Edit ${what}`} onClose={close}>
          <EditForm what={what} address={address} text={item.text} onSaved={close} />
        </Dialog>
      )}
      {open === 'delete' && (
        <ConfirmDialog
          title={`Delete this ${what}?`}
          confirmLabel={`Delete ${what}`}
          cancelLabel={`Keep ${what}`}
          onConfirm={async () => {
            await api(address, { method: 'DELETE' }).catch(ignoreMissing);
            if (!onDeleted) await refresh();
          }}
          onConfirmed={() => {
            close();
            onDeleted?.();
          }}
          onClose={close}
        >
          <p>
            {what === 'post' ? 'Its comments go with it. ' : ''}It can't be brought back.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
