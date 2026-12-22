import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('../../..', import.meta.url));
const localHosts = ['localhost', '127.0.0.1'];

function required(env, name) {
  if (!env[name]) throw new Error(`${name} is required. See .env.example.`);
  return env[name];
}

// The login cookie is only as safe as the secret that signs it.
function readSessionSecret(env, isProduction) {
  const secret = required(env, 'SESSION_SECRET');
  if (isProduction && secret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters long in production');
  }
  return secret;
}

function readAppOrigin(env, isProduction) {
  const value = env.APP_ORIGIN || (isProduction ? '' : 'http://localhost:5173');
  const url = URL.parse(value);
  if (!url || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('APP_ORIGIN must be an address such as https://example.com');
  }
  return url;
}

function readPort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a whole number from 1 to 65535');
  }
  return port;
}

export function loadConfig(env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const appUrl = readAppOrigin(env, isProduction);
  const isLocal = localHosts.includes(appUrl.hostname);
  const secureCookies = appUrl.protocol === 'https:';
  const attemptLimits = env.ATTEMPT_LIMITS !== 'off';

  // Plain http would send the login cookie readable over the network.
  if (isProduction && !secureCookies && !isLocal) {
    throw new Error('APP_ORIGIN must start with https:// in production');
  }
  // Only the browser tests need this, so a real site can never run without limits.
  if (!attemptLimits && !isLocal) {
    throw new Error('ATTEMPT_LIMITS=off is only allowed on localhost');
  }

  return {
    nodeEnv,
    isProduction,
    port: readPort(env.PORT || 4000),
    mongoUrl: required(env, 'MONGO_URL'),
    sessionSecret: readSessionSecret(env, isProduction),
    appOrigin: appUrl.origin,
    secureCookies,
    attemptLimits,
    uploadDir: path.resolve(rootDir, env.UPLOAD_DIR || 'uploads'),
  };
}
