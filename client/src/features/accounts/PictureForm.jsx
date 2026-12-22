import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { FormResult } from '../../components/FormResult.jsx';
import { api } from '../../lib/api.js';
import { saveAccount } from './accountCache.js';
import { acceptedPictures, pictureProblem, readPreview } from './pictureFile.js';

export function PictureForm({ account }) {
  const queryClient = useQueryClient();
  const inputRef = useRef(null);
  const chooseRef = useRef(null);
  // A chosen picture that is not saved yet: { file, preview }.
  const [chosen, setChosen] = useState(null);
  const [result, setResult] = useState(null);

  const change = useMutation({
    mutationFn: async (request) => {
      const { account: saved } = await api('/account/picture', request);
      await saveAccount(queryClient, saved);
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
  const isDone = Boolean(result?.done) && !change.isPending;
  useEffect(() => {
    if (isDone) chooseRef.current.focus();
  }, [isDone]);

  function cancel() {
    setChosen(null);
    setResult(null);
    chooseRef.current.focus();
  }

  function send(request, done) {
    setResult(null);
    change.mutate(request, {
      onSuccess: () => {
        setChosen(null);
        setResult({ done });
      },
      onError: (error) => setResult({ message: error.message }),
    });
  }

  function save() {
    const body = new FormData();
    body.append('picture', chosen.file);
    send({ method: 'PUT', body }, 'Picture saved.');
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
              <Button autoFocus busy={change.isPending} onClick={save}>
                Save picture
              </Button>
            )}
            <Button
              ref={chooseRef}
              variant="plain"
              disabled={change.isPending}
              onClick={() => inputRef.current.click()}
            >
              Choose picture
            </Button>
            {chosen && (
              <Button variant="plain" disabled={change.isPending} onClick={cancel}>
                Cancel
              </Button>
            )}
            {!chosen && account.pictureUrl && (
              <Button
                variant="plain"
                busy={change.isPending}
                onClick={() => send({ method: 'DELETE' }, 'Picture removed.')}
              >
                Remove picture
              </Button>
            )}
          </div>
        </div>
      </div>
      <FormResult result={result} done={result?.done} />
    </div>
  );
}
