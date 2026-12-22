# Step 1: Foundation and Accounts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Java app on the working branch with a running MERN app where people can register, log in, manage their settings and delete their account, in the Study desk look.

**Architecture:** One repo, npm workspaces: `client` (React website) and `server` (Express API). Login state lives in MongoDB and the browser holds only an httpOnly cookie. Both sides are grouped by feature; rules sit in `*.service.js`, and routes only handle the request and reply.

**Tech Stack:** Node 22, React 19, Vite 8, React Router 8, TanStack Query 5, Tailwind CSS 4, Express 5, Mongoose 9, Zod 4, Vitest 5, Playwright, MongoDB 8.

**Spec:** `docs/superpowers/specs/2026-12-22-auxi-mern-rebuild-design.md` (sections 4, 5.1, 6, 7 and step 1 of section 8)

## Global Constraints

- JavaScript only (ES modules), no TypeScript. Node `>=22.22.0` in `engines`.
- App name on every screen: **Auxi**.
- Colours: ink `#1b1a22`, yellow `#ffd23f`, coral `#ff7a59`, sky `#bfe0ff`, light grey `#eceaf2`, white. Text on every colour is ink; white text only on ink.
- 2px ink outlines, 8px corners. Offset shadows only on flashcards, so none in this step.
- Font Gabarito, bundled with the app, system fallback.
- Works from 360px wide, by keyboard, with 4.5:1 text contrast and reduced motion respected. Touch targets at least 44px.
- Every screen has loading, empty and error states.
- Display name: 3 to 24 characters, unique ignoring capitals. Password: at least 8 characters. Email: unique ignoring capitals, shown only to its owner.
- Pictures: JPG, PNG, WebP or GIF, at most 5 MB, checked by content.
- Every user has a `space`; real users have `"main"`.
- Errors always look like `{ error: { code, message, fields? } }`, where `fields` maps a field name to a message.
- No secrets in the repo; `.env.example` holds names only.
- `main` is never changed.
- Commit messages end with the attribution lines given in the session.
- `@playwright/test` is pinned to exactly `1.63.0`, matching the browser installed in the build environment.

## Review Focus

1. **Two people register the same name or email at the same moment:** one succeeds, the other gets a normal "already taken" message, not a crash. Pinned in Task 3.
2. **Email typed with capitals or spaces at login:** still logs in. Pinned in Task 3.
3. **A session whose account was deleted on another device:** treated as logged out, not a server error. Pinned in Task 5.
4. **A picture that is really another file type, or too large:** a clear message, and the old picture stays. Pinned in Task 4.
5. **Server unreachable while submitting a form:** a retry message, with typed values kept. Pinned in Task 7.

## File Map

```
package.json                     workspaces and shared commands
docker-compose.yml               local MongoDB
.env.example  .gitignore  eslint.config.js  README.md
.github/workflows/test.yml       tests on each push
playwright.config.js
e2e/accounts.spec.js
server/
  vitest.config.js
  src/index.js                   connect to the database, then listen
  src/app.js                     createApp: middleware, routes, error handler
  src/shared/config.js           read and check environment variables
  src/shared/errors.js           AppError and the error handler
  src/shared/validate.js         validateBody
  src/shared/session.js          session middleware
  src/shared/requireUser.js      login check
  src/shared/sameOrigin.js       reject changes sent from other sites
  src/shared/limits.js           attempt limits
  src/shared/pictures.js         check, resize, save and delete pictures
  src/features/accounts/         user.model, accounts.schemas, accounts.service, accounts.routes
  test/helpers.js                test app, clean database, registered agent
client/
  index.html  vite.config.js
  src/main.jsx  src/App.jsx  src/styles.css
  src/lib/api.js                 fetch wrapper
  src/components/                Button, Field, Panel, Dialog, Avatar, StatusMessage
  src/layout/                    AppShell, navigation.js
  src/features/accounts/         useAccount, LoginPage, RegisterPage, SettingsPage and its sections, RequireAccount
  src/features/home/HomePage.jsx
```

---

### Task 1: Preserve the Java version and set up the new project

**Files:**
- Delete: `src/`, `pom.xml`, `mvnw`, `mvnw.cmd`, `.idea/`, `mysql-connector-j-8.3.0/`, `cve-assessment-results.json`
- Create: root config files, `server/src/{index,app}.js`, `server/src/shared/{config,errors}.js`, `server/vitest.config.js`, `server/test/helpers.js`
- Test: `server/test/app.test.js`

