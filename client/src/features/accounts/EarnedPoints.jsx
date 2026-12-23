import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { counted } from '../../lib/counted.js';
import { onEarned } from '../../lib/earned.js';
import { notify } from '../../lib/notices.js';
import { addEarnedPoints } from './accountCache.js';

const names = {
  review: 'reviews',
  note: 'notes',
  event: 'events',
  post: 'posts',
  comment: 'comments',
};

// Keeps the points on screen right and tells the person about new ones. A timer says it
// itself, together with its time.
export function EarnedPoints() {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      onEarned(({ action, points, total, isLast }) => {
        addEarnedPoints(queryClient, total);
        queryClient.invalidateQueries({ queryKey: ['people', 'ranking'] });
        if (action === 'timer') return;
        const end = isLast ? ` You have the most points for ${names[action]} today.` : '';
        notify(`+${counted(points, 'point')}.${end}`);
      }),
    [queryClient],
  );
  return null;
}
