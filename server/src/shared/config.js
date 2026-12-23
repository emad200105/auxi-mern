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
  // Render tells the server its own address.
  const value =
    env.APP_ORIGIN || env.RENDER_EXTERNAL_URL || (isProduction ? '' : 'http://localhost:5173');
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

// Like cloudinary://key:secret@name, as Cloudinary shows it. Null if there is none.
function readCloudinary(value) {
  if (!value) return null;
  const url = URL.parse(value);
  if (url?.protocol !== 'cloudinary:' || !url.username || !url.password || !url.hostname) {
    throw new Error('CLOUDINARY_URL must look like cloudinary://key:secret@name');
  }
  return {
    cloudName: url.hostname,
    apiKey: decodeURIComponent(url.username),
    apiSecret: decodeURIComponent(url.password),
  };
}

function readGoogle({ GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET }) {
  if (Boolean(GOOGLE_CLIENT_ID) !== Boolean(GOOGLE_CLIENT_SECRET)) {
    throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET only work together');
  }
  return {
    googleClientId: GOOGLE_CLIENT_ID || null,
    googleClientSecret: GOOGLE_CLIENT_SECRET || null,
  };
}

// How many servers a request passes before it gets here. Each adds the address it came from,
// and trusting too many would let a visitor make one up.
function readProxyCount(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 0 || count > 10) {
    throw new Error('PROXY_COUNT must be a whole number from 0 to 10');
  }
  return count;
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
    proxyCount: readProxyCount(env.PROXY_COUNT || 1),
    mongoUrl: required(env, 'MONGO_URL'),
    sessionSecret: readSessionSecret(env, isProduction),
    appOrigin: appUrl.origin,
    secureCookies,
    attemptLimits,
    // How long the made-up people in a demo take to answer.
    demoAnswerMs: 1500,
    ...readGoogle(env),
    cloudinary: readCloudinary(env.CLOUDINARY_URL),
    uploadDir: path.resolve(rootDir, env.UPLOAD_DIR || 'uploads'),
  };
}
