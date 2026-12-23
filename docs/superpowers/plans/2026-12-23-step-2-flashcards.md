# Step 2: Flashcards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** People can make decks of cards and review them, and the app decides when each card comes back from how well they knew it.

**Architecture:** One `flashcards` feature on each side, following the accounts feature: thin routes, rules in a service, one data model per file. The scheduling is a pure function with no database or clock inside it, so it can be tested and explained alone. The website loads data with plain `useQuery` and refreshes everything under one key after a change.

**Tech Stack:** As step 1. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-22-auxi-mern-rebuild-design.md` (sections 4, 5.3, 5.4, 6 and 7)

## Global Constraints

- Everything in step 1's Global Constraints still holds (JavaScript, colours, 360px, keyboard, contrast, error shape, no secrets).
- Offset shadows only on flashcards: `6px 6px 0` ink, no blur.
- Every query for a deck or card includes `owner: req.user._id`. Someone else's item answers 404 `not_found`, the same as a missing one.
- Reviews: Again, Hard, Good, Easy. Number keys 1 to 4. Opening a card or a deck never counts as a review.
- Deck name 1 to 60 characters. Front and back 1 to 1,000 characters each, plain text with line breaks kept. At most 100 decks and 5,000 cards per person.
- Days follow the person's saved time zone.
- Deleting always asks for confirmation.
- Points for reviews come in step 5. Nothing here mentions them.
- Push with `git push mern HEAD:main`. Never push to `euqitaa/Auxi`; `origin` may point there after a restart.

## Decisions this plan makes

1. **A card due "in 3 days" is due from the start of that day**, not at the exact hour of the last review. Otherwise an evening session would hide cards until the next evening.
2. **A card can only be rated when it is due.** This also stops a double click or a second tab from rating it twice.
3. **A card marked Again waits 10 minutes.** If it is the only one left, the page says so and brings it back by itself when it is time.
4. **Editing a card keeps its schedule.**
5. **Two decks may have the same name.** They are told apart by id.

## Review Focus

1. **Double click, or the same card open in two tabs:** rated once; the second try moves on quietly. Pinned in Tasks 3 and 5.
2. **Reviewing around midnight, and in a time zone far from UTC:** "today" is the person's day. Pinned in Tasks 1 and 3.
3. **The connection drops on a rating:** the card stays with its answer showing and can be rated again. Pinned in Task 5.
4. **A very long word, code or several lines on a card:** wraps, keeps its line breaks, and never widens a phone screen. Pinned in Task 6.
5. **A deck deleted in another tab while cards are being added:** a "not found" message, and no cards left behind. Pinned in Tasks 2 and 4.

## File Map

```
server/src/features/flashcards/
  schedule.js              nextReview, the scheduling rules
  deck.model.js  card.model.js
  flashcards.schemas.js  flashcards.service.js  flashcards.routes.js
server/src/shared/days.js  dayIn, addDays
server/test/               schedule.test.js, days.test.js, flashcards.test.js, reviews.test.js
client/src/components/     ConfirmDialog.jsx
client/src/features/flashcards/
  useFlashcards.js         queries and changes
  DecksPage.jsx  DeckForm.jsx
  DeckPage.jsx  CardForm.jsx  CardList.jsx
  ReviewPage.jsx  ReviewCard.jsx  Flashcard.jsx  useReviewKeys.js
  flashcards.test.jsx  review.test.jsx
