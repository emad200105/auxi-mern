// counted(1, 'card') is '1 card' and counted(3, 'card') is '3 cards'.
export function counted(number, noun) {
  return `${number.toLocaleString('en')} ${noun}${number === 1 ? '' : 's'}`;
}
