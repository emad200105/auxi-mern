import { PageHeading } from '../../components/PageHeading.jsx';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useAccount } from '../accounts/useAccount.js';
import { DueCards } from './DueCards.jsx';
import { EventsPanel, TasksPanel } from './HomePanels.jsx';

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
      <DueCards timeZone={account.timeZone} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start gap-5.5">
        <TasksPanel />
        <EventsPanel />
      </div>
    </>
  );
}
