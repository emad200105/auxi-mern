import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { usePageTitle } from '../../lib/usePageTitle.js';

export function SettingsPage() {
  usePageTitle('Settings');

  return (
    <>
      <PageHeading>Settings</PageHeading>
      <Panel title="Your account">
        <p>You can’t change your account here yet.</p>
      </Panel>
    </>
  );
}
