import { Pencil } from 'lucide-react';
import { dayText } from '../../lib/days.js';

// `withDay` is for a list that covers more than one day. Without `onOpen` it is only to
// read.
export function EventList({ label, events, withDay, onOpen }) {
  return (
    <ul aria-label={label} className="flex flex-col">
      {events.map((event) => (
        <li key={event.id} className="flex flex-col gap-2 border-t-2 border-ink py-3 first:border-t-0 first:pt-0">
          <div className="flex min-w-0 items-baseline gap-4">
            <p className="w-14 shrink-0 text-sm font-semibold">
              {withDay ? dayText(event.day) : (event.time ?? 'All day')}
            </p>
            <div className="min-w-0 flex-1">
              <p className="font-semibold wrap-anywhere">{event.title}</p>
              {withDay && event.time && <p className="text-sm">{event.time}</p>}
              {!withDay && event.notes && (
                <p className="wrap-anywhere whitespace-pre-wrap">{event.notes}</p>
              )}
            </div>
            {onOpen && (
              <button
                type="button"
                aria-label={`Change ${event.title}`}
                onClick={() => onOpen(event)}
                className="-my-2 grid size-11 shrink-0 place-items-center self-start rounded-desk hover:bg-grey"
              >
                <Pencil aria-hidden="true" size={18} />
              </button>
            )}
          </div>
          {!withDay && event.pictureUrl && (
            <img
              src={event.pictureUrl}
              alt={`Picture for ${event.title}`}
              className="max-h-80 w-fit max-w-full rounded-desk border-2 border-ink"
            />
          )}
        </li>
      ))}
    </ul>
  );
}
