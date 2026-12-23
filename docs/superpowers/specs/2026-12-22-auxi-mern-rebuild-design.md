# Auxi: MERN rebuild design

Status: approved on 2026-12-22, including the items marked **(proposal)**.

## 1. What this is and why

Auxi is a study app with a social side. The first version was a JavaFX desktop app and its author's first project. This rebuild turns it into a web app on MongoDB, Express, React and Node, and fixes the mistakes of the original instead of copying them.

It is a **portfolio project**. Its main audience is a reviewer who opens a link, looks around for a few minutes, and may then read the code. The author must be able to explain every part of it.

### Goals

- A reviewer can try a full, lively version of the app in one click.
- Flashcards with real spaced repetition are the standout feature.
- Every original feature still exists, works, and lets people edit and delete what they made.
- The code is clear, tested and grouped by feature.
- Security basics are done properly.

### Not included

- A native phone app, group chat, follow requests, notifications, email sending ("forgot password", email confirmation), reporting and moderation tools, rich text notes, shared decks.
- Moving data from the old MySQL database. The new app starts empty.

### What would make this a failure

- The original bugs reappear in new code.
- It looks like many small unrelated tools.
- The code is too clever for its author to explain.

## 2. Decisions already made

| Topic | Decision |
|---|---|
| Features | Keep all; merge spaced repetition into flashcards. The fixed weekday groups and Friday rest day go away |
| Layout | Responsive: side menu on computers, bottom bar on phones |
| Style | "Study desk" |
| Language | JavaScript |
| Getting in | Email and password, Google sign-in, and a demo button |
| Notes | Private by default, with a per-note switch to share with followers |
| Hosting | Online on free plans: Render, MongoDB Atlas, Cloudinary |
| Old code | Kept on a `java-original` branch; the new branch holds only the MERN app |
| Points | Original values, daily limits, plus points for flashcard reviews |
| Build order | Feature by feature, with approval between steps |

## 3. Approaches considered

1. **Feature by feature (chosen).** Each feature is finished end to end before the next. There is always something working to try. Shared parts get adjusted along the way.
2. **Server first, then the website.** Shared rules settle early, but nothing is clickable for a long time and mistakes surface late.
3. **Convert the Java files one by one.** Rejected: it would carry the old design problems across.

## 4. Look and layout

Mockup: "C. Study desk" in the style mockups.

- White pages, 2px near-black outlines, 8px corners, and hard offset shadows only on flashcards.
- Colours: ink `#1b1a22`, yellow `#ffd23f`, coral `#ff7a59`, sky `#bfe0ff`, light grey `#eceaf2`. Text on every colour is ink.
- Font: Gabarito, with a system fallback.
- Busy screens (chat, notes, feed) stay mostly white. Colour marks one important thing per screen.
- **Computer:** yellow side menu with Home, Flashcards, Notes, Tasks, Calendar, Focus timer, Feed, People, Chat, and the profile at the bottom.
- **Phone (proposal):** bottom bar with Home, Study, Feed, Chat and More. Study opens flashcards, notes, tasks, calendar and the timer. More opens people, profile and settings.
- Every screen has designed loading, empty and error states.
- Works from 360px wide, by keyboard, with readable contrast, and respects reduced motion.
- The app is called **Auxi** everywhere. The original mixed "Auxi" and "Auxilium". **(proposal)**
- The two-second loading screen is removed. **(proposal)**

## 5. Features

Everyone can edit and delete their own content, except that chat messages can be deleted but not edited **(proposal)**. Deleting always asks for confirmation.

### 5.1 Accounts

- Register with email, display name and password. Password: at least 8 characters. Emails are unique, ignoring capitals.
- **Display name (proposal):** 3 to 24 characters, unique ignoring capitals. It is shown everywhere. Email is only ever shown to its owner.
- **Profile picture (proposal):** optional; without one, the first letter of the name is shown.
- A failed login says "Email or password is incorrect" and never reveals which.
- **Google sign-in:** the first time, the person picks a display name. If the Google email already belongs to a password account, they are asked to log in with the password and connect Google in settings. Accounts are not joined automatically: emails are not confirmed, so someone could otherwise register another person's email in advance and share their account.
- **Settings:** change display name, picture, password and time zone; connect Google; log out; delete account.
- There is no "forgot password". The login page says so plainly.
- **Deleting an account (proposal):** the person types their display name, and their password if they have one. It removes everything: notes, decks, cards, tasks, events, timers, points, posts and their comments, comments elsewhere, follows, blocks, chats for both sides, and pictures.

### 5.2 Demo

- **Try the demo** opens a private copy filled with sample decks (some due today), notes, tasks, events, posts, comments, chats and fictional people.
- Demo visitors and real users never see each other. Each demo is its own closed space.
- The copy is deleted 24 hours after it was created.
- Fictional contacts send a short automatic reply so live chat can be seen working. They are labelled as demo contacts. **(proposal)**
- Demo visitors choose from sample pictures and cannot upload. **(proposal)**
- A small banner says it is a demo and when it ends.
- Password, email and Google settings are turned off in a demo. Leaving the demo deletes it early.
- Demo creation is limited per visitor to prevent abuse.