**Interfaces:**
- Produces: `createApp({ config, mongoClient }) -> express app`; `loadConfig(env) -> { nodeEnv, port, mongoUrl, sessionSecret, appOrigin, uploadDir }`; `class AppError(status, code, message, fields?)`; test helper `startTestApp() -> { app, close, clear }`.

- [ ] **Step 1: Keep the original**

```bash
git fetch origin main
git branch java-original origin/main
git push -u origin java-original
git ls-remote origin java-original
```

Expected: the remote shows `java-original` at the same commit as `origin/main`. **Do not go to step 2 until it does.**

- [ ] **Step 2: Remove the old files** with `git rm -r`, using the Delete list above. `docs/` and `README.md` stay. Commit: `Remove the Java version (kept on java-original)`.

- [ ] **Step 3: Create the workspace.** Root scripts:

| Command | Does |
|---|---|
| `npm run dev` | server on port 4000 and website on 5173 together |
| `npm test` | all server and client tests |
| `npm run test:e2e` | Playwright |
| `npm run lint` | ESLint |
| `npm run build`, `npm start` | build the website; run the server, which serves it |

`docker-compose.yml` runs `mongo:8` on `127.0.0.1:27017` with a named volume. `.env.example` names: `NODE_ENV, PORT, MONGO_URL, SESSION_SECRET, APP_ORIGIN, UPLOAD_DIR`. `.gitignore` covers `node_modules`, `.env`, `dist`, `uploads`, `test-results`, `playwright-report`.

- [ ] **Step 4: Write the failing tests**

```js
test('health check answers', async () => {
  const res = await request(app).get('/api/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ok: true });
});
test('unknown API address gives the standard error', async () => {
  const res = await request(app).get('/api/nope');
  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe('not_found');
});
test('unexpected errors hide their details', async () => {
  // a test-only route that throws new Error('secret detail')
  expect(res.status).toBe(500);
  expect(res.body.error.code).toBe('server_error');
  expect(JSON.stringify(res.body)).not.toContain('secret detail');
});
test('config refuses to start without a session secret', () => {
  expect(() => loadConfig({ MONGO_URL: 'mongodb://x' })).toThrow(/SESSION_SECRET/);
});
```

`startTestApp` uses `TEST_MONGO_URL` (default `mongodb://127.0.0.1:27017`) with a random database name for each test file, dropped on `close`, so files can run in parallel.

- [ ] **Step 5: Run** `npm test -w server`. Expected: FAIL, modules missing.
- [ ] **Step 6: Implement** the files above. `app.js` uses Helmet and a 100 KB JSON limit. In production it serves `client/dist` and answers non-API addresses with `index.html`. It trusts one proxy in production, which Render needs.
- [ ] **Step 7: Run** `npm test -w server` and `npm run lint`. Expected: PASS.
- [ ] **Step 8: Commit** `Set up the MERN project`.

### Task 2: Sessions and request protection

**Files:**
- Create: `server/src/shared/{session,requireUser,sameOrigin,limits,validate}.js`
- Modify: `server/src/app.js`
- Test: `server/test/protection.test.js`

**Interfaces:**
- Produces: `sessionMiddleware({ config, mongoClient })`; `requireUser` (sets `req.user`, otherwise 401 `not_logged_in`); `sameOrigin(config)`; `attemptLimit({ windowMs, max })` (429 `too_many_attempts`); `validateBody(schema)` (replaces `req.body` with the parsed value, otherwise 400 `invalid_input` with `fields`); `logIn(req, userId) -> Promise`; `logOut(req, res) -> Promise`.

- [ ] **Step 1: Write the failing tests**, using small test-only routes:

```js
test('a change sent from another site is refused', async () => {
  const res = await request(app).post('/test/echo').set('Origin', 'https://evil.example').send({});
  expect(res.status).toBe(403);
  expect(res.body.error.code).toBe('wrong_origin');
});
test('a change with no Origin header is refused', /* 403 wrong_origin */);
test('reading data does not need an Origin header', /* GET is 200 */);
test('invalid input names the field', /* 400, fields.name is a non-empty string */);
test('the limit stops the 4th attempt when max is 3', /* 429 too_many_attempts */);
test('the session cookie is protected', async () => {
  // after logIn, with production config
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=Lax/i);
  expect(cookie).toMatch(/Secure/i);
});
test('logging in changes the session id', /* the cookie differs before and after */);
```

- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Implement.** Use `express-session` with `connect-mongo`, collection `sessions`, cookie name `auxi.sid`, 30 days, renewed while in use, and no session saved until login. `logIn` regenerates the session, then stores `userId` as a string. Store sessions unserialised (`stringify: false`) so they can be found by user.
- [ ] **Step 4: Run** the server tests. Expected: PASS.
- [ ] **Step 5: Commit** `Add sessions and request protection`.

### Task 3: Register, log in, log out

**Files:**
- Create: `server/src/features/accounts/{user.model,accounts.schemas,accounts.service,accounts.routes}.js`
- Test: `server/test/accounts.test.js`

**Interfaces:**
- Consumes: Task 2 middleware.
- Produces:
  - `User` fields: `email, displayName, displayNameKey, passwordHash, googleId, picture { key, url }, timeZone, points (0), space ("main"), createdAt`. `displayNameKey` is the lowercased name.
  - Unique indexes: `{ email }` and `{ space, displayNameKey }`.
  - `accounts.service`: `register({ email, displayName, password, timeZone })`, `checkLogin({ email, password })`, `toOwnAccount(user) -> { id, email, displayName, pictureUrl, timeZone, points, hasPassword }`.
  - Routes under `/api/account`: `POST /register` (201), `POST /login` (200), `POST /logout` (204), `GET /` (200 or 401). The first two and `GET /` reply `{ account }`.
  - Test helper `registeredAgent(app, overrides?) -> { agent, account, password }`; the agent sends the right Origin.

- [ ] **Step 1: Write the failing tests**

```js
test('register logs the person in and never returns the password', async () => {
  // 201, then GET /api/account with the same agent is 200
  expect(JSON.stringify(res.body)).not.toMatch(/password123|passwordHash|argon2/);
  expect(res.body.account).toMatchObject({ displayName: 'Sam', points: 0, hasPassword: true });
});
test('the stored password is an Argon2id hash', /* passwordHash starts with $argon2id$ */);
test.each([
  ['email', { email: 'nope' }],
  ['displayName', { displayName: 'ab' }],
  ['displayName', { displayName: 'a'.repeat(25) }],
  ['password', { password: '1234567' }],
])('rejects a bad %s', /* 400 and fields[name] is set */);
test('email and display name are unique ignoring capitals', /* 409 email_taken; 409 name_taken; matching field set */);
test('two registrations at the same moment: one wins', async () => {
  const results = await Promise.all([post(sameDetails), post(sameDetails)]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
});
test('login ignores capitals and spaces around the email', /* '  SAM@Example.com ' is 200 */);
test('wrong password and unknown email give the same answer', async () => {
  // both 401, code wrong_login, message 'Email or password is incorrect'
  expect(unknown.body).toEqual(wrong.body);
});
test('after logout the old cookie no longer works', /* GET is 401 */);
test('an unknown time zone becomes UTC', /* timeZone 'Mars/Base' -> 'UTC' */);
```

- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Implement.** Trim email and name, and collapse repeated spaces inside names. Password length is 8 to 128, not trimmed. For an unknown email, still verify against a fixed dummy hash so the timing matches. Turn MongoDB duplicate errors (code 11000) into the 409s. Limits: login 10 per 15 minutes per address and email; registration 10 per hour per address.
- [ ] **Step 4: Run** the server tests. Expected: PASS.
- [ ] **Step 5: Commit** `Add registration, login and logout`.

### Task 4: Settings, password and picture

**Files:**
- Create: `server/src/shared/pictures.js`
- Modify: `accounts.schemas.js`, `accounts.service.js`, `accounts.routes.js`
- Test: `server/test/settings.test.js`, `server/test/pictures.test.js`

