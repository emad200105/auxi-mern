# Design decisions

Every choice that shaped Auxi, why it was made, and what it costs. The
[design](superpowers/specs/2026-12-22-auxi-mern-rebuild-design.md) describes the whole
app; this page explains the reasons. A choice is added here in the same change that
makes it.

## The project

| Choice | Why | What it costs |
| --- | --- | --- |
| A rebuild, not a line-by-line conversion | Copying the Java code would have carried its mistakes along | More work than translating |
| The original stays on the `java-original` branch | The old version is part of the story, and `main` stays clean | One click away for a visitor |
| Built feature by feature, each with screens, server, data and tests | There is always something working to try | Shared parts get adjusted as later features need them |
| JavaScript, without TypeScript | One thing less to learn next to MERN | Some mistakes only show up in tests |
| A phone and a computer layout from the same pages | Reviewers mostly use laptops, students use phones | Every screen is checked at both sizes |

## Look

| Choice | Why | What it costs |
| --- | --- | --- |
| "Study desk" style: white pages, ink outlines, yellow, coral and sky | It suits a study app and is easy to remember | Busy screens need restraint with colour |
| Text on a colour is always ink | It stays readable for everyone | No coloured text |
| Quieter grey text only on white | On grey or a colour its contrast would be too low | |
| On a phone the bar has five places, so study pages are behind Study and the rest behind More | More than five would be too small to tap | One more tap on a phone |
| From 1200 pixels on, pages have a second column: the feed shows the ranking and what is coming up, a post its comments | Wide screens would otherwise be half empty, and stretched lines are hard to read | One more width to check |
| Offset shadows only on flashcards | They make the main feature stand out | |
| A page that chooses its own focus, such as a review with its question, wins over the general rule | The general rule puts the focus at the top of a new page | |
| A button that is working keeps the keyboard focus and ignores presses | Switching it off would throw keyboard users back to the top of the page | A little more code in the button |
| Deleting always asks first, even for a picture | Nothing is lost by a slip | One extra click |

## Accounts

| Choice | Why | What it costs |
| --- | --- | --- |
| People are shown by display name, never by email | The original showed everyone's email | People pick one more thing when registering |
| The login lives on the server; the browser only holds a cookie scripts cannot read | A stolen script cannot take the login, and it can be ended at any time | A database read for each request |
| Passwords are hashed with Argon2id | Nobody can read them, not even the owner of the database | Logging in takes a moment of work |
| "Email or password is incorrect", always the same and equally slow | It does not reveal who has an account | Less helpful to someone who mistyped their email |
| Registering does say that an email is taken | Without email sending there is no other way to tell the person | It reveals that an account exists; attempts are limited |
| Changing the password ends every other login | It locks out someone who knew the old one | Other devices have to log in again |
| No "forgot password" yet | It needs a service that sends emails | A forgotten password cannot be recovered, and the login page says so |
| Limits: 10 logins per email and 50 per address in 15 minutes, 10 registrations an hour, 20 pictures an hour, 10 password changes or deletion attempts in 15 minutes | They stop guessing and abuse | People behind one address share the address limits. Counts are kept in memory, so a restart resets them |
| Names that look the same count as the same, ignoring capitals and hidden characters | Nobody can pretend to be someone else | Hidden characters stay allowed, because some Bengali and Persian names and some emoji need them, so they can pad a very short name |
| Pictures are re-made as WebP of at most 512 pixels | It removes hidden data such as the location, and anything that is not a picture | Animated pictures keep only their first frame |
| Someone else's item answers "not found", the same as a missing one | Nobody can find out that it exists | |

## Flashcards