### 5.3 Home

Greeting, points, a quote, cards due today, the current timer, the four task groups, upcoming events and the ranking of people you follow. The quote changes daily and comes from about 20 short proverbs kept in the code, because the original list is not in the repo. **(proposal)**

### 5.4 Flashcards

- Create, rename and delete decks. Deleting a deck deletes its cards.
- Add, edit and delete cards with a front and a back.
- **Review:** see the front, show the answer, then choose Again, Hard, Good or Easy. Each button shows when the card would come back. Number keys 1 to 4 work too.
- Reviews can cover one deck or everything due.

Scheduling **(proposal)**: a simplified version of the well-known SM-2 method. Each card keeps an interval in days, an ease (starts at 2.5, never below 1.3) and a due date. A new card is due immediately.

| Choice | First successful review | Later reviews | Ease |
|---|---|---|---|
| Again | Back in 10 minutes | Back in 10 minutes, and the card starts over | -0.2 |
| Hard | 1 day | Interval × 1.2, at least one day more than before | -0.15 |
| Good | 1 day | 3 days for the second review, then interval × ease | No change |
| Easy | 4 days | Interval × ease × 1.3 | +0.15 |

"Later" multiplies by the ease before this review changes it. Results are rounded to whole days; Good and Easy also grow by at least one day; the maximum is 365. Opening a card or a deck never counts as a review.

Added on 2026-12-23, after step 2 was tried out:

- **Undo:** the last rating of a review can be taken back, with a button or the Z key.
- **Practice:** a deck can be gone through at any time in random order, with "Knew it" or "Didn't know it" and a score. It never changes a schedule.
- **Add many:** paste one card per line, front and back split by a Tab or ` | `, see a preview, and add them all at once.

### 5.5 Notes

- Title and multi-line plain text. Most recently edited first, with search.
- A **Share with followers** switch, off by default.
- Followers see shared notes on the writer's profile, read-only. Unsharing, unfollowing or blocking removes access immediately.
- The interface explains that anyone can follow, so a shared note is close to public.

### 5.6 Tasks

- The Eisenhower matrix: a task has a title, an optional due date, and urgent and important switches that decide its group.
- Tick tasks off, move them between groups, and see or restore finished ones.
- A list per group on phones; two by two on computers.

### 5.7 Calendar

- A month view and an upcoming list. Past events stay visible.
- An event has a title, a date, and optionally a time, notes and a picture. The picture used to be required. **(proposal)**

### 5.8 Focus timer

- 5, 10 and 25 minutes, with start, pause, resume and reset.
- The server keeps the timer's start and pauses, so it survives refreshing, changing screen or switching device. One timer runs at a time.
- Points are awarded only when enough unpaused time has really passed. A timer that ended while the app was closed is credited on the next visit. Unfinished timers are dropped after 24 hours.

### 5.9 Points and rankings

| Action | Points | Daily limit |
|---|---|---|
| Finish a 5, 10 or 25 minute timer | 5, 10 or 25 | None |
| Review a flashcard | 1 | 30 |
| Add a note | 1 | 5 |
| Add a calendar event | 3 | 9 |
| Post in the feed | 10 | 10 |
| Comment | 1 | 5 |

- Only the server awards points. The same item never earns twice, and a card earns at most once a day.
- A day follows the person's saved time zone.
- When a limit is reached the action still works, and the app says no more points can be earned for it today.
- Deleting something does not take its points away. Limits already prevent abuse. **(proposal)**
- Rankings: **Following** and **Everyone**, both including you. The original left you out. **(proposal)**

### 5.10 People

- Search by display name; follow and unfollow.
- A profile shows picture, name, points, follower and following counts, and shared notes if you follow them.
- **Blocking (proposal):** stops following and chatting in both directions, removes existing follows, and hides each person's posts, comments and profile from the other. Added because the app will be public and has no moderation.

### 5.11 Feed

- Posts have text and an optional picture; at least one is required. The picture used to be required. **(proposal)**
- Newest first, loaded in pages. Pictures open larger.
- Post owners can also delete comments on their own posts. **(proposal)**

### 5.12 Chat

- One-to-one text chat, updated live. Messages are saved before they are delivered.
- The chat list shows the latest message, unread counts and who is online. Online means the person has the app open.
- Anyone can start a chat with anyone in the same space unless blocked, as today. **(proposal)**
- A deleted message shows "Message deleted" to both people.
- After a lost connection, the app reconnects and loads what was missed. A message that failed to send is marked and can be retried.

## 6. How it is built

### Tools (proposal)

