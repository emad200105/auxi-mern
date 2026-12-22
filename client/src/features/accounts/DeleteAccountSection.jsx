import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { Panel } from '../../components/Panel.jsx';
import { DeleteAccountDialog } from './DeleteAccountDialog.jsx';

export function DeleteAccountSection({ account }) {
  const [open, setOpen] = useState(false);

  return (
    <Panel title="Delete account">
      <p>You will be asked to confirm first.</p>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Delete account
      </Button>
      {open && <DeleteAccountDialog account={account} onClose={() => setOpen(false)} />}
    </Panel>
  );
}
