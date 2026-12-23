import { Link } from 'react-router';
import { PageHeading } from '../components/PageHeading.jsx';
import { usePageTitle } from '../lib/usePageTitle.js';
import { navigation } from './navigation.js';

// The pages of one group, for phones. See navigation.js.
export function HubPage({ group }) {
  const { label: title } = navigation.find(({ hubOf }) => hubOf === group);
  usePageTitle(title);

  return (
    <>
      <PageHeading>{title}</PageHeading>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4">
        {navigation
          .filter((item) => item.group === group)
          .map(({ label, to, icon: Icon }) => (
            <li key={to} className="flex">
              <Link
                to={to}
                className="flex min-h-18 flex-1 items-center gap-4 rounded-desk border-2 border-ink p-4 text-xl font-bold no-underline hover:bg-grey"
              >
                <Icon aria-hidden="true" size={26} className="shrink-0" />
                {label}
              </Link>
            </li>
          ))}
      </ul>
    </>
  );
}
