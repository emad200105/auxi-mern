// The same items in a random order, in a new list.
export function shuffled(list) {
  const result = [...list];
  // From the back, each place gets a random one of the items that are still left.
  for (let last = result.length - 1; last > 0; last--) {
    const pick = Math.floor(Math.random() * (last + 1));
    [result[last], result[pick]] = [result[pick], result[last]];
  }
  return result;
}