| Choice | Why | What it costs |
| --- | --- | --- |
| Spaced repetition is part of flashcards | The original kept a separate list of topics with fixed weekdays | The weekday groups are gone |
| A simpler version of the SM-2 method ([the rules](../server/src/features/flashcards/schedule.js)) | It is well known, works, and can be explained in a minute | Less exact than newer methods |
| A card is due from the start of its day, in the person's time zone | An evening session would otherwise hide cards until the next evening | A card can come back after a little less than a full day |
| Only a due card can be rated | Rating early would stretch the waits, and a double click cannot count twice | No extra practice for the schedule; cards can still be read |
| After Again a card waits 10 minutes and starts over | Seeing it at once only tests short memory | The person may have to wait for the last cards |
| The last rating can be undone, one step back and only while the review is open | It fixes a slip, which people notice right away | Older mistakes stay |
| Undo also works with Z, alone or with Ctrl or Cmd | People are used to it, and reviews can be done with the keyboard alone | |
| Undo sits above the card, in a row that is always there | The second tap of a double tap can then hit neither a choice nor Undo | One row of space |
| Each rating has its own id, which undo needs | An old undo can never take back a newer rating | One more field on a card |
| Rating and undoing never run at the same time | Both change which card is next | A press during the other one is ignored |
| A rating whose answer from the server got lost cannot be undone | The page does not know its id | Rare; the card comes back on its schedule |
| An undone card returns with its answer showing | The person has just read it and only wants to choose again | |
| Practice goes through a deck at any time, and never changes a schedule | Reading cards early would stretch their waits for no reason | The two are separate, which the page says |
| Practice has two choices, "Knew it" and "Didn't know it" | There is nothing to schedule, only right or wrong | |
| A practice round keeps its cards and order, whatever changes meanwhile | The score at the end would otherwise not add up | A card added meanwhile waits for the next round |
| After a round, only the missed cards can be practised | Those are the ones that need it | |
| A practice score is not saved | It is for the person, right now | No history of scores |
| Editing a card keeps its schedule | Fixing a typo should not reset months of reviews | A card changed into a new question keeps its old wait |
| Decks and cards are found by id, so two decks may share a name | The original used names, and mixed things up | |
| Many cards can be pasted at once, one per line, with a preview first | Typing them one by one is slow | Cards with several lines need the normal form |
| A line is split at a Tab, or else at the first `\|` with a space on each side | A Tab is what a spreadsheet pastes, and code such as `a \|\| b` stays whole | `409\|Conflict` without spaces is reported as a problem |
| All pasted cards are saved, or none | Nobody has to find out which half arrived | One bad line holds up the rest, so the preview says which |
| Pasted cards that are already in the deck are skipped, by the server itself | Pasting twice, or trying again after a lost connection, adds nothing double | Two cards that are meant to be the same need the normal form. If the first try is still being saved, the second can still double it |
| More than two columns, or a line break inside a pasted cell, is reported as a problem | Guessing would make broken cards | Those cards need the normal form |
| The preview shows the first 20 cards | It is there to check the reading, and stays fast | |
| At most 100 cards and 20,000 characters at a time | It keeps requests small | Long lists go in parts |
| Text only, up to 1,000 characters a side, with line breaks kept | Short cards work best, and code stays readable | No pictures or formatting on cards |
| The next card appears only once the rating is saved | A lost connection can never lose a review | A short wait on a slow connection. If only the server's answer is lost, the first choice stays, whatever is pressed next |
| "Show answer" is inside the card, the four choices below it | A double click could otherwise choose something before the answer is read | |
| A review gets 20 cards at a time and does not load again by itself | The card never changes while someone is thinking | A card added elsewhere shows up in the next 20 |
| The four choices have no hidden names for screen readers | People who control the page by voice say what they see | |
| The number keys work by what they type and by their place | Some keyboards type Bengali digits there | |
| A card cannot be typed while the last one is saved | The two would mix, and pressing Add again would save it twice | A short wait on a slow connection |
| Nothing is chosen with Space, only with the buttons or 1 to 4 | Pressing Space twice would otherwise rate the card | |
| Clearing the form after each card, with the cursor back in Front | Cards are usually added many at a time | |
| A deck shows 50 cards at a time | Thousands at once make the page slow | A button to press for more |
| At most 100 decks and 5,000 cards per person | It protects the small free database | Very heavy users would reach it |

## Notes

| Choice | Why | What it costs |
| --- | --- | --- |
| Plain text, up to 20,000 characters, with line breaks kept | It is enough for study notes and easy to search | No headings, lists or pictures |
| A note is private until the person switches sharing on | The original let every follower read everything | One more step to share |
| The page says that anyone can follow, so a shared note is as good as public | People should know before they share | |
| Sharing a note does not count as editing it | The list shows what was last worked on | |
| Search looks for the words exactly as typed, in titles and texts | Nobody has to know special signs | It does not find other forms of a word |
| Saving is a button, not automatic | It is clear what is saved | Leaving without saving is possible, see the next line |
| Unsaved text is kept while the app stays open, and is back when the note is opened again | Nothing is lost by a tap on the menu | Closing the tab loses it, so the browser asks first |
| If a note is changed in two places, the last save wins | Merging texts is a big feature of its own | An older change can be overwritten |
| Up to 1,000 notes, listed 50 at a time | It protects the small free database and keeps the page fast | |

## Tasks

