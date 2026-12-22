import { ButtonLink } from '../../components/Button.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useAccount } from '../accounts/useAccount.js';
import { EmptyDesk } from './EmptyDesk.jsx';

export function HomePage() {
  usePageTitle('Home');
  const { account } = useAccount();

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <PageHeading>Hello, {account.displayName}</PageHeading>
        <p className="flex items-baseline gap-2 rounded-desk border-2 border-ink px-4.5 py-2.5">
          <span className="text-2xl leading-tight font-bold">{account.points}</span>{' '}
          <span className="text-muted">{account.points === 1 ? 'point' : 'points'}</span>
        </p>
      </header>

      <section
        aria-labelledby="empty-desk"
        className="flex flex-wrap items-center gap-x-10 gap-y-7 rounded-desk border-2 border-ink bg-sky p-5.5 desk:p-7"
      >
        <div className="flex min-w-0 flex-[2_1_15rem] flex-col items-start gap-2">
          <h2 id="empty-desk" className="text-[28px] leading-tight font-bold">
            Your desk is clear
          </h2>
          <p className="mb-3 max-w-[44ch]">
            Nothing is waiting for you right now.{' '}
            {account.pictureUrl
              ? 'Your account is under Settings.'
              : 'You could finish your profile by adding a picture.'}
          </p>
          <ButtonLink to="/settings">{account.pictureUrl ? 'Open settings' : 'Finish your profile'}</ButtonLink>
        </div>
        <div className="flex flex-[1_1_12rem] justify-center">
          <EmptyDesk />
        </div>
      </section>
    </>
  );
}
