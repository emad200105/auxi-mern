import { Panel } from '../../components/Panel.jsx';
import { usePageTitle } from '../../lib/usePageTitle.js';

export function SettingsPage() {
  usePageTitle('Settings');

  return (
    <>
      <h1 className="text-[32px] leading-[1.1] font-extrabold desk:text-[38px]">Settings</h1>
      <Panel title="Your account">
        <p>You can’t change your account here yet.</p>
      </Panel>
    </>
  );
}