**Interfaces:**
- Produces:
  - `createPictureStore(config) -> { save(buffer) -> { key, url }, remove(key) }`, with a local folder version now. Cloudinary is added behind the same two functions in step 9.
  - `readPicture(field)`: upload middleware giving `req.picture` as a safe buffer. Errors: 400 `not_a_picture`, 413 `picture_too_large`.
  - Routes: `PATCH /api/account` `{ displayName?, timeZone? }`; `PUT /api/account/password` `{ currentPassword, newPassword }`; `PUT /api/account/picture`; `DELETE /api/account/picture`. All but the password route (204) reply `{ account }`.

- [ ] **Step 1: Write the failing tests**

```js
test('changing only the capitals of your own name works', /* 'Sam' -> 'SAM' is 200 */);
test('cannot take another person\'s name', /* 409 name_taken */);
test('an unknown time zone in settings is refused', /* 400 fields.timeZone */);
test('changing the password needs the current one', /* 400 wrong_password, fields.currentPassword */);
test('changing the password logs out other devices but not this one', async () => {
  // two agents, same account
  expect((await here.get('/api/account')).status).toBe(200);
  expect((await other.get('/api/account')).status).toBe(401);
});
test('a text file named photo.png is refused and the old picture stays', /* 400 not_a_picture */);
test('a picture over 5 MB is refused', /* 413 picture_too_large */);
test('saved pictures are at most 512px and carry no location data', /* read with sharp */);
test('replacing a picture deletes the old file', /* the old key is gone from the folder */);
test('settings need a login', /* every route above is 401 without one */);
```

- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement.** Use Multer in memory with a 5 MB limit, and Sharp to check the content, rotate, resize to fit 512px and re-save as WebP without metadata. Refuse images over 40 megapixels. An animated GIF keeps its first frame. File names are random, never the uploaded name. Save the new picture and update the account before deleting the old file.
- [ ] **Step 4: Run** the server tests. Expected: PASS.
- [ ] **Step 5: Commit** `Add account settings and pictures`.

### Task 5: Delete account

**Files:**
- Modify: `accounts.schemas.js`, `accounts.service.js`, `accounts.routes.js`
- Test: `server/test/delete-account.test.js`

**Interfaces:**
- Produces: `DELETE /api/account` `{ displayName, password? }` (204); `onAccountDelete(name, async (userId) => {})`, which later features call to register their own cleanup.

- [ ] **Step 1: Write the failing tests**

```js
test('needs the exact display name and the right password', /* 400 with fields.displayName or fields.password; the account still exists */);
test('removes the account, its picture and every session', /* another device gets 401; the picture file is gone */);
test('another person\'s account is untouched', /* the second user can still log in */);
test('registered cleanups run with the user id', /* a cleanup spy receives the id */);
test('if a cleanup fails the account stays, so it can be retried', /* 500; login still works; a retry succeeds */);
test('a session left behind by a deleted account is logged out, not an error', /* delete the user directly; GET is 401 */);
```

- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Implement.** Order: check, run cleanups, delete the picture, delete the user, delete the sessions. Cleanups must be safe to run twice.
- [ ] **Step 4: Run** the server tests. Expected: PASS.
- [ ] **Step 5: Commit** `Add account deletion`.

### Task 6: Study desk components and app layout

**Files:**
- Create: `client/index.html`, `client/vite.config.js`, `client/src/{main,App}.jsx`, `styles.css`, `components/*`, `layout/*`, `features/home/HomePage.jsx`
- Test: `client/src/components/components.test.jsx`, `client/src/layout/AppShell.test.jsx`

**Interfaces:**
- Produces:
  - `Button({ variant: 'primary' | 'plain' | 'danger', busy })`
  - `Field({ label, name, error, hint, ...inputProps })`
  - `Panel({ title, children })`
  - `Dialog({ open, title, onClose, children })`
  - `Avatar({ name, pictureUrl, size })`
  - `StatusMessage({ kind: 'loading' | 'empty' | 'error', children, onRetry })`
  - `AppShell({ account, children })`
  - `navigation.js`: a list of `{ label, to, icon }` that later steps add to.

- [ ] **Step 1: Write the failing tests**

```jsx
test('a field error is linked to its input', () => {
  render(<Field label="Email" name="email" error="Enter a valid email" />);
  const input = screen.getByLabelText('Email');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription('Enter a valid email');
});
test('a busy button cannot be pressed twice', /* disabled while busy */);
test('the dialog closes with Escape and returns focus', /* focus is back on the opener */);
test('an avatar without a picture shows the first letter', /* 'S' for Sam */);
test('the menu marks the current page', /* aria-current="page" on Home */);
```

