import { useState } from 'react';

// Hidden from screen readers: the person's name is always written beside it.
export function Avatar({ name, pictureUrl, size = 40 }) {
  const [brokenUrl, setBrokenUrl] = useState(null);
  const showPicture = pictureUrl && pictureUrl !== brokenUrl;
  const [firstLetter = ''] = name;

  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
      className="grid shrink-0 place-items-center overflow-hidden rounded-desk border-2 border-ink bg-sky leading-none font-bold text-ink"
    >
      {showPicture ? (
        <img
          src={pictureUrl}
          alt=""
          onError={() => setBrokenUrl(pictureUrl)}
          className="size-full object-cover"
        />
      ) : (
        firstLetter.toUpperCase()
      )}
    </span>
  );
}
