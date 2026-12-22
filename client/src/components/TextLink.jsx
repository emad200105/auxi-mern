import { Link } from 'react-router';

// A link inside or beside text, with room around it for a finger.
export function TextLink(props) {
  return (
    <Link
      {...props}
      className="inline-flex min-h-11 items-center rounded-desk font-semibold underline underline-offset-3 hover:bg-grey"
    />
  );
}
