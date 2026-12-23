# Step 2b: Flashcard Extras Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add undo for the last rating, practice at any time, and adding many cards at once.

**Architecture:** Undo is a small server route: a card remembers its schedule from before the last rating. Practice happens only on the website and never reaches the server. Adding many cards reads the pasted text on the website, shows a preview, and sends one request that saves all cards or none.

**Tech Stack:** As step 2. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-22-auxi-mern-rebuild-design.md` section 5.4, extended in Task 1 with this plan's decisions.

## Global Constraints

- Everything in the step 1 and step 2 plans' Global Constraints still holds.
- Every query for a deck or card includes the owner. Someone else's item answers 404 `not_found`.
- Every design choice is added to `docs/decisions.md` in the task that makes it.
- Works by keyboard, from 360px wide, and with a double click on anything.
- Push with `git push mern HEAD:main`.

## Decisions this plan makes

| Choice | Why | What it costs |
| --- | --- | --- |
| Undo goes back one rating, and only while the review is open | It fixes a slip, which people notice right away | Older mistakes stay |
| An undone card returns with its answer showing | The person has just read it and only wants to choose again | |
| Practice never changes a schedule | Reading cards early would stretch their waits for no reason | People need to know the two are separate, so the page says so |
| Practice has two choices, not four | There is nothing to schedule, only right or wrong | |
| A line is split at a Tab, or else at the first ` \| ` with a space on each side | A Tab is what a spreadsheet pastes, and code such as `a \|\| b` stays whole | `409\|Conflict` without spaces is reported as a problem |
| All pasted cards are saved, or none | Nobody has to find out which half arrived | One bad line holds up the rest, so the preview says which |
| Lines already in the deck are skipped | Pasting twice, or trying again after a lost connection, adds nothing double | Two cards that are meant to be the same need the normal form |
| At most 100 cards and 20,000 characters at a time | It keeps requests small | Long lists go in parts |

## Review Focus

1. **Undo pressed twice, or after the card was rated again in another tab:** the second does nothing harmful and says so. Pinned in Task 1.
2. **Undo on the end screen, while missed cards are loading:** the card returns and stays. Pinned in Task 2.
3. **The deck changes in another tab during practice:** the order and the score stay as they were. Pinned in Task 3.
4. **Text pasted from a spreadsheet or Windows:** Tabs, `\r\n` and empty lines work. Pinned in Task 4.
5. **The answer to "add 100 cards" gets lost:** trying again adds nothing twice. Pinned in Task 4.

---

### Task 1: Undo on the server

**Files:**
- Modify: `card.model.js`, `flashcards.schemas.js`, `flashcards.service.js`, `flashcards.routes.js` in `server/src/features/flashcards/`; spec section 5.4; `docs/decisions.md`
- Test: `server/test/undo.test.js`

**Interfaces:**
- Produces: `Card.beforeRating`, the schedule fields from before the last rating, or null. `POST /api/cards/:id/review` now answers 200 `{ reviewCount }`. `POST /api/cards/:id/undo` `{ reviewCount }` answers 204, or 409 `cannot_undo`.

- [ ] **Step 1: Write the failing tests**

```js
test.each(['again', 'hard', 'good', 'easy'])('undo of %s puts the card back exactly', /* the whole document equals the one before the rating */);
test('a new card is new again', /* isNew true, reviewCount 0 */);
test('only the last rating can be undone', /* rate, undo 204, undo again 409 cannot_undo */);
test('is refused when the card was rated again since', /* old reviewCount: 409, card unchanged */);
test('two undos at the same moment count once', /* [204, 409] */);
test('keeps an edit made after the rating', /* the new text stays, the schedule goes back */);
test('someone else\'s card is "not found", and a login is needed', /* 404, 401; unchanged */);
test.each([undefined, '1', -1, 1.5])('refuses the count %j', /* 400 */);
```

- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Implement.** Save with `findOneAndUpdate`, filtered by owner and `reviewCount`, as a rating does.
- [ ] **Step 4: Run** all server tests and lint. Expected: PASS.
- [ ] **Step 5: Commit** `Let a rating be undone`.

### Task 2: Undo in a review

**Files:**
- Create: `client/src/features/flashcards/UndoBar.jsx`
- Modify: `ReviewPage.jsx`, `ReviewCard.jsx`, `useFlashcards.js`, `useReviewKeys.js`
- Test: `review.test.jsx`, `e2e/flashcards.spec.js`

**Interfaces:**
- Produces: `useReviews()` gains `putBack(card)`. `ReviewCard` takes `startWithAnswer`. `UndoBar({ choice, busy, error, onUndo })`.

- [ ] **Step 1: Write the failing tests**

```jsx
test('after a rating: "Rated Good." with Undo; before the first there is none', ...);
test('undo brings the card back with its answer, and counts it as not reviewed', /* "N left" goes up again */);
test('Z and Ctrl+Z undo, but not while a card is being rated', ...);
test('works on the end screen too', ...);
test('a load that was still running does not take the card away again', ...);
test('an undo that fails keeps the page and can be tried again', ...);
test('cannot_undo says "This card was changed somewhere else." and hides Undo', ...);
```

- [ ] **Step 2: Run** the client tests. Expected: FAIL.
- [ ] **Step 3: Implement.** The bar sits below the choices in the same place on every screen, so nothing jumps. Its text is announced. Cancel a running load before putting a card back. A skipped card offers no undo.
- [ ] **Step 4: Run** client tests and lint, then add and run a browser test: rate Good, undo with the keyboard, choose Again, and check the saved schedule. Expected: PASS.
- [ ] **Step 5: Commit** `Add undo to reviews`.

### Task 3: Practice

**Files:**
- Create: `client/src/features/flashcards/{PracticePage,CardFace}.jsx`, `practice.test.jsx`, `client/src/lib/shuffled.js`
- Modify: `ReviewCard.jsx`, `useReviewKeys.js`, `DeckPage.jsx`, `App.jsx`

**Interfaces:**
- Produces: address `/flashcards/:deckId/practice`; `CardFace({ card, answerShown, onShow })`, the question, answer and "Show answer" button that reviews and practice share; `shuffled(list, random = Math.random) -> new list`.

- [ ] **Step 1: Write the failing tests**

```jsx
test('shows every card of the deck once, due or not', ...);
test('sends nothing to the server', /* only GET requests */);
test('Space shows the answer; 1 is "Didn\'t know it", 2 is "Knew it"', ...);
test('the end says "You knew 2 of 3."', ...);
test('"Practice the 1 you missed" goes over only that card', ...);
test('a reload of the deck in the background changes neither order nor score', ...);
test('a deleted deck and an empty deck each say so', ...);
test('shuffled keeps every item and leaves the list it was given alone', ...);
```

- [ ] **Step 2: Run** the client tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Move the shared parts of `ReviewCard` into `CardFace` first, with the review tests still passing. The deck page gets a plain "Practice" button when it has cards. The page says "Practice doesn't change when cards come back." No missed cards: "You knew all 3."
- [ ] **Step 4: Run** client tests, lint and build. Expected: PASS.
- [ ] **Step 5: Commit** `Add practice`.

### Task 4: Many cards at once

**Files:**
- Create: `client/src/features/flashcards/{AddManyPage.jsx,readCards.js,readCards.test.js}`, `add-many.test.jsx`
- Modify: server schemas, service and routes; `DeckPage.jsx`, `App.jsx`
- Test: `server/test/flashcards.test.js`

**Interfaces:**
- Produces:
  - `readCards(text, existingCards) -> { cards: [{ front, back }], skippedCount, problems: [{ line, message }] }`
  - `POST /api/decks/:id/cards/many` `{ cards }` → 201 `{ addedCount }`
  - Address `/flashcards/:deckId/add`, opened with "Add many" on the deck page.

- [ ] **Step 1: Write the failing server tests**

```js
test('adds all cards, due now, in the order they were sent', ...);
test('one bad card means none are saved', /* 400, zero cards */);
test('refuses 0 and 101 cards, and more than 20,000 characters', ...);
test('refuses what would pass 5,000 cards', /* 4,950 + 60: 400 too_many_cards, still 4,950 */);
test('a failure halfway leaves nothing behind', /* make insertMany fail after some; zero cards */);
test('a deck deleted meanwhile leaves nothing behind', /* 404, zero cards */);
test('someone else\'s deck is "not found"', ...);
```

- [ ] **Step 2: Write the failing client tests**

```js
test.each([
  ['409 | Conflict', '409', 'Conflict'],
  ['409\tConflict', '409', 'Conflict'],
  ['a || b | Either one', 'a || b', 'Either one'],
  ['a | b | c', 'a', 'b | c'],
])('reads %j', ...);
test('skips empty lines, Windows line breaks included', ...);
test('says what is wrong with a line, and which line it is', /* no separator, empty side, too long */);
test('skips cards that are already in the deck or twice in the text', ...);
```

```jsx
test('the preview shows the cards, and the button says "Add 3 cards"', ...);
test('problems are listed by line and nothing can be added until they are fixed', ...);
test('a failed save keeps the text; trying again skips what did arrive', ...);
test('afterwards the deck opens with "3 cards added."', ...);
```

- [ ] **Step 3: Run** both. Expected: FAIL.
- [ ] **Step 4: Implement.** Give the new cards their ids before saving, so a failed save can remove exactly those. Load the deck again after a failed save, so the preview knows what arrived. The preview shows the first 20 cards and says how many more there are.
- [ ] **Step 5: Run** server tests, client tests and lint. Expected: PASS.
- [ ] **Step 6: Commit** `Add many cards at once`.

### Task 5: Browser tests, README and review

**Files:**
- Modify: `e2e/flashcards.spec.js`, `README.md`

- [ ] **Step 1: Add browser tests** at both sizes: practice a deck with the keyboard; paste three lines, fix a bad one and add them; double-click "Undo", "Knew it" and "Add 3 cards" and find that each happened once. Add the new pages to the 360px and accessibility checks.
- [ ] **Step 2: Run** all four suites. Expected: PASS.
- [ ] **Step 3: Take screenshots** at both sizes and compare them with the Study desk style.
- [ ] **Step 4: Update the README,** and read `docs/decisions.md` once more against the finished code.
- [ ] **Step 5: One independent review** of everything in this plan, then fix what it finds, each fix with a test that failed first.
- [ ] **Step 6: Push,** wait for GitHub's checks to finish and pass, and **stop for approval before step 3**.