- [ ] **Step 2: Run** `npm test -w client`. Expected: FAIL.
- [ ] **Step 3: Implement.** Colours are Tailwind theme values in `styles.css`. Use the native `<dialog>` element, and Lucide for icons. Vite sends `/api` and `/uploads` to port 4000 during development. The menu lists only pages that exist, so in this step Home and Settings; a feature appears when it is built. Computers (from 900px) get the yellow side menu, and phones get the bottom bar.
- [ ] **Step 4: Run** the client tests and `npm run build`. Expected: PASS, and the build succeeds.
- [ ] **Step 5: Commit** `Add the Study desk look and app layout`.

### Task 7: Account screens

**Files:**
- Create: `client/src/lib/api.js`, `client/src/features/accounts/*`
- Modify: `client/src/App.jsx`, `HomePage.jsx`
- Test: `client/src/features/accounts/accounts.test.jsx`

**Interfaces:**
- Consumes: the routes from Tasks 3 to 5 and the components from Task 6.
- Produces: `api(path, { method, body }) -> data`, throwing `ApiError { status, code, message, fields }` (code `offline` when the server cannot be reached); `useAccount() -> { account, isLoading, error }`; `RequireAccount`. Addresses: `/login`, `/register`, `/`, `/settings`.

- [ ] **Step 1: Write the failing tests** with `fetch` mocked:

```jsx
test('a logged-out visitor is sent to login, then back to the page they wanted', /* /settings -> /login -> /settings */);
test('server field errors appear beside their fields', /* 409 name_taken shows under Display name */);
test('when the server is unreachable the form keeps what was typed', async () => {
  // fetch rejects
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach Auxi. Check your connection and try again.');
  expect(screen.getByLabelText('Email')).toHaveValue('sam@example.com');
});
test('delete stays disabled until the display name matches', /* the button enables after typing Sam */);
test('logging out clears the previous person\'s data', /* the query cache is empty */);
test('a session that ends mid-use returns to login', /* a 401 on save -> /login */);
```

- [ ] **Step 2: Run** the client tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Copy fixed by the spec:
  - Login page: "Auxi can't reset a forgotten password yet, so keep yours somewhere safe."
  - Delete dialog: "This permanently deletes your account and everything in it. It can't be undone."
  - Display name hint: "This is what other people see. Your email stays private."

  The register form sends the browser's time zone. Settings has four sections: profile, password, log out, delete account. Home shows the greeting, the points and an empty state inviting the person to finish their profile. After login, only return to addresses inside the app.
- [ ] **Step 4: Run** the client tests and lint. Expected: PASS.
- [ ] **Step 5: Commit** `Add login, registration and settings screens`.

### Task 8: Browser tests, automatic checks and README

**Files:**
- Create: `playwright.config.js`, `e2e/accounts.spec.js`, `.github/workflows/test.yml`
- Modify: `README.md`

- [ ] **Step 1: Write the browser tests**, run at 1280×800 and 390×844 against the built app with its own database:

```js
test('register, change name, log out, log in, delete account', /* ends on /login, and logging in again fails */);
test('the whole login form works by keyboard', /* Tab, type, Enter */);
test('no sideways scrolling at 360px', /* scrollWidth <= innerWidth on every page */);
test('accessibility scan finds no serious problems', /* @axe-core/playwright on every page */);
```

- [ ] **Step 2: Run** `npm run test:e2e -- --trace off`. Fix what fails. Expected: PASS at both sizes.
- [ ] **Step 3: Add the GitHub workflow** for every push: a `mongo:8` service, then lint, unit tests, build and browser tests.
- [ ] **Step 4: Rewrite the README:** what Auxi is, how to run it locally, the commands, the folder layout, progress by step, and a link to the `java-original` branch.
- [ ] **Step 5: Follow the README from a fresh clone.** Expected: the app starts and every test passes.
- [ ] **Step 6: Take screenshots** of login, register, home and settings at both sizes, and compare them with the Study desk mockup.
- [ ] **Step 7: Commit** `Add browser tests, automatic checks and README`, push, and **stop for approval before step 2**.

## Not in this step

Google sign-in and the demo button come in step 9, so the login page does not show them yet. Connecting Google in settings comes then too.
