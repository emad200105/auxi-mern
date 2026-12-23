// What a demo is filled with. Days are counted from the day it is opened, and moments in
// minutes before it.

export const contacts = [
  { name: 'Nadia Rahman', picture: 'lamp', points: 214 },
  { name: 'Omar Haddad', picture: 'mug', points: 176 },
  { name: 'Lena Fischer', picture: 'book', points: 148 },
  { name: 'Theo Martin', picture: 'pencil', points: 61 },
];
export const visitorPoints = 132;
// Who the visitor follows, and who follows them, by name.
export const following = ['Nadia Rahman', 'Omar Haddad'];
export const followers = ['Nadia Rahman', 'Lena Fischer'];

const [web, algorithms, databases] = ['Web development', 'Algorithms', 'Databases'];
// `due` says in how many days a card comes back. Without it the card is new.
export const decks = [
  {
    name: web,
    cards: [
      { front: 'What does HTTP status 409 mean?', back: 'Conflict: the request does not fit the current state.', due: 0 },
      { front: 'What does a cookie marked HttpOnly do?', back: 'Scripts on the page cannot read it.', due: 0 },
      { front: 'Which hook runs code after React has updated the page?', back: 'useEffect', due: 0 },
      { front: 'What does REST stand for?', back: 'Representational State Transfer', due: 3 },
      { front: 'What does CORS control?', back: 'Which other sites may read the answers of a server.' },
    ],
  },
  {
    name: algorithms,
    cards: [
      { front: 'How long does binary search take?', back: 'O(log n). The list has to be sorted.', due: 0 },
      { front: 'Which data structure does BFS use?', back: 'A queue', due: -1 },
      { front: 'When is quicksort at its worst?', back: 'O(n²), when every pivot is the smallest or the largest.', due: 5 },
      { front: 'What does a hash table need to be fast?', back: 'A hash function that spreads the keys evenly.' },
    ],
  },
  {
    name: databases,
    cards: [
      { front: 'What does an index cost?', back: 'Space, and time with every write.', due: 2 },
      { front: 'What does an inner join keep?', back: 'Only the rows with a match on both sides.', due: 8 },
    ],
  },
];

export const notes = [
  {
    title: 'Graph algorithms',
    text: 'BFS uses a queue and finds the shortest path when every edge costs the same.\n\nDFS uses a stack, or calls itself.\n\nDijkstra needs a priority queue and no negative costs.',
    shared: true,
  },
  { title: 'Questions for the tutor', text: 'Why is an index not used with a leading wildcard?\nWhat will the exam leave out?' },
  { title: 'Project ideas', text: 'A bus timetable that works offline.\nA reading list for the whole class.' },
];

// Shared by the contacts, to be read after following them.
export const contactNotes = [
  { by: 'Nadia Rahman', title: 'Normal forms in one page', text: '1NF: one value in each field.\n2NF: everything depends on the whole key.\n3NF: and on nothing but the key.' },
  { by: 'Omar Haddad', title: 'Exam checklist', text: 'Student card, two pens, water.\nRead every question once before you start.' },
  { by: 'Lena Fischer', title: 'Big O by example', text: 'O(1): look up by key.\nO(log n): binary search.\nO(n): read a list.\nO(n²): compare every pair.' },
];

export const tasks = [
  { title: 'Hand in the database assignment', due: 1, urgent: true, important: true },
  { title: 'Print the project report', due: 0, urgent: true, important: true },
  { title: 'Revise graph algorithms', due: 6, important: true },
  { title: 'Plan the summer internship', important: true },
  { title: 'Answer the lab group', due: 0, urgent: true },
  { title: 'Tidy up the lecture folders' },
  { title: 'Return the library books', due: -1, isDone: true },
];

export const events = [
  { title: 'Study group', day: 0, time: '18:00', notes: 'Library, second floor' },
  { title: 'Project demo', day: 3, time: '14:30', notes: 'Bring the adapter.' },
  { title: 'Algorithms exam', day: 9, time: '09:30', notes: 'Room 4' },
  { title: 'Hand-in week', day: 12 },
];

// Oldest first.
export const posts = [
  {
    by: 'Lena Fischer',
    text: 'Three weeks of daily flashcards. The old cards really do come back less often.',
    minutesAgo: 2900,
    comments: [{ by: 'Theo Martin', text: 'How many do you do each day?', minutesAgo: 2800 }],
  },
  {
    by: 'Omar Haddad',
    text: 'My plan for the exam weeks. Free to copy!',
    picture: 'timetable',
    minutesAgo: 1500,
    comments: [
      { by: 'Nadia Rahman', text: 'I am taking the Thursday part.', minutesAgo: 1400 },
      { by: 'Lena Fischer', text: 'You forgot lunch on Friday.', minutesAgo: 1300 },
    ],
  },
  { text: 'First 25 minute timer of the day is done.', minutesAgo: 190, comments: [{ by: 'Nadia Rahman', text: 'Same here!', minutesAgo: 170 }] },
  { by: 'Nadia Rahman', text: 'Does anyone want to go through old algorithm exams together tonight?', minutesAgo: 45, comments: [] },
];

// Oldest first. Without `isOwn` the contact wrote it. The last ones are not read yet.
export const chats = [
  {
    with: 'Omar Haddad',
    messages: [
      { text: 'Are you coming to the study group today?', minutesAgo: 320 },
      { text: 'Yes, at six. Keep me a seat.', minutesAgo: 310, isOwn: true },
      { text: 'Will do.', minutesAgo: 305 },
    ],
  },
  {
    with: 'Nadia Rahman',
    messages: [
      { text: 'I read your note about graphs, it helped a lot.', minutesAgo: 60 },
      { text: 'Glad to hear it!', minutesAgo: 55, isOwn: true },
      { text: 'Do you have the one about joins too?', minutesAgo: 12, isUnread: true },
    ],
  },
];
