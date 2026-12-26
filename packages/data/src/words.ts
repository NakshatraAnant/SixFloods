const SMALL_NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** Small numbers as words: "two steadings". */
export function number(value: number): string {
  return SMALL_NUMBERS[value] ?? String(value);
}

export function plural(count: number, word: string, many = `${word}s`): string {
  return count === 1 ? word : many;
}

/** "1 card", "3 cards", "10,000 games". */
export function count(value: number, word: string, many?: string): string {
  return `${value.toLocaleString('en-IN')} ${plural(value, word, many)}`;
}

/** "Asha", "Asha and Ben", "Asha, Ben and Mira". */
export function listOf(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** For a sentence that follows a colon: "Place a levee" becomes "place a levee". */
export function uncapital(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
