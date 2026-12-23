import { Link } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { momentText } from '../../lib/days.js';
import { useChats } from './useChats.js';

function lastText({ isOwn, isDeleted, text }) {
  if (isDeleted) return 'Message deleted';
  return isOwn ? `You: ${text}` : text;
}

export function ChatList({ openId }) {
  const query = useChats();
  return (
    <Loaded query={query} loading="Getting your chats">
      {(chats) =>
        chats.length === 0 ? (
          <p>No chats yet. Find someone under People and press Message.</p>
        ) : (
          <ul aria-label="Chats" className="flex flex-col gap-1">
            {chats.map(({ person, lastMessage, unreadCount }) => (
              <li key={person.id}>
                <Link
                  to={`/chat/${person.id}`}
                  aria-current={person.id === openId ? 'page' : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-desk p-2 no-underline ${
                    person.id === openId ? 'bg-yellow' : 'hover:bg-grey'
                  }`}
                >
                  <Avatar name={person.name} pictureUrl={person.pictureUrl} />
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 truncate font-semibold">{person.name}</span>{' '}
                      <span className="shrink-0 text-sm">{momentText(lastMessage.createdAt)}</span>{' '}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={`min-w-0 flex-1 truncate ${unreadCount ? 'font-semibold' : ''}`}>
                        {lastText(lastMessage)}
                      </span>{' '}
                      {person.isOnline && (
                        <span className="shrink-0 rounded-desk bg-sky px-1.5 text-sm">Online</span>
                      )}{' '}
                      {unreadCount > 0 && (
                        <span className="shrink-0 rounded-desk bg-ink px-1.5 text-sm font-semibold text-white">
                          {unreadCount} <span className="sr-only">unread</span>
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      }
    </Loaded>
  );
}
