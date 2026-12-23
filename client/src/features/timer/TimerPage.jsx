import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { TimerFace } from './TimerFace.jsx';
import { clockText, useRemaining, useTimer } from './useTimer.js';

export function TimerPage() {
  const query = useTimer();
  const remaining = useRemaining(query.data);
  // Visible in the browser's tab while the person works somewhere else.
  usePageTitle(query.data ? `${clockText(remaining)} Focus timer` : 'Focus timer');

  return (
    <>
      <PageHeading>Focus timer</PageHeading>
      <section
        aria-label="Timer"
        className="rounded-desk border-2 border-ink bg-sky p-5.5 desk:p-14"
      >
        <Loaded query={query} loading="Getting your timer">
          {(timer) => <TimerFace timer={timer} isLarge />}
        </Loaded>
      </section>
      <p className="max-w-[60ch]">
        Choose a length and work on one thing until it is over. You earn one point for each
        minute of a finished timer. It goes on when you leave this page or close Auxi.
      </p>
    </>
  );
}
