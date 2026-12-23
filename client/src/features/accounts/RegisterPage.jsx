import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { PasswordField } from '../../components/PasswordField.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { api } from '../../lib/api.js';
import { useForm } from '../../lib/useForm.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { DemoButton } from '../demo/DemoButton.jsx';
import { GoogleButton } from '../google/GoogleButton.jsx';
import { startSession } from './accountCache.js';
import { WelcomeLayout } from './WelcomeLayout.jsx';

export function RegisterPage() {
  usePageTitle('Create an account');
  const queryClient = useQueryClient();
  const { state } = useLocation();
  const form = useForm({
    initialValues: { email: '', displayName: '', password: '' },
    send: async (values) => {
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      const { account } = await api('/account/register', {
        method: 'POST',
        body: { ...values, timeZone },
        changesLogin: true,
      });
      await startSession(queryClient, account);
    },
  });

  return (
    <WelcomeLayout title="Create an account">
      <form {...form.formProps} className="flex flex-col gap-5">
        <Field {...form.fieldProps('email')} label="Email" type="email" autoComplete="email" />
        <Field
          {...form.fieldProps('displayName')}
          label="Display name"
          hint="This is what other people see. Your email stays private."
          autoComplete="nickname"
        />
        <PasswordField
          {...form.fieldProps('password')}
          hint="At least 8 characters."
          autoComplete="new-password"
        />
        <FormResult result={form.result} />
        <Button type="submit" busy={form.busy} className="w-full">
          Create account
        </Button>
      </form>
      <div className="flex flex-col gap-3 border-t-2 border-ink pt-5">
        <GoogleButton />
        <DemoButton />
      </div>
      <p>
        Already have an account?{' '}
        <TextLink to="/login" state={{ from: state?.from }}>
          Log in
        </TextLink>
      </p>
    </WelcomeLayout>
  );
}
