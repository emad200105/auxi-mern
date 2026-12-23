import { PageHeading } from '../../components/PageHeading.jsx';
import { todayIn } from '../../lib/days.js';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useAccount } from '../accounts/useAccount.js';
import { DueCards } from './DueCards.jsx';
import { EventsPanel, RankingPanel, TasksPanel, TimerPanel } from './HomePanels.jsx';
import { quoteOf } from './quotes.js';

export function HomePage() {
  usePageTitle('Home');
  const { account } = useAccount();

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <PageHeading>Hello, {account.displayName}</PageHeading>
          <p>{quoteOf(todayIn(account.timeZone))}</p>
        </div>
        <p className="flex items-baseline gap-2 rounded-desk border-2 border-ink px-4.5 py-2.5">
          <span className="text-2xl leading-tight font-bold">{account.points}</span>{' '}
          <span className="text-muted">{account.points === 1 ? 'point' : 'points'}</span>
        </p>
      </header>
      <div className="flex flex-wrap items-stretch gap-5.5">
        <div className="grid min-w-0 flex-[3_1_30rem]">
          <DueCards timeZone={account.timeZone} />
        </div>
        <div className="grid min-w-0 flex-[1_1_16rem]">
          <TimerPanel />
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start gap-5.5">
        <TasksPanel />
        <EventsPanel />
        <RankingPanel />
      </div>
    </>
  );
}
