import { Button } from '../../components/Button.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { useOpenDemo } from './useDemo.js';

export function DemoButton() {
  const open = useOpenDemo();
  return (
    <>
      <Button variant="yellow" className="w-full" busy={open.isPending} onClick={() => open.mutate()}>
        Try the demo
      </Button>
      {open.error && <StatusMessage kind="error">{open.error.message}</StatusMessage>}
    </>
  );
}
