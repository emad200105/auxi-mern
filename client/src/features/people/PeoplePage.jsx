import { useState } from 'react';
import { Choice } from '../../components/Choice.jsx';
import { Field } from '../../components/Field.jsx';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { useSettled } from '../../lib/useSettled.js';
import { PersonLine } from './PersonLine.jsx';
import { Ranking } from './Ranking.jsx';
import { usePeopleSearch } from './usePeople.js';

export function PeoplePage() {
  usePageTitle('People');
  const [typed, setTyped] = useState('');
  const search = useSettled(typed.trim());
  const found = usePeopleSearch(search);
  const [of, setOf] = useState('following');

  return (
    <>
      <PageHeading>People</PageHeading>
      <div className="flex flex-wrap items-start gap-5.5">
        <div className="min-w-0 flex-[1_1_20rem]">
          <Panel title="Find someone">
            <Field
              label="Display name"
              name="search"
              type="search"
              autoComplete="off"
              maxLength={24}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
            {search && (
              <Loaded query={found} loading="Looking">
                {(people) =>
                  people.length > 0 ? (
                    <ul aria-label="People found" className="flex flex-col">
                      {people.map((person) => (
                        <li key={person.id} className="flex">
                          <PersonLine person={person} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>Nobody has this in their name.</p>
                  )
                }
              </Loaded>
            )}
          </Panel>
        </div>
        <div className="min-w-0 flex-[2_1_24rem]">
          <Panel title="Ranking">
            <Choice
              label="Who is in the ranking"
              options={[
                { value: 'following', label: 'Following' },
                { value: 'everyone', label: 'Everyone' },
              ]}
              value={of}
              onChange={setOf}
            />
            <Ranking of={of} />
          </Panel>
        </div>
      </div>
    </>
  );
}
