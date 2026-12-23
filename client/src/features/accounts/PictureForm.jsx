import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { api } from '../../lib/api.js';
import { updateAccount } from './accountCache.js';
import { acceptedPictures, pictureProblem, readPreview } from '../../lib/pictureFile.js';
import { RemovePictureDialog } from './RemovePictureDialog.jsx';

export function PictureForm({ account }) {
  const queryClient = useQueryClient();
  const inputRef = useRef(null);
  const chooseRef = useRef(null);
  // A chosen picture that is not saved yet: { file, preview }.
  const [chosen, setChosen] = useState(null);
  const [result, setResult] = useState(null);
  const [askingToRemove, setAskingToRemove] = useState(false);

  const upload = useMutation({
    mutationFn: async (file) => {
      const body = new FormData();
      body.append('picture', file);
      const { account: saved } = await api('/account/picture', { method: 'PUT', body });
      await updateAccount(queryClient, saved, ['pictureUrl']);
    },
  });

  async function choose(event) {
    const [file] = event.target.files;
    // Lets the same file be chosen again.
    event.target.value = '';
    if (!file) return;

    setChosen(null);
    const message = pictureProblem(file);
    if (message) return setResult({ message });
    try {
      setChosen({ file, preview: await readPreview(file) });
      setResult(null);
    } catch {
      setResult({ message: 'That file could not be opened. Choose another one.' });
    }
  }

  // The pressed button goes away once it is done, so the focus needs a new place.
  // Waits for isPending, because a disabled button cannot take the focus.
  const isDone = Boolean(result?.done) && !upload.isPending;
  useEffect(() => {
    if (isDone) chooseRef.current.focus();
  }, [isDone]);

  function cancel() {
    setChosen(null);
    setResult(null);
    chooseRef.current.focus();
  }

  function save() {
    setResult(null);
    upload.mutate(chosen.file, {
      onSuccess: () => {
        setChosen(null);
        setResult({ done: 'Picture saved.' });
      },
      onError: (error) => setResult({ message: error.message }),
    });
  }

  function askToRemove() {
    setResult(null);
    setAskingToRemove(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar
          name={account.displayName}
          pictureUrl={chosen?.preview ?? account.pictureUrl}
          size={96}
        />
        <div className="flex flex-[1_1_12rem] flex-col gap-2.5">
          <p className="text-sm text-muted">
            {chosen
              ? 'This is how it will look. It is not saved yet.'
              : 'JPG, PNG, WebP or GIF, at most 5 MB.'}
          </p>
          <input
            ref={inputRef}
            type="file"
            hidden
            aria-label="Picture file"
            accept={acceptedPictures}
            onChange={choose}
          />
          <div className="flex flex-wrap gap-2.5">
            {chosen && (
              <Button autoFocus busy={upload.isPending} onClick={save}>
                Save picture
              </Button>
            )}
            <Button
              ref={chooseRef}
              variant="plain"
              disabled={upload.isPending}
              onClick={() => inputRef.current.click()}
            >
              Choose picture
            </Button>
            {chosen && (
              <Button variant="plain" disabled={upload.isPending} onClick={cancel}>
                Cancel
              </Button>
            )}
            {!chosen && account.pictureUrl && (
              <Button variant="plain" onClick={askToRemove}>
                Remove picture
              </Button>
            )}
          </div>
        </div>
      </div>
      <FormResult result={result} />
      {askingToRemove && (
        <RemovePictureDialog
          onClose={() => setAskingToRemove(false)}
          onRemoved={() => {
            setAskingToRemove(false);
            setResult({ done: 'Picture removed.' });
          }}
        />
      )}
    </div>
  );
}
