import { Link } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';

// The picture and name of a person, leading to their page.
export function PersonLine({ person, children }) {
  return (
    <Link
      to={`/people/${person.id}`}
      className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-desk p-1 no-underline hover:bg-grey"
    >
      <Avatar name={person.name} pictureUrl={person.pictureUrl} />
      {/* What comes after the name goes below it where there is no room for both. */}
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
        <span className="font-semibold wrap-anywhere">{person.name}</span>
        {children}
      </span>
    </Link>
  );
}
