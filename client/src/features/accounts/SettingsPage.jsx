import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { BlockedSection } from '../people/BlockedSection.jsx';
import { DeleteAccountSection } from './DeleteAccountSection.jsx';
import { LogOutSection } from './LogOutSection.jsx';
import { PasswordSection } from './PasswordSection.jsx';
import { PictureForm } from './PictureForm.jsx';
import { ProfileForm } from './ProfileForm.jsx';
import { useAccount } from './useAccount.js';

export function SettingsPage() {
  usePageTitle('Settings');
  const { account } = useAccount();

  return (
    <>
      <header className="flex flex-col gap-1.5">
        <PageHeading>Settings</PageHeading>
        <p className="wrap-anywhere">
          Logged in as <strong>{account.displayName}</strong>, {account.email}
        </p>
      </header>

      {/* Side by side where both columns fit, otherwise one below the other. */}
      <div className="flex flex-wrap items-start gap-5.5">
        <div className="min-w-0 flex-[1_1_22rem]">
          <Panel title="Profile">
            <PictureForm account={account} />
            <ProfileForm account={account} />
          </Panel>
        </div>
        <div className="flex min-w-0 flex-[1_1_22rem] flex-col gap-5.5">
          <PasswordSection account={account} />
          <BlockedSection />
          <LogOutSection account={account} />
          <DeleteAccountSection account={account} />
        </div>
      </div>
    </>
  );
}
