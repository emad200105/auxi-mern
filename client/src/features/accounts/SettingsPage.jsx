import { PageHeading } from '../../components/PageHeading.jsx';
import { Panel } from '../../components/Panel.jsx';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { SamplePictures } from '../demo/SamplePictures.jsx';
import { GoogleSection } from '../google/GoogleSection.jsx';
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
  const isDemo = Boolean(account.demoEndsAt);

  return (
    <>
      <header className="flex flex-col gap-1.5">
        <PageHeading>Settings</PageHeading>
        <p className="wrap-anywhere">
          Logged in as <strong>{account.displayName}</strong>
          {account.email && `, ${account.email}`}
        </p>
      </header>

      {/* Side by side where both columns fit, otherwise one below the other. */}
      <div className="flex flex-wrap items-start gap-5.5">
        <div className="min-w-0 flex-[1_1_22rem]">
          <Panel title="Profile">
            {isDemo ? <SamplePictures account={account} /> : <PictureForm account={account} />}
            <ProfileForm account={account} />
          </Panel>
        </div>
        <div className="flex min-w-0 flex-[1_1_22rem] flex-col gap-5.5">
          {/* A demo has no login to change. Its banner is the way out. */}
          {!isDemo && <PasswordSection account={account} />}
          {!isDemo && <GoogleSection account={account} />}
          <BlockedSection />
          {!isDemo && <LogOutSection account={account} />}
          {!isDemo && <DeleteAccountSection account={account} />}
        </div>
      </div>
    </>
  );
}
