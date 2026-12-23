import { useRef, useState } from 'react';
import { useAccount } from '../features/accounts/useAccount.js';
import { acceptedPictures, pictureProblem, readPreview } from '../lib/pictureFile.js';
import { Button } from './Button.jsx';

// Lets the person choose a picture for something that is not saved yet. `chosen` is
// { file, preview } or null; `currentUrl` is the picture that is there now, if any.
export function PictureInput({ chosen, currentUrl, onChoose, onRemove, disabled }) {
  const inputRef = useRef(null);
  const [problem, setProblem] = useState(null);
  const { account } = useAccount();
  const shown = chosen?.preview ?? currentUrl;

  async function choose(event) {
    const [file] = event.target.files;
    // Lets the same file be chosen again.
    event.target.value = '';
    if (!file) return;
    const message = pictureProblem(file);
    setProblem(message);
    if (message) return;
    try {
      onChoose({ file, preview: await readPreview(file) });
    } catch {
      setProblem('That file could not be opened. Choose another one.');
    }
  }

  if (account.demoEndsAt) return <p className="text-sm">A demo can&apos;t take pictures.</p>;

  return (
    <div role="group" aria-label="Picture" className="flex flex-col gap-2.5">
      {shown && (
        <img
          src={shown}
          alt="The chosen picture"
          className="max-h-52 w-fit max-w-full rounded-desk border-2 border-ink object-contain"
        />
      )}
      <input
        ref={inputRef}
        type="file"
        hidden
        aria-label="Picture file"
        accept={acceptedPictures}
        onChange={choose}
      />
      <div className="flex flex-wrap items-center gap-2.5">
        <Button variant="plain" disabled={disabled} onClick={() => inputRef.current.click()}>
          {shown ? 'Change picture' : 'Add a picture'}
        </Button>
        {shown && (
          <Button variant="plain" disabled={disabled} onClick={onRemove}>
            Remove picture
          </Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="font-medium">
          {problem}
        </p>
      )}
    </div>
  );
}