| Choice | Why | What it costs |
| --- | --- | --- |
| Four groups from two questions, urgent and important (the Eisenhower matrix) | It shows what to do first | Everything has to go into one of four |
| Each group also has a plain name, such as "Do first" | The names of the matrix are hard to remember | |
| Ticking off shows at once and goes back if it could not be saved | It feels quick on a slow connection | |
| Moving a task is done in its dialog, not by dragging | It works the same with a finger, a mouse and a keyboard | One more step than dragging |
| The last 50 finished tasks are listed | Older ones are rarely needed | They cannot be opened again |

## Calendar

| Choice | Why | What it costs |
| --- | --- | --- |
| A day and a time are saved as written, without a time zone | An exam at 9:30 stays at 9:30 wherever someone travels | An event for people in different places has to say which time it means |
| The week starts on Monday | It is the international standard | People used to Sunday have to look twice |
| A picture is optional | The original required one for every event | |
| Pictures of events are kept at up to 1600 pixels | A timetable or a map has to stay readable | More storage than for profile pictures |
| If only the picture fails to save, the event stays and the page says so | The typed text is worth more than the picture | |
| Days in the month view show dots on a phone and names on a computer | There is no room for names on a phone | One tap to see them |

## Focus timer

| Choice | Why | What it costs |
| --- | --- | --- |
| The server keeps the timer | It survives a reload, another page and another device, and points cannot be claimed for time that did not pass | It needs a connection to start and pause |
| The server says how much is left, not when it ends | The clock of a phone or computer can be wrong | |
| 5, 10 or 25 minutes, as in the original | Few choices make it easy to start | No own lengths |
| One timer for each person | Two at once would earn twice for the same time | |
| A timer that ended while Auxi was closed counts at the next visit | The time was real | |
| A paused timer is dropped after a day | Nobody comes back to it | |
| The end is told by a message in the app, without a sound. It waits until the page is looked at | Sounds disturb a library | It is easy to miss when Auxi is not in sight |

## Points

| Choice | Why | What it costs |
| --- | --- | --- |
| Timer: 1 for each minute, without a limit | Real time is the limit | |
| Flashcard review 1 (30 a day), note 1 (5), event 3 (9), post 10 (10), comment 1 (5) | The first version had no limits, so points could be collected without studying | The rules need explaining, so the app says when a limit is reached |
| A card earns at most once a day | Undo and rate again would otherwise earn without end | |
| Deleting something keeps its points | The limits already stop abuse, and losing points feels unfair | |
| A day follows the time zone of the person | Midnight should be their midnight | Changing the time zone can give a second start of the day |
| Trouble with the points never spoils a save | The note matters more than the point | A point can get lost |
| Practice, tasks and adding many cards earn nothing | They could be repeated without end | |

## People

| Choice | Why | What it costs |
| --- | --- | --- |
| Anyone can follow anyone, without asking | It is simple, and only what is shared on purpose can be read | A shared note is close to public, and the app says so |
| Shared notes are read only by followers, on the writer's page | Following gets a meaning beyond the ranking | One press before reading |
| Blocking hides two people from each other everywhere and ends following both ways | Auxi is public and has no moderators | Someone who blocks also no longer sees the other |
| A blocked person sees "cannot be found", the same as for someone who left | They are not told that they were blocked | They can guess it |
| The list of blocked people is in Settings, only for the one who blocked | A blocked person cannot be found any more to unblock them | |
| Both rankings include yourself, and the same points share a place | The original left you out | |
| The ranking shows 100 people and always says your own place | A longer list helps nobody | |
| People search needs at least one letter and gives 20 results | It is for finding someone, not for collecting names | |

## Feed

| Choice | Why | What it costs |
| --- | --- | --- |
| Everyone in Auxi shares one feed, newest first | A small community would see an empty page if only followed people showed | It would need changing if Auxi grew large |
| A post is a text, a picture or both | The original required both | |
| Older posts load with a button, not by scrolling | The end of the page stays reachable, also with a keyboard | One press more |
| The next part starts after the last post on screen | New posts meanwhile would otherwise repeat or skip some | |
| New posts of others show after coming back to the page, not by themselves | Text that moves while reading is annoying | It is not instant |
| Whoever owns a post can also delete the comments under it | There are no moderators | |
| A changed post or comment says so | Answers may refer to what stood there before | |
| There are no likes | The original had none, and points already reward taking part | |

## Chat

