# Auxi

Auxi is a study app: one calm place for your studies. It began as my first project, a
desktop app written in JavaFX with a MySQL database. This is its rebuild as a web app on
MongoDB, Express, React and Node, fixing the original's mistakes instead of copying them.
The original is kept on the
[`java-original` branch](https://github.com/emad200105/auxi-mern/tree/java-original).

**The rebuild is under way.** Today you can create an account, make flashcards and review
them with spaced repetition, write notes, plan with tasks and a calendar, and collect points
with a focus timer, follow other people, post in a shared
feed, and chat live. More comes step by step.

![Reviewing a flashcard](docs/images/review.png)

![The login page](docs/images/login.png)

![The settings page on a computer](docs/images/settings.png)

<img src="docs/images/home-phone.png" alt="The home page on a phone" width="300">

## Progress

| Step | What | State |
| --- | --- | --- |
| 1 | Accounts, settings and the look of the app | Built |
| 2 | Flashcards with spaced repetition | Built |
| 3 | Notes, private or shared | Built |
| 4 | Tasks and calendar | Built |
| 5 | Focus timer and points | Built |
| 6 | People, following, blocking and rankings | Built |
| 7 | Feed and comments | Built |
| 8 | Live chat | Built |
| 9 | Demo, Google sign-in and going online | Not started |

Step 1 means: register, log in and out, change your display name, time zone, password and
profile picture, and delete your account, on a computer or a phone. There is no "forgot
password", and Auxi is not online yet.

Step 2 means: make decks and cards, one by one or by pasting a list, review what is due
and undo a slip, practice a deck at any time, and see on Home how many cards are waiting.

## How reviews are scheduled

You look at a question, show the answer, and say how well you knew it. That decides when
the card comes back:

| Choice | First time | Later |
| --- | --- | --- |
| Again | In 10 minutes | In 10 minutes, and the card starts over |
| Hard | In 1 day | 1.2 times the last wait |
| Good | In 1 day | At least 3 days the second time, then the last wait times the card's ease |
| Easy | In 4 days | The last wait times the ease times 1.3 |

The last rating can be undone. Practice goes through a whole deck in random order and never
changes when cards come back.

Every card starts with an ease of 2.5. Again and Hard lower it, down to 1.3 at the least,
and Easy raises it. Unless you press Again, each wait is at least a day longer than the one
before, up to a year. This is a simpler version of the well-known SM-2 method. The rules are in one
small file,
[`schedule.js`](server/src/features/flashcards/schedule.js), and the reasons are in the
[design decisions](docs/decisions.md#flashcards).

## Run it on your computer

You need [Node](https://nodejs.org) 22.22 or newer and [Docker](https://www.docker.com)
(only to run MongoDB).

```bash
git clone https://github.com/emad200105/auxi-mern.git
cd auxi-mern
npm ci
docker compose up -d        # starts MongoDB
cp .env.example .env
```

Make a secret and put it after `SESSION_SECRET=` in `.env`:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Then start the app and open <http://localhost:5173>:

```bash
npm run dev
```

### Settings in `.env`

Only the secret has to be filled in.

| Name | What it is for |
| --- | --- |
| `SESSION_SECRET` | Signs the login cookie. A long random text that you keep private, at least 32 characters in production. |
| `MONGO_URL` | Where the database is, ending in the database name. Already set for Docker. |
| `NODE_ENV` | `production` makes the server also serve the built website. |
| `PORT` | The server's port, 4000 if empty. `npm run dev` expects 4000. |
| `APP_ORIGIN` | The address people open the website at. Empty means `http://localhost:5173` in development. Required in production. |
| `UPLOAD_DIR` | Folder for profile pictures, `uploads` if empty. |
| `ATTEMPT_LIMITS` | `off` removes the limits on repeated attempts. Only allowed on localhost. |

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the server and the website, restarting them as you edit |
| `npm run build` | Builds the website |
| `npm start` | Runs the server |
| `npm test` | Unit and API tests (MongoDB must be running) |
| `npm run test:e2e` | Builds, then runs the browser tests (MongoDB must be running) |
| `npm run lint` | Checks the code |

Before the first browser test run, install the browser:
`npx playwright install --with-deps chromium`. The tests use port 4100 and their own
database, `auxi-e2e`, which they empty first. All of these checks also run on GitHub for
every push.

## Putting it on a server

The server needs `NODE_ENV=production` and an `APP_ORIGIN` that starts with `https://`,
behind one proxy that handles HTTPS. Install with `npm ci --include=dev`, because the
build tools are development dependencies, then `npm run build` and `npm start`. Profile
pictures are saved on the server's own disk, so that disk has to be kept.

## Folder layout

```
client/src/
  features/     screens and data loading, one folder per feature
  components/   shared buttons, fields, dialogs and messages
  layout/       side menu and bottom bar
  lib/          talking to the server, forms
server/src/
  features/     routes, rules and data model, one folder per feature
  shared/       sessions, errors, limits, pictures, settings
server/test/    API tests
e2e/            browser tests
docs/           design, plan and screenshots
```

## How the main parts work

- **Logging in.** The server keeps the session in MongoDB; the browser only holds a cookie
  that scripts cannot read. Passwords are stored as Argon2 hashes. Changing the password
  logs out your other devices.
- **Protecting changes.** A request that changes something is refused unless it comes from
  Auxi's own address, and repeated attempts, such as at a password, are limited.
- **Server code.** Routes only handle the request and the reply; the rules are in the
  `*.service.js` file. Zod checks incoming data, and every error has the same shape.
- **Unique names.** The database's own unique indexes decide whether an email or display
  name is taken, so two people cannot both get it at the same moment.
- **Pictures.** A file is checked by its content, resized and saved again as WebP, which
  also removes hidden data such as the location.
- **Flashcards.** A card holds its own schedule. A rating is saved only if nobody rated the
  card since it was read, so a double click counts once. The scheduling rules use no
  database and no clock of their own, so they can be tested alone. A card also remembers
  its schedule from before the last rating, which is what makes undo possible.
- **Website.** TanStack Query holds what the server sent, such as the account and the decks.
  When the login changes, requests still on
  their way are cancelled, so one person's data never shows up for the next.

## More

- [Design decisions](docs/decisions.md): each choice, its reason and its cost
- [Design of the rebuild](docs/superpowers/specs/2026-12-22-auxi-mern-rebuild-design.md)
