import { useMutation } from '@tanstack/react-query';
import { Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { Panel } from '../../components/Panel.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { api } from '../../lib/api.js';
import { useRefreshSocial } from './useRefreshSocial.js';
import { useBlocked } from './usePeople.js';

export function BlockedSection() {
  const query = useBlocked();
  const refresh = useRefreshSocial();
  const unblock = useMutation({
    mutationFn: async (person) => {
      await api(`/people/${person.id}/block`, { method: 'DELETE' });
      await refresh();
    },
  });

  return (
    <Panel title="Blocked people">
      <Loaded query={query} loading="Getting the list">
        {(people) =>
          people.length === 0 ? (
            <p>You have not blocked anyone.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {people.map((person) => (
                <li key={person.id} className="flex flex-wrap items-center gap-3">
                  <Avatar name={person.name} pictureUrl={person.pictureUrl} />
                  <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{person.name}</span>
                  <Button
                    variant="plain"
                    aria-label={`Unblock ${person.name}`}
                    busy={unblock.isPending && unblock.variables.id === person.id}
                    onClick={() => unblock.mutate(person)}
                  >
                    Unblock
                  </Button>
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
      {unblock.error && <StatusMessage kind="error">{unblock.error.message}</StatusMessage>}
    </Panel>
  );
}
