import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { announce } from '../lib/announce.js';
import { onNotice } from '../lib/notices.js';

const shownFor = 6000;

// Above the page, so it never moves anything. It takes no focus, and goes by itself.
export function Notices() {
  const [notice, setNotice] = useState(null);

  // A new object each time, so that the same text twice counts as two.
  useEffect(() => onNotice((text) => setNotice({ text })), []);
  useEffect(() => {
    if (!notice) return;
    const silence = announce(notice.text);
    // The time only counts once the page is in view.
    let timer;
    function begin() {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', begin);
      timer = setTimeout(() => setNotice(null), shownFor);
    }
    document.addEventListener('visibilitychange', begin);
    begin();
    return () => {
      silence();
      document.removeEventListener('visibilitychange', begin);
      clearTimeout(timer);
    };
  }, [notice]);

  if (!notice) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] desk:justify-end desk:p-6">
      <div className="pointer-events-auto flex max-w-100 items-center gap-2 rounded-desk border-2 border-ink bg-yellow py-1 pr-1 pl-4">
        <p className="font-semibold">{notice.text}</p>
        <button
          type="button"
          aria-label="Close message"
          onClick={() => setNotice(null)}
          className="grid size-11 shrink-0 place-items-center rounded-desk hover:bg-ink/10"
        >
          <X aria-hidden="true" size={18} />
        </button>
      </div>
    </div>
  );
}
