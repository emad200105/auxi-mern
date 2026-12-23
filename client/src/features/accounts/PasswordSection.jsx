import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { Panel } from '../../components/Panel.jsx';
import { PasswordField } from '../../components/PasswordField.jsx';
import { api } from '../../lib/api.js';
import { useForm } from '../../lib/useForm.js';
import { recheckAccount } from './accountCache.js';
import { HiddenUsername } from './HiddenUsername.jsx';

const empty = { currentPassword: '', newPassword: '' };

function PasswordForm({ email }) {
  const queryClient = useQueryClient();
  const form = useForm({
    initialValues: empty,
    send: async (values) => {
      await api('/account/password', { method: 'PUT', body: values, changesLogin: true });
      // The server renewed the login, so a check sent just before may wrongly say
      // that nobody is logged in.
      recheckAccount(queryClient);
      return {
        values: empty,
        // The password did change, whatever was typed meanwhile.
        always: true,
        done: 'Password changed. Your other devices have been logged out.',
      };
    },
  });

  return (
    <form {...form.formProps} className="flex flex-col gap-5">
      <HiddenUsername email={email} />
      <PasswordField
        {...form.fieldProps('currentPassword')}
        label="Current password"
        autoComplete="current-password"
      />
      <PasswordField
        {...form.fieldProps('newPassword')}
        label="New password"
        hint="At least 8 characters."
        autoComplete="new-password"
      />
      <FormResult result={form.result} />
      <Button type="submit" busy={form.busy}>
        Change password
      </Button>
    </form>
  );
}

export function PasswordSection({ account }) {
  return (
    <Panel title="Password">
      {account.hasPassword ? (
        <PasswordForm email={account.email} />
      ) : (
        <p>Your account has no password. You log in with Google.</p>
      )}
    </Panel>
  );
}
