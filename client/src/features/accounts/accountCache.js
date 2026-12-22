import { api } from '../../lib/api.js';

// Under this key the cache holds { account }. When nobody is logged in, account is
// null and there may also be:
//   notice     what the login page tells the person who just left
//   onPurpose  true if they logged out or deleted the account themselves
export const accountKey = ['account'];

const loggedOutNotice = "You've been logged out. Log in to carry on.";

// Everything else in the cache belongs to the person who was logged in.
function forgetOtherData(queryClient) {
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== accountKey[0] });
}

async function store(queryClient, state) {
  // An answer that is still on its way is older than this, so it must not replace it.
  await queryClient.cancelQueries({ queryKey: accountKey });
  queryClient.setQueryData(accountKey, state);
}

export function saveAccount(queryClient, account) {
  return store(queryClient, { account });
}

// For logging out and for deleting the account.
export async function leaveAccount(queryClient, notice) {
  await store(queryClient, { account: null, onPurpose: true, notice });
  forgetOtherData(queryClient);
}

// For a login that ended without the person asking for it.
export async function endSession(queryClient) {
  await store(queryClient, { account: null, notice: loggedOutNotice });
  forgetOtherData(queryClient);
}

// The query that asks the server who is logged in.
export async function fetchAccount({ client }) {
  let account = null;
  try {
    ({ account } = await api('/account'));
  } catch (error) {
    if (error.code !== 'not_logged_in') throw error;
  }

  // Another tab may have logged out, or logged in as someone else.
  const previous = client.getQueryData(accountKey)?.account;
  const personLeft = previous && previous.id !== account?.id;
  if (personLeft) forgetOtherData(client);
  return { account, notice: personLeft && !account ? loggedOutNotice : undefined };
}
