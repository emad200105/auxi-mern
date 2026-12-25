import { useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { Avatar } from '../components/Avatar.jsx';
import { EarnedPoints } from '../features/accounts/EarnedPoints.jsx';
import { useUnreadCount } from '../features/chat/useChats.js';
import { DemoBanner } from '../features/demo/DemoBanner.jsx';
import { useTimerEnd } from '../features/timer/useTimer.js';
import { useLive } from '../lib/useLive.js';
import { navigation } from './navigation.js';
import { Notices } from './Notices.jsx';
import { useKeepFocus } from './useKeepFocus.js';

const isAt = (pathname, to) => pathname === to || pathname.startsWith(`${to}/`);

function MenuLink({ label, to, icon: Icon, group, hubOf, unreadCount }) {
  const { pathname } = useLocation();
  // On a phone the hub stands for all the pages of its group.
  const isActive =
    isAt(pathname, to) ||
    (hubOf && navigation.some((item) => item.group === hubOf && isAt(pathname, item.to)));

  return (
    <li className={`max-desk:flex-1 ${group ? 'max-desk:hidden' : ''} ${hubOf ? 'desk:hidden' : ''}`}>
      <Link
        to={to}
        aria-current={isActive ? 'page' : undefined}
        className={`flex min-h-11 items-center rounded-desk no-underline max-desk:min-h-13 max-desk:flex-col max-desk:justify-center max-desk:gap-0.5 max-desk:text-[13px] max-desk:leading-tight desk:gap-3 desk:px-3.5 ${
          isActive ? 'bg-ink font-semibold text-white' : 'font-medium hover:bg-ink/10'
        }`}
      >
        <span className="relative shrink-0">
          <Icon aria-hidden="true" size={20} />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-2 left-2 min-w-5 rounded-desk border-2 border-ink bg-coral px-1 text-center text-xs leading-4 font-bold text-ink"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </span>
        <span>
          {label}{' '}
          {unreadCount > 0 && <span className="sr-only">{unreadCount} unread</span>}
        </span>
      </Link>
    </li>
  );
}

export function AppShell({ account, children }) {
  useTimerEnd();
  useLive();
  const unreadCount = useUnreadCount();
  const mainRef = useRef(null);
  useKeepFocus(mainRef);
  return (
    <div className="flex min-h-dvh max-desk:flex-col">
      <a
        href="#content"
        className="fixed top-3 left-3 z-20 flex min-h-11 items-center rounded-desk border-2 border-ink bg-white px-5 font-semibold not-focus:sr-only"
      >
        Skip to content
      </a>

      {/* One menu: a bar along the bottom of phones, a column on wider screens. */}
      <div className="sticky z-10 max-desk:bottom-0 max-desk:order-last max-desk:border-t-2 max-desk:border-ink max-desk:bg-white max-desk:pt-1.5 max-desk:pr-[max(0.75rem,env(safe-area-inset-right))] max-desk:pb-[max(0.375rem,env(safe-area-inset-bottom))] max-desk:pl-[max(0.75rem,env(safe-area-inset-left))] desk:top-0 desk:flex desk:h-dvh desk:w-[calc(220px+env(safe-area-inset-left))] desk:shrink-0 desk:flex-col desk:overflow-y-auto desk:bg-yellow desk:py-6.5 desk:pr-4 desk:pl-[calc(1rem+env(safe-area-inset-left))]">
        <Link
          to="/"
          className="mb-3 flex min-h-11 w-fit items-center rounded-desk px-3.5 text-[28px] leading-none font-extrabold no-underline hover:bg-ink/10 max-desk:hidden"
        >
          Auxi
        </Link>
        <nav aria-label="Main">
          <ul className="flex gap-1.5 desk:flex-col desk:gap-1">
            {navigation.map((item) => (
              <MenuLink
                key={item.to}
                {...item}
                unreadCount={item.to === '/chat' ? unreadCount : 0}
              />
            ))}
          </ul>
        </nav>
        <div className="mt-auto flex items-center gap-3 px-3.5 pt-6 max-desk:hidden">
          <Avatar name={account.displayName} pictureUrl={account.pictureUrl} />
          <span className="min-w-0 leading-tight font-semibold wrap-anywhere">
            {account.displayName}
          </span>
        </div>
      </div>

      <main
        ref={mainRef}
        id="content"
        tabIndex={-1}
        // How much room the banner takes, for pages that fill the screen, such as a chat.
        style={{ '--banner': account.demoEndsAt ? '4.5rem' : '0rem' }}
        className="flex min-w-0 flex-1 flex-col gap-5.5 pt-7.5 pr-[max(clamp(1rem,3vw,2.5rem),env(safe-area-inset-right))] pb-10 pl-[max(clamp(1rem,3vw,2.5rem),env(safe-area-inset-left))] desk:pl-[clamp(1rem,3vw,2.5rem)]"
      >
        {account.demoEndsAt && <DemoBanner account={account} />}
        {children}
      </main>
      <EarnedPoints />
      <Notices />
    </div>
  );
}
