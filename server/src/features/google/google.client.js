import { createHash, randomBytes } from 'node:crypto';

const loginAddress = 'https://accounts.google.com/o/oauth2/v2/auth';
const tokenAddress = 'https://oauth2.googleapis.com/token';
const issuers = ['https://accounts.google.com', 'accounts.google.com'];

const random = () => randomBytes(32).toString('base64url');

// The part that talks to Google, following OpenID Connect. Null if it is not set up.
export function createGoogle({ googleClientId, googleClientSecret, appOrigin }) {
  if (!googleClientId) return null;
  const redirectUri = `${appOrigin}/api/google/callback`;

  return {
    // Gives the address to send the person to, and the secrets to keep until they are back.
    // `state` shows that the answer belongs to this browser, `nonce` that the token was
    // made for this login, and `verifier` that whoever brings the code also asked for it.
    begin() {
      const secrets = { state: random(), nonce: random(), verifier: random() };
      const query = new URLSearchParams({
        client_id: googleClientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state: secrets.state,
        nonce: secrets.nonce,
        code_challenge: createHash('sha256').update(secrets.verifier).digest('base64url'),
        code_challenge_method: 'S256',
        // So people with several Google accounts can choose.
        prompt: 'select_account',
      });
      return { url: `${loginAddress}?${query}`, secrets };
    },

    // Trades the code for who the person is: { id, email, isVerified, name }.
    async finish(code, { nonce, verifier }) {
      const response = await fetch(tokenAddress, {
        method: 'POST',
        body: new URLSearchParams({
          code,
          client_id: googleClientId,
          client_secret: googleClientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          code_verifier: verifier,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`Google refused the code (${response.status})`);
      const { id_token: token } = await response.json();
      // It came straight from Google over HTTPS, so its signature need not be checked.
      const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'));
      const isValid =
        issuers.includes(claims.iss) &&
        claims.aud === googleClientId &&
        claims.nonce === nonce &&
        claims.exp * 1000 > Date.now();
      if (!isValid) throw new Error('Google sent a token that is not for this login');
      return {
        id: claims.sub,
        email: claims.email,
        isVerified: claims.email_verified === true,
        name: claims.name ?? '',
      };
    },
  };
}
