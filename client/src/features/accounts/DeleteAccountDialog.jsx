import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { PasswordField } from '../../components/PasswordField.jsx';
import { api } from '../../lib/api.js';
import { useForm } from '../../lib/useForm.js';
import { leaveAccount } from './accountCache.js';
import { HiddenUsername } from './HiddenUsername.jsx';

// The same tidying as on the server, so both agree on whether the name matches.
const tidyName = (name) => name.normalize('NFC').trim().replace(/\s+/g, ' ');

export function DeleteAccountDialog({ account, onClose }) {
  const queryClient = useQueryClient();
  const form = useForm({
    initialValues: account.hasPassword ? { displayName: '', password: '' } : { displayName: '' },
    send: async (values) => {
      await api('/account', { method: 'DELETE', body: values, changesLogin: true });
      await leaveAccount(queryClient, account, 'Your account has been deleted.');
    },
  });
  const nameMatches = tidyName(form.values.displayName) === account.displayName;

  return (
    <Dialog open title="Delete your account?" busy={form.busy} onClose={onClose}>
      <p>This permanently deletes your account and everything in it. It can't be undone.</p>
      <form {...form.formProps} className="flex flex-col gap-5">
        <HiddenUsername email={account.email} />
        <Field
          {...form.fieldProps('displayName')}
          label="Your display name"
          hint={`Type ${account.displayName} to confirm.`}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        {account.hasPassword && (
          <PasswordField {...form.fieldProps('password')} autoComplete="current-password" />
        )}
        <FormResult result={form.result} />
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" variant="danger" busy={form.busy} disabled={!nameMatches}>
            Delete my account
          </Button>
          <Button variant="plain" disabled={form.busy} onClick={onClose}>
            Keep my account
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
