import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Field.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { PasswordField } from '../../components/PasswordField.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { api } from '../../lib/api.js';
import { useForm } from '../../lib/useForm.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { DemoButton } from '../demo/DemoButton.jsx';
import { GoogleButton } from '../google/GoogleButton.jsx';
import { startSession } from './accountCache.js';
import { useAccount } from './useAccount.js';
import { WelcomeLayout } from './WelcomeLayout.jsx';

export function LoginPage() {
  usePageTitle('Log in');
  const queryClient = useQueryClient();
  const { state } = useLocation();
  const { notice } = useAccount();
  const form = useForm({
    initialValues: { email: '', password: '' },
    send: async (values) => {
      const { account } = await api('/account/login', {
        method: 'POST',
        body: values,
        changesLogin: true,
      });
      await startSession(queryClient, account);
    },
  });

  return (
    <WelcomeLayout title="Log in">
      {notice && <StatusMessage kind="notice">{notice}</StatusMessage>}
      <form {...form.formProps} className="flex flex-col gap-5">
        <Field {...form.fieldProps('email')} label="Email" type="email" autoComplete="username" />
        <PasswordField {...form.fieldProps('password')} autoComplete="current-password" />
        <FormResult result={form.result} />
        <Button type="submit" busy={form.busy} className="w-full">
          Log in
        </Button>
      </form>
      <div className="flex flex-col gap-3 border-t-2 border-ink pt-5">
        <GoogleButton />
        <DemoButton />
      </div>
      <p>
        New to Auxi?{' '}
        <TextLink to="/register" state={{ from: state?.from }}>
          Create an account
        </TextLink>
      </p>
      <p className="text-sm text-muted">
        Auxi can't reset a forgotten password yet, so keep yours somewhere safe.
      </p>
    </WelcomeLayout>
  );
}
