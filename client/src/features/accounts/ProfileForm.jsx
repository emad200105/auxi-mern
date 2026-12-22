import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { api } from '../../lib/api.js';
import { useForm } from '../../lib/useForm.js';
import { saveAccount } from './accountCache.js';

// The browser's list can leave out UTC and older names, such as a saved one.
function timeZonesWith(saved) {
  return [...new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', saved])].sort();
}

export function ProfileForm({ account }) {
  const queryClient = useQueryClient();
  const form = useForm({
    initialValues: { displayName: account.displayName, timeZone: account.timeZone },
    send: async (values) => {
      const { account: saved } = await api('/account', { method: 'PATCH', body: values });
      await saveAccount(queryClient, saved);
      // The server tidies the name.
      return { displayName: saved.displayName, timeZone: saved.timeZone };
    },
  });

  return (
    <form {...form.formProps} className="flex flex-col gap-5 border-t-2 border-ink pt-5">
      <Field
        {...form.fieldProps('displayName')}
        label="Display name"
        hint="This is what other people see. Your email stays private."
        autoComplete="nickname"
      />
      <Field {...form.fieldProps('timeZone')} label="Time zone" as="select">
        {timeZonesWith(account.timeZone).map((timeZone) => (
          <option key={timeZone} value={timeZone}>
            {timeZone.replaceAll('_', ' ')}
          </option>
        ))}
      </Field>
      <FormResult result={form.result} done="Profile saved." />
      <Button type="submit" busy={form.busy}>
        Save profile
      </Button>
    </form>
  );
}
