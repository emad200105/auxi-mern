import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { counted } from '../../lib/counted.js';
import { notify } from '../../lib/notices.js';

const queryKey = ['timer'];
const tryAgainAfter = 10_000;

// The server keeps the time. Its answer says how much is left, and here that is turned
// into a moment on this device's own clock, right when the answer arrives.
function read(answer) {
  const { timer, finished, earned } = answer;
  if (finished) {
    const points = earned ? ` +${counted(earned.points, 'point')}.` : '';
    notify(`Well done, ${counted(finished.minutes, 'minute')} of focus.${points}`);
  }
  return timer && { ...timer, endsAt: timer.isRunning ? Date.now() + timer.remainingMs : null };
}

export function useTimer() {
  return useQuery({ queryKey, queryFn: async () => read(await api('/timer')) });
}

// Gives how much is left in milliseconds, and changes as time goes by.
export function useRemaining(timer) {
  const [now, setNow] = useState(() => Date.now());
  const isRunning = Boolean(timer?.isRunning);
  useEffect(() => {
    if (!isRunning) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [isRunning, timer]);

  if (!timer) return null;
  if (!isRunning) return timer.remainingMs;
  return Math.min(timer.remainingMs, Math.max(0, timer.endsAt - now));
}

// '18:24'. Rounded up, so it says 25:00 at the start and 00:00 only at the end.
export function clockText(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000);
  const two = (number) => String(number).padStart(2, '0');
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}

// Starts, pauses, resumes or resets: press({ path, method, body }).
export function usePressTimer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ path = '', method = 'POST', body }) => {
      // An older look that is still on its way would show the state from before.
      await queryClient.cancelQueries({ queryKey });
      try {
        const timer = read(await api(`/timer${path}`, { method, body }));
        queryClient.setQueryData(queryKey, timer);
      } catch (error) {
        // Perhaps it was started on another device. The page then shows that one.
        queryClient.invalidateQueries({ queryKey });
        throw error;
      }
    },
  });
}

// Looks again when the time is over, on whatever page the person is, so the timer is
// credited and they are told. Used once, by the frame around all pages.
export function useTimerEnd() {
  const { data: timer, refetch } = useTimer();
  useEffect(() => {
    if (!timer?.isRunning) return;
    // A little later, so that the server's clock has passed the end as well.
    let isOver = false;
    const wait = Math.max(0, timer.endsAt - Date.now()) + 300;
    let timeout = setTimeout(look, wait);
    async function look() {
      const { error } = await refetch();
      // Without a connection it is tried again until there is one.
      if (error && !isOver) timeout = setTimeout(look, tryAgainAfter);
    }
    return () => {
      isOver = true;
      clearTimeout(timeout);
    };
  }, [timer, refetch]);
}
