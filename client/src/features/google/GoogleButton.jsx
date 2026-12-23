import { useSearchParams } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { useGoToGoogle, useHasGoogle } from './useGoogle.js';

const problems = {
  failed: 'Signing in with Google did not work. Please try again.',
  unverified: 'Google has not confirmed your email address yet, so it cannot be used here.',
  'email-taken':
    'Your email already has an account. Log in with its password, then connect Google in Settings.',
};

export function GoogleButton() {
  const hasGoogle = useHasGoogle();
  const go = useGoToGoogle('login');
  const [params] = useSearchParams();
  const problem = go.error?.message ?? problems[params.get('google')];
  return (
    <>
      {problem && <StatusMessage kind="error">{problem}</StatusMessage>}
      {hasGoogle && (
        <Button variant="plain" className="w-full" busy={go.isPending} onClick={() => go.mutate()}>
          Continue with Google
        </Button>
      )}
    </>
  );
}
