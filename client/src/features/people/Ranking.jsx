import { Loaded } from '../../components/Loaded.jsx';
import { counted } from '../../lib/counted.js';
import { PersonLine } from './PersonLine.jsx';
import { useRanking } from './usePeople.js';

// `limit` is for a short version, such as on Home.
export function Ranking({ of, limit = Infinity }) {
  const query = useRanking(of);
  return (
    <Loaded query={query} loading="Getting the ranking">
      {({ people, own }) => {
        const shown = people.slice(0, limit);
        return (
          <>
            <ol aria-label="Ranking" className="flex flex-col">
              {shown.map(({ rank, person, isSelf }) => (
                <li
                  key={person.id}
                  className={`flex items-center gap-2 border-t-2 border-ink py-1.5 first:border-t-0 ${isSelf ? 'bg-yellow' : ''}`}
                >
                  <span className="w-9 shrink-0 text-center text-lg font-bold">{rank}</span>
                  <PersonLine person={person}>
                    <span className="shrink-0 text-sm">
                      {isSelf && 'You, '}
                      {counted(person.points, 'point')}
                    </span>
                  </PersonLine>
                </li>
              ))}
            </ol>
            {!shown.some(({ isSelf }) => isSelf) && (
              <p className="font-semibold">{`Your place: ${own.rank}, with ${counted(own.points, 'point')}.`}</p>
            )}
          </>
        );
      }}
    </Loaded>
  );
}
