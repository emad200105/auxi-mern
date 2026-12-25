# Auxi

Auxi is a study app: one calm place for your studies. Flashcards that come back just before
you would forget them, notes, tasks, a calendar and a focus timer, and the people you study
with.

**[Try the live demo](https://auxi-mern.onrender.com/)**: press "Try the demo", no account
needed. It runs on a free server that sleeps when nobody visits, so the first page can take
about a minute.

It is my first project, rebuilt. The original was a desktop app in JavaFX with a MySQL
database, and it is still on the
[`java-original` branch](https://github.com/emad200105/auxi-mern/tree/java-original). This
version is a web app on MongoDB, Express, React and Node. It keeps every idea and fixes what
went wrong, such as passwords stored as plain text.

![Home on a computer](docs/images/home.png)

| Reviewing a flashcard | Tasks by urgency and importance |
| --- | --- |
| ![Reviewing a flashcard](docs/images/review.png) | ![Tasks](docs/images/tasks.png) |

| Live chat | Feed |
| --- | --- |
| ![Chat](docs/images/chat.png) | ![Feed](docs/images/feed.png) |

<img src="docs/images/home-phone.png" alt="Home on a phone" width="260"> <img src="docs/images/chat-phone.png" alt="Chat on a phone" width="260">

## What it does

- **Flashcards** with spaced repetition, undo, practice, and adding many at once
- **Notes** that are private until you share them with your followers
- **Tasks** in four groups by urgency and importance, and a **calendar**
- A **focus timer** that goes on when you close the app, and **points** with daily limits
- **People**: profiles, following, rankings and blocking
- A **feed** with pictures and comments, and **live chat**
- **Try the demo**: a filled copy of your own, without an account
- Log in with a password or with Google
- Works on phones and computers, and with a keyboard. Tests check the pages for
  accessibility problems

There is no "forgot password", because Auxi sends no emails.

## What changed from the original

| The Java version | This version |
| --- | --- |
| Passwords stored as plain text, in a database without a password | Argon2 hashes, and a database with a login of its own |
| Deleting a note deleted everyone's notes with that title | Everything is deleted by its id, and only by its owner |
| Every follower could read all notes, and everyone saw every email | Notes are private unless shared, and people see display names |
| Flashcards and spaced repetition were separate tools, with fixed weekdays | One tool that plans each card for itself |
| Chat messages were cut off at the first `:` and could show under the wrong person | Messages have a real sender, and survive a lost connection |
| The timer was lost on leaving its screen | The server keeps it |
| Deleting an account left data behind, without asking first | It asks first, and removes everything |
| No tests, and no way to set the database up | Tests for the server, the website and whole visits, on every push, and a setup that is written down |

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
before, up to a year. This is a simpler version of the well-known SM-2 method. The rules
are in one small file,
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
| `UPLOAD_DIR` | Folder for pictures, `uploads` if empty. |
| `ATTEMPT_LIMITS` | `off` removes the limits on repeated attempts. Only allowed on localhost. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Turn on Google sign-in. Both or neither. |
| `PROXY_COUNT` | How many proxies are in front of the server in production, 1 if empty. |
| `CLOUDINARY_URL` | Keeps pictures at Cloudinary instead of in a folder. |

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

## Putting it online

[Putting Auxi online](docs/deploy.md) goes through it step by step, on free plans. The short
version: the server needs `NODE_ENV=production` and an address that starts with `https://`,
behind one proxy that handles HTTPS.

## Folder layout

```
client/src/
  features/     screens and data loading, one folder per feature
  components/   shared buttons, fields, dialogs and messages
  layout/       side menu and bottom bar
  lib/          talking to the server, forms
server/src/
  features/     routes, rules and data model, one folder per feature
  shared/       sessions, errors, limits, pictures, live connection, settings
server/test/    API tests
e2e/            browser tests
docs/           decisions, deploy guide, design and screenshots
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
- **Points.** Everything that earns has a record that can exist only once, and the count for
  the day only goes up while it is below the limit. The database decides both, so pressing
  twice or from two devices earns once.
- **Live.** The live connection only says that something changed. The page then asks for it
  in the usual way, so a page that was offline simply asks again.
- **Demo.** Everyone belongs to a space, and people only ever meet others from their own. A
  demo is a space with one visitor and four made-up people.
- **Website.** TanStack Query holds what the server sent, such as the account and the decks.
  When the login changes, requests still on their way are cancelled, so one person's data
  never shows up for the next.

## More

- [Design decisions](docs/decisions.md): each choice, its reason and its cost
- [Design of the rebuild](docs/superpowers/specs/2026-12-22-auxi-mern-rebuild-design.md)
