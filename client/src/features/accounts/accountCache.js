import { api, cancelRequests } from '../../lib/api.js';

// Under this key the cache holds { account }. When nobody is logged in, account is
// null and there may also be:
//   notice     what the login page tells the person who just left
//   onPurpose  true if they logged out or deleted the account themselves
export const accountKey = ['account'];

const loggedOutNotice = "You've been logged out. Log in to carry on.";
const demoOverNotice = 'The demo is over. You can open a new one.';

// Whenever another person, or nobody, takes the place of the one who was logged in,
// that person's requests and data go.
//
// `staysFor` is the id of someone whose unsaved texts may stay: these have it in their key.
function forgetPrevious(queryClient, nextAccount, staysFor = nextAccount?.id) {
  const previous = queryClient.getQueryData(accountKey)?.account;
  if (previous?.id === nextAccount?.id) return;
  cancelRequests();
  const isUnsaved = ([kind, owner]) => ['draft', 'outbox'].includes(kind) && owner === staysFor;
  queryClient.removeQueries({
    predicate: ({ queryKey }) => queryKey[0] !== accountKey[0] && !isUnsaved(queryKey),
  });
}

// Every change to the account in the cache goes through here. `getNext` receives what
// the cache holds at that moment.
async function store(queryClient, getNext) {
  // An account check that is still on its way is older than this change.
  await queryClient.cancelQueries({ queryKey: accountKey });
  const next = getNext(queryClient.getQueryData(accountKey));
  forgetPrevious(queryClient, next.account);
  queryClient.setQueryData(accountKey, next);
}

// After logging in or registering.
export function startSession(queryClient, account) {
  return store(queryClient, () => ({ account }));
}

// After saving part of the account. Saves can overlap, so the rest of this answer may
// be older than what is shown: only the named `fields` are taken from it.
export function updateAccount(queryClient, saved, fields) {
  return store(queryClient, (current) => {
    // Another window logged in as someone else, so this is a whole new account.
    if (current.account?.id !== saved.id) return { account: saved };
    const changes = Object.fromEntries(fields.map((field) => [field, saved[field]]));
    return { account: { ...current.account, ...changes } };
  });
}

// After something has earned points. Answers can overtake each other, and the points only
// ever go up, so the higher number is the newer one.
export function addEarnedPoints(queryClient, total) {
  queryClient.setQueryData(accountKey, (current) =>
    current?.account && total > current.account.points
      ? { ...current, account: { ...current.account, points: total } }
      : current,
  );
}

// After logging out or deleting the account `leaving`.
export async function leaveAccount(queryClient, leaving, notice) {
  const { account } = queryClient.getQueryData(accountKey);
  // The answer came so late that someone else has logged in. Only the server knows
  // which of the two the browser is left with.
  if (account && account.id !== leaving.id) return recheckAccount(queryClient);
  await store(queryClient, () => ({ account: null, onPurpose: true, notice }));
}

// Asks the server again who is logged in. Several calls at once ask only once.
export function checkAccount(queryClient) {
  return queryClient.invalidateQueries({ queryKey: accountKey }, { cancelRefetch: false });
}

// The same after the login itself changed: a check that is already running was sent
// with the old login, so a new one takes its place.
export function recheckAccount(queryClient) {
  return queryClient.invalidateQueries({ queryKey: accountKey });
}

// The query behind useAccount.
export async function fetchAccount({ client, signal }) {
  let account = null;
  try {
    ({ account } = await api('/account'));
  } catch (error) {
    if (error.code !== 'not_logged_in') throw error;
  }
  // A cancelled check is out of date and must not change anything.
  signal.throwIfAborted();

  // Another tab may have logged out, or logged in as someone else.
  const current = client.getQueryData(accountKey);
  // Someone whose login ended without their doing finds their texts again.
  forgetPrevious(client, account, account ? account.id : current?.account?.id);
  if (account) return { account };
  if (current?.account) {
    return { account: null, notice: current.account.demoEndsAt ? demoOverNotice : loggedOutNotice };
  }
  // Still nobody, so the login page keeps its notice.
  return current ?? { account: null };
}
