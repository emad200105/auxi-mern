import { useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigationType } from 'react-router';
import { Avatar } from '../components/Avatar.jsx';
import { navigation } from './navigation.js';

// Starts each new page at its top, for the eye and for the keyboard.
function useStartAtTop(mainRef) {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const lastPathname = useRef(pathname);

  useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    mainRef.current.focus({ preventScroll: true });
    // On Back and Forward the browser returns to where the person was.
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [pathname, navigationType, mainRef]);
}

function MenuLink({ label, to, icon: Icon }) {
  return (
    <li className="max-desk:flex-1">
      <NavLink
        to={to}
        end={to === '/'}
        className={({ isActive }) =>
          `flex min-h-11 items-center rounded-desk no-underline max-desk:min-h-13 max-desk:flex-col max-desk:justify-center max-desk:gap-0.5 max-desk:text-[13px] max-desk:leading-tight desk:gap-3 desk:px-3.5 ${
            isActive ? 'bg-ink font-semibold text-white' : 'font-medium hover:bg-ink/10'
          }`
        }
      >
        <Icon aria-hidden="true" size={20} className="shrink-0" />
        {label}
      </NavLink>
    </li>
  );
}

export function AppShell({ account, children }) {
  const mainRef = useRef(null);
  useStartAtTop(mainRef);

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
        <p className="px-3.5 pb-5 text-[28px] font-extrabold max-desk:hidden">Auxi</p>
        <nav aria-label="Main">
          <ul className="flex gap-1.5 desk:flex-col desk:gap-1">
            {navigation.map((item) => (
              <MenuLink key={item.to} {...item} />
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
        className="flex min-w-0 flex-1 flex-col gap-5.5 pt-7.5 pr-[max(clamp(1rem,3vw,2.5rem),env(safe-area-inset-right))] pb-10 pl-[max(clamp(1rem,3vw,2.5rem),env(safe-area-inset-left))] desk:pl-[clamp(1rem,3vw,2.5rem)]"
      >
        {children}
      </main>
    </div>
  );
}