Vite, React, React Router, TanStack Query and Tailwind CSS for the website. Express, Mongoose, Zod (checks incoming data) and Socket.IO for the server. Vitest and Playwright for tests. Docker runs MongoDB locally. GitHub Actions runs the tests on each push.

### Structure

```
client/src/
  features/<feature>/   screens, components and data loading for one feature
  components/           shared buttons, forms, cards, dialogs
  layout/               side menu and bottom bar
server/src/
  features/<feature>/   routes, logic and data model for one feature
  shared/               login check, errors, pictures, points
  app.js  sockets.js  index.js
server/test/            API tests
e2e/                    browser tests
```

Routes only handle the request and reply. Rules live in a separate logic file per feature. Features use each other through that file, never through each other's data models.

In production one Express server serves the API under `/api`, live chat, and the built website from one address.

### Data

| Collection | Main contents |
|---|---|
| users | email, display name, password hash, Google id, picture, time zone, points, space |
| sessions | who is logged in |
| decks, cards | owner, content, and each card's schedule |
| notes | owner, title, text, shared |
| tasks | owner, title, due date, urgent, important, done |
| events | owner, title, date, time, notes, picture |
| focusSessions | owner, length, start, pauses, status |
| pointEvents, pointDays | what earned points; how much was earned per action per day |
| follows, blocks | the two people |
| posts, comments | author, text, picture |
| conversations, messages | the two people, text, read state |

- People are linked by id, never by email or title. That link was the cause of the original's note deletion bug.
- `space` separates real users from each demo. Every query that shows other people's data filters by it.
- Demo records carry an expiry time and MongoDB removes them itself, so cleanup works even while the app is asleep.
- Unique rules (names, emails, follows, one point award per item) are enforced by the database, not just checked in code.

### Security

- Passwords hashed with Argon2id.
- Login state is stored on the server. The browser holds only a cookie that scripts cannot read, sent only over HTTPS in production. Changing a password logs out other devices.
- Every request checks who is asking and whether they own the item. Someone else's private item answers "not found".
- Requests that change data are accepted only from Auxi's own address.
- Attempts are limited on login, registration, demo creation, posting, chat and uploads.
- Pictures: JPG, PNG, WebP or GIF, up to 5 MB, checked by content and not only by name.
- Keys and passwords live in environment variables. The repo holds an `.env.example` with names only.

### Errors

Errors share one shape: a code, a readable message, and field messages for forms. Forms keep what was typed. Unexpected errors are logged on the server and shown as a plain apology with a retry.

### Pictures

Cloudinary online; a local folder during development. Replacing or deleting something also deletes its picture.

## 7. Testing

- **Rules:** scheduling, points and limits, timer time, sharing and blocking.
- **API:** each feature against a real test database, always including "someone else tries to read, change or delete this".
- **Browser:** the main path of each feature at computer and phone sizes.
- Every original bug in section 9 that applies has a test proving it is gone.

## 8. Build steps

Each step ends with passing tests, screenshots at both sizes, and a stop for approval.

1. Save `java-original` from `main`; clear the new branch, including the MySQL driver source, `.idea` and `cve-assessment-results.json`; set up the project; accounts, settings and the Study desk look.
2. Flashcards and spaced repetition.
3. Notes. Sharing becomes visible in step 6.
4. Tasks and calendar, including pictures.
5. Focus timer and points, connected to everything built so far.
6. People, following, blocking, profiles, shared notes and rankings.
7. Feed and comments.
8. Live chat.
9. Demo, Google sign-in, going online, and a README with screenshots and the "first project, rebuilt" story.

Home grows as each feature arrives. Account deletion is extended in every step that adds data. `space` is part of the data from step 1. `main` is not changed until the author decides to merge.

The author creates the Render, Atlas, Cloudinary and Google accounts before step 9, following written instructions. Free plan limits are checked again then.

## 9. Original problems this fixes

| Original | Now |
|---|---|
| Passwords stored as plain text; database used as `root` with no password | Hashed passwords; database reachable only by the server with its own login |
| Deleting a note deleted everyone's notes with that title | Deleted by id, only by the owner |
| Any follower could read all notes | Private unless shared |
| Account deletion left data behind and did not ask first | Confirmed, and removes everything |
| Live messages cut at the first `:` and shown under the wrong person | Messages are structured data with a real sender |
| Opening spaced repetition counted as a review and later deleted topics | Only rating a card counts |
| Task matrix could not be reached | In the main menu |
| Other people's credits always showed 0 | Points come from one place |
| Timer lost on leaving the screen | Kept by the server |
| Emails shown to everyone | Display names |
| Wrong capitals in two screen names broke them outside Windows | No longer applies |
| Database structure, quotes and MySQL driver setup missing; no tests | All in the repo, with tests |

## 10. Left to the builder

Exact versions, API paths, text length limits, attempt limits, page sizes, icon set, wording of messages, and small layout choices, following the Study desk mockup.