client/src/features/home/  DueCards.jsx
e2e/flashcards.spec.js
```

---

### Task 1: Scheduling rules

**Files:**
- Create: `server/src/shared/days.js`, `server/src/features/flashcards/schedule.js`
- Test: `server/test/days.test.js`, `server/test/schedule.test.js`

**Interfaces:**
- Produces:
  - `dayIn(timeZone, date) -> 'YYYY-MM-DD'`; `addDays(day, count) -> 'YYYY-MM-DD'`
  - `newSchedule(today) -> { ease: 2.5, intervalDays: 0, streak: 0, dueDay: today, againAt: null }`. `streak` counts successful reviews since the card last started over.
  - `nextReview(schedule, choice, { today, now }) -> schedule`, where `choice` is `'again' | 'hard' | 'good' | 'easy'`
  - `isDue(schedule, { today, now }) -> boolean`: `dueDay <= today`, and `againAt` is empty or past.

- [ ] **Step 1: Write the failing tests**

```js
const start = { ease: 2.5, intervalDays: 0, streak: 0, dueDay: '2026-12-23', againAt: null };
const at = { today: '2026-12-23', now: new Date('2026-12-23T10:00:00Z') };

test.each([['hard', 1, 2.35], ['good', 1, 2.5], ['easy', 4, 2.65]])(
  'first review: %s', (choice, days, ease) => {
    expect(nextReview(start, choice, at)).toMatchObject({ intervalDays: days, streak: 1 });
    // ease is compared with toBeCloseTo; dueDay is today plus `days`; againAt is null
  });
test('again: ten minutes, starts over, ease drops', () => {
  const next = nextReview({ ...start, intervalDays: 20, streak: 4 }, 'again', at);
  expect(next).toEqual({ ease: 2.3, intervalDays: 0, streak: 0, dueDay: at.today,
    againAt: new Date('2026-12-23T10:10:00Z') });
});
test.each([
  // from interval, streak, choice, next interval (ease 2.5)
  [1, 1, 'good', 3], [4, 1, 'good', 5], [3, 2, 'good', 8], [10, 3, 'good', 25],
  [10, 3, 'hard', 12], [1, 1, 'hard', 2], [10, 3, 'easy', 33], [1, 1, 'easy', 3],
  [300, 9, 'good', 365], [365, 9, 'hard', 365],
])('later review: %i days, %i done, %s -> %i', ...);
test('good grows by at least a day even at the lowest ease', /* interval 2, streak 2, ease 1.3 -> 3 */);
test('ease never goes below 1.3', /* 1.35 with again, and with hard */);
test('dayIn follows the time zone', () => {
  const date = new Date('2026-12-23T20:00:00Z');
  expect(dayIn('Asia/Dhaka', date)).toBe('2026-12-24');
  expect(dayIn('America/Los_Angeles', date)).toBe('2026-12-23');
});
test('addDays crosses months, years and clock changes',
  /* 2026-12-31 + 1 = 2027-01-01; 2028-02-28 + 1 = 2028-02-29; 2027-03-27 + 2 = 2027-03-29 */);
