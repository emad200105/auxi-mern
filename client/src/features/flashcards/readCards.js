const maxCards = 100;
const maxCharacters = 20_000;
const maxSide = 1000;

// A Tab is what a spreadsheet puts between two columns. Otherwise the first | with a
// space on both sides counts, so that code such as a || b stays in one piece.
function splitLine(line) {
  const separator = line.includes('\t') ? '\t' : ' | ';
  const at = line.indexOf(separator);
  if (at === -1) return null;
  return { front: line.slice(0, at).trim(), back: line.slice(at + separator.length).trim() };
}

function problemOf(card) {
  if (!card) return 'Put " | " or a Tab between the front and the back.';
  for (const side of ['front', 'back']) {
    if (!card[side]) return `The ${side} is empty.`;
    if (card[side].length > maxSide) return `The ${side} is longer than 1,000 characters.`;
  }
  return null;
}

// Reads pasted text with one card on each line. Gives
//   cards         the new ones: { front, back }
//   skippedCount  how many are in the deck already, or were earlier in the text
//   problems      what has to be fixed first: { line, message }, without a line if it is
//                 about the whole text
export function readCards(text, existingCards) {
  const cards = [];
  const problems = [];
  let skippedCount = 0;
  const keyOf = ({ front, back }) => JSON.stringify([front, back]);
  const known = new Set(existingCards.map(keyOf));

  text.split(/\r\n|\r|\n/).forEach((line, index) => {
    if (!line.trim()) return;
    const card = splitLine(line);
    const message = problemOf(card);
    if (message) {
      problems.push({ line: index + 1, message });
    } else if (known.has(keyOf(card))) {
      skippedCount += 1;
    } else {
      known.add(keyOf(card));
      cards.push(card);
    }
  });

  if (cards.length > maxCards) {
    problems.push({ message: `Add at most 100 cards at a time. These are ${cards.length}.` });
  }
  const characters = cards.reduce((sum, { front, back }) => sum + front.length + back.length, 0);
  if (characters > maxCharacters) {
    problems.push({ message: 'Add at most 20,000 characters at a time.' });
  }
  return { cards, skippedCount, problems };
}
