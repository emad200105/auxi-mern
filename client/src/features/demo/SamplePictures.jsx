import { useMutation, useQueryClient } from '@tanstack/react-query';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { api } from '../../lib/api.js';
import { updateAccount } from '../accounts/accountCache.js';

const pictures = [
  { name: 'lamp', label: 'Lamp' },
  { name: 'mug', label: 'Mug' },
  { name: 'book', label: 'Book' },
  { name: 'pencil', label: 'Pencil' },
];

// In place of uploading, which a demo does not allow.
export function SamplePictures({ account }) {
  const queryClient = useQueryClient();
  const choose = useMutation({
    mutationFn: async (name) => {
      const { account: saved } = await api('/demo/picture', { method: 'PUT', body: { name } });
      await updateAccount(queryClient, saved, ['pictureUrl']);
    },
  });
  return (
    <div className="flex flex-col gap-2.5">
      <p>A demo can&apos;t take pictures of your own. Choose one of these:</p>
      <div role="group" aria-label="Profile picture" className="flex flex-wrap gap-3">
        {pictures.map(({ name, label }) => {
          const url = `/demo/${name}.svg`;
          const isChosen = account.pictureUrl === url;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={isChosen}
              onClick={() => choose.mutate(name)}
              className={`overflow-hidden rounded-desk border-2 border-ink ${isChosen ? 'outline-3 outline-offset-2 outline-ink' : ''}`}
            >
              <img src={url} alt={label} width={64} height={64} />
            </button>
          );
        })}
      </div>
      {choose.error && <StatusMessage kind="error">{choose.error.message}</StatusMessage>}
    </div>
  );
}
