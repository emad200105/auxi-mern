// For lists that load in parts. The server says how many there are in all, as `count`.
export const nextSkip = (name) => (lastPart, parts) => {
  const loaded = parts.reduce((total, part) => total + part[name].length, 0);
  return lastPart[name].length > 0 && loaded < lastPart.count ? loaded : undefined;
};
