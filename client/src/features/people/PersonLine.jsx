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
      <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{person.name}</span>
      {children}
    </Link>
  );
}
