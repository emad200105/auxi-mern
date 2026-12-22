// Tells a password manager which account the passwords in the same form belong to.
export function HiddenUsername({ email }) {
  return <input type="text" autoComplete="username" value={email ?? ''} readOnly hidden />;
}
