import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { api } from '../../lib/api.js';
import { useForm } from '../../lib/useForm.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { startSession } from '../accounts/accountCache.js';
import { WelcomeLayout } from '../accounts/WelcomeLayout.jsx';

function NameForm({ email, name }) {
  const queryClient = useQueryClient();
  const form = useForm({
    initialValues: { displayName: name.slice(0, 24) },
    send: async (values) => {
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      const { account } = await api('/google/register', {
        method: 'POST',
        body: { ...values, timeZone },
        changesLogin: true,
      });
      await startSession(queryClient, account);
    },
  });
  return (
    <form {...form.formProps} className="flex flex-col gap-5">
      <p className="wrap-anywhere">
        You come from Google as <strong>{email}</strong>.
      </p>
      <Field
        {...form.fieldProps('displayName')}
        label="Display name"
        hint="This is what other people see. Your email stays private."
        autoComplete="nickname"
      />
      <FormResult result={form.result} />
      <Button type="submit" busy={form.busy} className="w-full">
        Create account
      </Button>
    </form>
  );
}

export function GoogleRegisterPage() {
  usePageTitle('Choose your name');
  const query = useQuery({ queryKey: ['google', 'newcomer'], queryFn: () => api('/google/newcomer') });
  return (
    <WelcomeLayout title="Choose your name">
      <Loaded query={query} loading="Getting your details from Google">
        {(person) => <NameForm {...person} />}
      </Loaded>
      <p>
        <TextLink to="/login">Back to the login page</TextLink>
      </p>
    </WelcomeLayout>
  );
}