test('a missed card is not due until its ten minutes are over', /* 9:59 false, 10:00 true */);
test('a card missed just before midnight is due after its ten minutes', /* new day, againAt past -> true */);
```

- [ ] **Step 2: Run** `npx vitest run test/days.test.js test/schedule.test.js` in `server`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.** The rule for the next interval, which the table in the spec leaves partly open:

```js
// Hard:  first 1, then interval × 1.2
// Good:  first 1, second 3, then interval × ease
// Easy:  first 4, then interval × ease × 1.3
// After the first review: rounded, at least one day more than before, at most 365.
```

The ease used is the one from before this review. Keep `ease` to two decimals so it does not collect rounding errors. `dayIn` uses `Intl.DateTimeFormat`; `addDays` works on the date alone in UTC, so clock changes cannot matter.
- [ ] **Step 4: Run** the two files and lint. Expected: PASS.
- [ ] **Step 5: Commit** `Add the flashcard scheduling rules`.

### Task 2: Decks and cards on the server

**Files:**
- Create: `deck.model.js`, `card.model.js`, `flashcards.schemas.js`, `flashcards.service.js`, `flashcards.routes.js`
- Modify: `server/src/app.js`
- Test: `server/test/flashcards.test.js`

**Interfaces:**
- Consumes: `newSchedule`, `dayIn`, `isDue`; `requireUser`, `validateBody`, `AppError`, `onAccountDelete`.
- Produces:
  - `Deck { owner, name, createdAt }`, index `{ owner, createdAt }`. `Card { owner, deck, front, back, ease, intervalDays, streak, dueDay, againAt, reviewCount (0), createdAt }`, indexes `{ owner, dueDay }` and `{ deck, createdAt }`.
  - Routes, all needing a login:

| Route | Body | Reply |
|---|---|---|
| `GET /api/decks` | | `{ decks: [{ id, name, cardCount, dueCount }] }`, oldest first |
| `POST /api/decks` | `{ name }` | 201 `{ deck }` |
| `GET /api/decks/:id` | | `{ deck, cards: [{ id, front, back, dueDay, isDue, isNew }] }`, newest card first |
| `PATCH /api/decks/:id` | `{ name }` | `{ deck }` |
| `DELETE /api/decks/:id` | | 204 |
| `POST /api/decks/:id/cards` | `{ front, back }` | 201 `{ card }` |
| `PATCH /api/cards/:id` | `{ front, back }` | `{ card }` |
| `DELETE /api/cards/:id` | | 204 |

- [ ] **Step 1: Write the failing tests**

```js
test('every route needs a login', /* 401 not_logged_in for all eight */);
test('someone else gets "not found" for reading, renaming, adding to, editing and deleting', async () => {
  // Ann owns the deck and card; Bob tries all six routes that take an id
  // each is 404 not_found, and Ann's deck and card are unchanged afterwards
});
test('an id that cannot exist is "not found"', /* GET /api/decks/nope is 404 */);
test('one person never sees another person\'s decks in the list', ...);
test('the list counts cards and due cards', /* 3 cards, one moved to a later dueDay -> 3 and 2 */);
test.each(['', '   ', 'a'.repeat(61)])('refuses the deck name %j', /* 400 fields.name */);
test.each([['front', ''], ['back', '  '], ['front', 'a'.repeat(1001)]])('refuses a card with a bad %s', ...);
test('keeps line breaks and spaces inside a card', /* 'for (;;) {\n  go();\n}' comes back the same */);
test('a new card is due immediately', /* isDue true, isNew true */);
test('editing a card keeps its schedule', /* ease, intervalDays, dueDay, reviewCount unchanged */);
test('deleting a deck deletes its cards and no others', ...);
test('a card added while its deck is being deleted is not left behind', /* gate the insert; 404, no cards */);
test('the 101st deck and the 5001st card are refused', /* 400 too_many_decks, too_many_cards; seed with insertMany */);
test('deleting an account deletes its decks and cards, not other people\'s', ...);
test('ignores fields that are not asked for', /* owner, dueDay and ease in the body change nothing */);
```

- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Implement.** Trim names; for cards trim only the ends. Normalise Windows line breaks to `\n`. Count cards with one aggregation per request, not one per deck. Deleting a deck removes the deck first, then its cards. Adding a card inserts it, then checks that the deck still exists, and removes the card if not. Messages: "You can have up to 100 decks." and "You can have up to 5,000 cards."
- [ ] **Step 4: Run** all server tests and lint. Expected: PASS.
- [ ] **Step 5: Commit** `Add decks and cards`.

### Task 3: Reviews on the server

**Files:**
- Modify: `flashcards.schemas.js`, `flashcards.service.js`, `flashcards.routes.js`
- Test: `server/test/reviews.test.js`

**Interfaces:**
- Produces:
  - `GET /api/reviews?deck=<id>` (`deck` optional) → `{ cards, dueCount, nextAgainAt }`. `cards` holds up to 20 due cards, earliest due first: `{ id, front, back, deckName, comesBack }`. `comesBack` is `{ again: '10 min', hard: '1 day', good: '3 days', easy: '8 days' }`, made with `nextReview`, so the buttons can never disagree with what happens. `nextAgainAt` is the earliest waiting Again card, or null.
  - `POST /api/cards/:id/review` `{ choice }` → `{ dueCount }` for all decks. 409 `not_due` if the card is not due.

- [ ] **Step 1: Write the failing tests** (the clock is set with `vi.setSystemTime`, faking only `Date`):

```js
test('rating a card moves it and takes it out of the list', /* good: due tomorrow, reviewCount 1 */);
test('the preview is what happens', /* for each choice: comesBack equals the days until dueDay */);
test('reading cards, decks or reviews never changes a schedule', /* documents equal before and after */);
test('two ratings at the same moment count once', async () => {
  const results = await Promise.all([rate('good'), rate('good')]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  // reviewCount is 1
});
test('a card that is not due cannot be rated', /* 409 not_due */);
test('again: hidden for ten minutes, then back', /* nextAgainAt is set; after 10 minutes it is listed */);
test('days follow the person\'s time zone', async () => {
  // Dhaka, 23:30 local on the 23rd: good -> due from 00:00 local on the 24th, 30 minutes later
});
test('one deck, or all decks', /* deck filter; deckName is right */);
test('someone else\'s deck or card is "not found"', /* 404 for both routes, nothing changed */);
test.each(['great', 1, null, undefined])('refuses the choice %j', /* 400 fields.choice */);
test('earliest due first, at most 20, with the full count', ...);
```

- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Implement.** Save a rating with `findOneAndUpdate`, filtered by the `reviewCount` that was read, and raise it in the same update. No match means someone was faster: answer `not_due`.
- [ ] **Step 4: Run** all server tests and lint. Expected: PASS.
- [ ] **Step 5: Commit** `Add flashcard reviews`.

### Task 4: Deck screens

**Files:**
- Create: `ConfirmDialog.jsx`, `useFlashcards.js`, `DecksPage.jsx`, `DeckForm.jsx`, `DeckPage.jsx`, `CardForm.jsx`, `CardList.jsx`
- Modify: `RemovePictureDialog.jsx` (use `ConfirmDialog`), `App.jsx`, `navigation.js`
- Test: `flashcards.test.jsx`

**Interfaces:**
- Consumes: the routes of Task 2; `useForm`, `Field`, `Dialog`, `Panel`, `StatusMessage`, `api`.
- Produces:
  - `ConfirmDialog({ title, children, confirmLabel, cancelLabel, onConfirm: () => Promise, onClose })`, which shows busy and error states itself.
  - `useDecks()`, `useDeck(id)`, `useReviews(deckId?)`, and `useFlashcardChange(request)` for changes. All query keys start with `'flashcards'`, and a change refreshes that whole group. Do not copy `accountCache.js`; that care is only needed for the login.
  - Addresses `/flashcards` and `/flashcards/:deckId`. "Flashcards" is second in the menu.

- [ ] **Step 1: Write the failing tests** with the fake server used by the account tests:

```jsx
test('no decks: explains and offers the form', /* "Make your first deck" */);
test('adding a deck opens it', /* lands on /flashcards/<id> */);
test('adding a card clears the form and puts the cursor back in Front', ...);
test('editing keeps the text when saving fails', ...);
test('deleting a deck says how many cards go with it', /* "This deletes the deck and its 3 cards." */);
test('a missing deck shows a message and a way back', /* "This deck doesn't exist any more." */);
test('adding a card to a deck deleted elsewhere says so and keeps the text', ...);
test('a failed load can be tried again', ...);
```

- [ ] **Step 2: Run** the client tests. Expected: FAIL.
- [ ] **Step 3: Implement.** The decks page lists each deck with its card count and "3 due", and one coral "Review 12 cards" button when anything is due. A deck page has its name, Review, Rename, Delete, the add-card form, and the cards. Each card row shows front and back, when it is due ("New", "Due now", "Dec 26"), Edit and Delete. Edit and Rename open in the shared `Dialog`. Front and back are text areas; Enter makes a new line and Ctrl or Cmd plus Enter saves.
- [ ] **Step 4: Run** client tests, lint and build. Expected: PASS.
- [ ] **Step 5: Commit** `Add the deck screens`.

### Task 5: Review screen

**Files:**
- Create: `ReviewPage.jsx`, `ReviewCard.jsx`, `Flashcard.jsx`, `useReviewKeys.js`
- Modify: `App.jsx`
- Test: `review.test.jsx`

**Interfaces:**
- Consumes: `useReviews`, the routes of Task 3.
- Produces: addresses `/flashcards/review` and `/flashcards/:deckId/review`; `Flashcard({ label, children })`, the outlined card with the offset shadow.

- [ ] **Step 1: Write the failing tests**

```jsx
test('the answer and the four choices are hidden until asked for', ...);
test('each choice says when the card comes back', /* "Good, 3 days" is the button's name */);
test('keys: Space shows the answer, 1 to 4 rate', ...);
test('number keys do nothing before the answer is shown', ...);
test('Space pressed twice does not rate the card', ...);
test('holding a key down rates one card, not several', /* event.repeat is ignored */);
test('a rating that fails keeps the card and its answer, and can be repeated', ...);
test('a card already rated in another tab is skipped without an error', /* 409 not_due */);
test('the end says how many cards were reviewed', /* "Done for now. You reviewed 4 cards." */);
test('a waiting card comes back by itself', /* nextAgainAt; advance the timer; the card shows */);
test('nothing due: says so and links back to the decks', ...);
```

- [ ] **Step 2: Run** the client tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Take the first card in the loaded list; after a saved rating remove it from the list, and load again when the list is empty. The next card appears only once the rating is saved. Focus moves to the answer when it is shown, and to the question on the next card, so a screen reader reads each in turn. No choice gets focus by itself. Keys are ignored in text fields, with Ctrl, Alt or Cmd held, and while saving. A progress line says "5 left". No flip animation.
- [ ] **Step 4: Run** client tests, lint and build. Expected: PASS.
- [ ] **Step 5: Commit** `Add the review screen`.

### Task 6: Home, browser tests and README

**Files:**
- Create: `client/src/features/home/DueCards.jsx`, `e2e/flashcards.spec.js`
- Modify: `HomePage.jsx`, `e2e/accounts.spec.js` (page list for the size and accessibility checks), `README.md`

- [ ] **Step 1: Write the failing client tests:** cards due shows the count, deck names, "Start review" and the first card's front, as in the mockup; no decks shows "Make your first deck"; decks but nothing due says when the next card is due, or that nothing is waiting. Home still opens if the cards cannot be loaded.
- [ ] **Step 2: Implement** the coral panel from the mockup. It replaces the "Your desk is clear" panel, which becomes the empty state. `GET /api/decks` gains `nextDueDay` for this.
- [ ] **Step 3: Write the browser tests**, at 1280×800 and 390×844:

```js
test('make a deck, add three cards, review them, and find the right one tomorrow',
  /* Again, Good and Easy; the server's saved days are checked through the API */);
test('a whole review works with the keyboard alone', ...);
test('long words, code and many lines fit at 360px', /* no sideways scroll on deck, review and home */);
```

Add the new pages to the existing accessibility and 360px checks.
- [ ] **Step 4: Run** lint, server tests, client tests and browser tests. Expected: all PASS.
- [ ] **Step 5: Take screenshots** of decks, a deck, a review before and after the answer, the end screen and home at both sizes. Compare them with the Study desk mockup and fix what looks off.
- [ ] **Step 6: Update the README:** progress, a review screenshot, and a short "How reviews are scheduled" section with the table.
- [ ] **Step 7: Commit** `Show due cards on Home, add browser tests`, push, wait for GitHub's checks, and **stop for approval before step 3**.
