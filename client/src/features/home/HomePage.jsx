import { ButtonLink } from '../../components/Button.jsx';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { EmptyDesk } from './EmptyDesk.jsx';

export function HomePage({ account }) {
  usePageTitle('Home');

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="min-w-0 text-[32px] leading-[1.1] font-extrabold wrap-anywhere desk:text-[38px]">
          Hello, {account.displayName}
        </h1>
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
            Nothing is waiting for you right now. Your account is under Settings.
          </p>
          <ButtonLink to="/settings">Open settings</ButtonLink>
        </div>
        <div className="flex flex-[1_1_12rem] justify-center">
          <EmptyDesk />
        </div>
      </section>
    </>
  );
}