| Choice | Why | What it costs |
| --- | --- | --- |
| Messages are sent and read with ordinary requests. The live connection (Socket.IO) only says "something changed" | The rules about who may see what stay in one place, and after a lost connection the page only has to ask again | One extra small request for each change |
| Each message carries an id chosen by the page | Sending it again after a lost answer never doubles it | |
| A message that could not be sent stays in the chat with "Send again" | Nothing typed is lost | It is gone after closing the tab |
| Messages go out one after the other | They arrive in the order they were written | A slow one holds up the next |
| A message counts as read only while the chat is really in view | Otherwise a forgotten tab would read everything | |
| The other person is not told that a message was read | It avoids pressure to answer | |
| Messages can be deleted, for both people, but not changed | "Message deleted" is honest, and a changed text could twist the talk | |
| Someone counts as online while Auxi is open, and for 5 seconds after | Loading a page again should not look like leaving | |
| Enter sends on a computer and begins a new line on a phone | Phones have no Shift and Enter | |
| Who is online lives in the memory of the one server | It is simple, and free hosting runs one server | Several servers would need a shared store |

## Demo

| Choice | Why | What it costs |
| --- | --- | --- |
| One press opens a filled app, without an account | Someone looking at a portfolio has a minute, not five | |
| Each visitor gets a copy of their own, closed off from real accounts and other demos | Visitors can change everything without seeing each other's texts | More data for each visitor |
| It is deleted after 24 hours, by the server's own check every half hour and at its start | It uses the same code as deleting an account, so nothing is forgotten. MongoDB's own expiry would leave parts and pictures behind | A demo can stay a little longer, but nobody can open it |
| At most 200 demos at once, and 5 an hour from one address | The free database is small | A busy day can turn someone away |
| The people in it are made up, say so, and answer by themselves after a moment | The live chat can be seen working by one person alone | |
| No own pictures, only four samples | Anyone could otherwise store files without an account | Posts and events in a demo have no picture input |

## Google sign-in

| Choice | Why | What it costs |
| --- | --- | --- |
| Our own small client for OpenID Connect, without Passport | It is one address to send people to and one request, and it can be read in a minute | We have to follow changes ourselves |
| An existing account with the same email is not joined by itself | Emails are not confirmed, so someone could have registered yours in advance | The person has to log in and connect Google in Settings |
| Someone new chooses a display name first | Others see it, so it should not be taken over from Google | One more step |
| What is needed on the way is kept in a short signed cookie, not in the session | Nothing is written to a session after login | |
| Google can be disconnected only from an account with a password | Otherwise nobody could get in any more | |
| It is only offered when it is set up | Auxi also runs without it | |

## Hosting

| Choice | Why | What it costs |
| --- | --- | --- |
| Render, MongoDB Atlas and Cloudinary, all on free plans | A portfolio project should cost nothing | Render sleeps after 15 minutes without visitors, and the first page then takes about a minute |
| One server for the website, the API and the live chat | One address needs no rules for other websites, and the login cookie stays simple | They cannot grow separately |
| Pictures go to Cloudinary when it is set up, otherwise into a folder | Render's free plan forgets files. At home a folder is easier | Two ways to test |
| Node 22 is fixed for Render | All tests run on it | Moving to a newer one is a change by hand |
| Browsers keep the built scripts and styles for a year | Their names change with their content, so a visit after the first is fast | |
| Two short requests to Cloudinary, without its library | Only saving and removing are needed | |

## Home

| Choice | Why | What it costs |
| --- | --- | --- |
| Cards to review come first and largest | It is the one thing that is late tomorrow | |
| The saying of the day is one of 20 proverbs in the code | The original list was lost, and proverbs belong to nobody | They repeat after 20 days |

## Code

| Choice | Why | What it costs |
| --- | --- | --- |
| A website test fails if anything writes an error to the console | React and the libraries only warn there, where nobody looks | A test that expects such an error has to say so |
| Folders by feature on both sides | Everything about notes sits together | |
| Routes handle the request, services hold the rules | The rules can be read and tested in one place | One more file per feature |
| Server tests live in `server/test/` | One obvious place, away from the running code | They are not next to what they test |
| Unique names and emails are decided by database indexes | Checking first and saving after can go wrong when two people are quick | |
| Tests use a real MongoDB | Indexes and queries are part of what can break | MongoDB must run during the tests |
| Every request belongs to the login that sent it | A slow answer can never show one person's data to the next | A small layer around `fetch` |
| One server gives out the API and the website | One address keeps the login cookie simple and safe | They are updated together |
| The server says in how many seconds a missed card returns, not at what time | The clock of a phone or computer can be wrong | |
| After a deck or card changes, everything about flashcards is loaded again; after a rating, pages load again when they are opened | Simple, and the numbers on every page stay right | A few more small requests |
| Home asks for its preview card separately from the review | A review always starts with a fresh list | One more small request |
| The answer to a change also says what it earned, and one place in the website shows it | No page has to think about points | |
| Accounts can register a clean-up that runs when they are deleted, before and after | A feature can add data without the account code knowing it, and nothing is left behind | A clean-up must be safe to run twice |
