/** Names for computer players. All start differently, so the log is easy to follow. */
const BOT_NAMES = ['Asha', 'Ben', 'Dina', 'Farid', 'Joel', 'Mira', 'Noor', 'Tomas'];

/** The names left over once people have chosen theirs. There is always one for every empty seat. */
export function spareNames(taken: string[]): string[] {
  const used = new Set(taken.map((name) => name.trim().toLowerCase()));
  return BOT_NAMES.filter((name) => !used.has(name.toLowerCase()));
}
