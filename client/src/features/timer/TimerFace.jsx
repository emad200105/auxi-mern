import { Button } from '../../components/Button.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { clockText, usePressTimer, useRemaining } from './useTimer.js';

const lengths = [5, 10, 25];

// The time, a bar and the buttons. Used by the timer page and, smaller, by Home.
export function TimerFace({ timer, isLarge }) {
  const press = usePressTimer();
  const remaining = useRemaining(timer);
  const part = timer ? remaining / (timer.minutes * 60_000) : 1;

  return (
    <div className={`flex flex-col gap-4 ${isLarge ? 'items-center text-center' : ''}`}>
      <p
        role="timer"
        className={`leading-none font-extrabold tabular-nums ${isLarge ? 'text-[88px] desk:text-[128px]' : 'text-6xl'}`}
      >
        {timer ? clockText(remaining) : '25:00'}
      </p>
      <div
        aria-hidden="true"
        className="h-3 w-full overflow-hidden rounded-desk border-2 border-ink bg-white"
      >
        <div className="h-full bg-ink" style={{ width: `${part * 100}%` }} />
      </div>

      {timer ? (
        <div className="flex flex-wrap gap-2.5">
          <Button
            busy={press.isPending && press.variables.method !== 'DELETE'}
            onClick={() => press.mutate({ path: timer.isRunning ? '/pause' : '/resume' })}
          >
            {timer.isRunning ? 'Pause' : 'Go on'}
          </Button>
          <Button
            variant="plain"
            busy={press.isPending && press.variables.method === 'DELETE'}
            onClick={() => press.mutate({ method: 'DELETE' })}
          >
            Reset
          </Button>
        </div>
      ) : (
        <div role="group" aria-label="Start a timer" className="flex flex-wrap justify-center gap-2.5">
          {lengths.map((minutes) => (
            <Button
              key={minutes}
              variant={minutes === 25 ? 'primary' : 'plain'}
              busy={press.isPending && press.variables.body?.minutes === minutes}
              onClick={() => !press.isPending && press.mutate({ body: { minutes } })}
              className={isLarge ? '' : 'px-3'}
            >
              {isLarge ? `Start ${minutes} minutes` : `${minutes} min`}
            </Button>
          ))}
        </div>
      )}
      {press.error && <StatusMessage kind="error">{press.error.message}</StatusMessage>}
    </div>
  );
}
