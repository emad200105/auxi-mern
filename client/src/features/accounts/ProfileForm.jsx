import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { api } from '../../lib/api.js';
import { useForm } from '../../lib/useForm.js';
import { updateAccount } from './accountCache.js';

// The browser's list can leave out UTC and older names, such as a saved one.
function timeZonesWith(saved) {
  return [...new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', saved])].sort();
}

// A field that was not edited has no value of its own and shows the account's, so a
// change made in another window appears here and is never undone.
const untouched = { displayName: undefined, timeZone: undefined };

export function ProfileForm({ account }) {
  const queryClient = useQueryClient();
  const form = useForm({
    initialValues: untouched,
    send: async (values) => {
      const changedFields = Object.keys(values).filter(
        (field) => values[field] !== undefined && values[field] !== account[field],
      );
      if (changedFields.length === 0) return { values: untouched, done: 'Nothing has changed.' };

      const body = Object.fromEntries(changedFields.map((field) => [field, values[field]]));
      const { account: saved } = await api('/account', { method: 'PATCH', body });
      await updateAccount(queryClient, saved, changedFields);
      return { values: untouched, done: 'Profile saved.' };
    },
  });
  const shown = (field) => form.values[field] ?? account[field];

  return (
    <form {...form.formProps} className="flex flex-col gap-5 border-t-2 border-ink pt-5">
      <Field
        {...form.fieldProps('displayName')}
        value={shown('displayName')}
        label="Display name"
        hint="This is what other people see. Your email stays private."
        autoComplete="nickname"
      />
      <Field
        {...form.fieldProps('timeZone')}
        value={shown('timeZone')}
        label="Time zone"
        as="select"
      >
        {timeZonesWith(account.timeZone).map((timeZone) => (
          <option key={timeZone} value={timeZone}>
            {timeZone.replaceAll('_', ' ')}
          </option>
        ))}
      </Field>
      <FormResult result={form.result} />
      <Button type="submit" busy={form.busy}>
        Save profile
      </Button>
    </form>
  );
}
