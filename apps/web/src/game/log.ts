import { capital, count, listOf } from '@game/data';
import { describeEvent, type GameEvent, type Telling, type TierReveal } from '@game/engine';

export interface LogLine {
  id: number;
  flood: number;
  text: string;
  type: GameEvent['type'];
  /** Set on lines about a tier, so the full reckoning can be opened from the log. */
  reveal?: TierReveal;
}

type Of<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>;

/** Turns events into log lines. What everyone receives alike is said once, not once for each player. */
export function tellEvents(events: GameEvent[], telling: Telling, flood: number, firstId: number): LogLine[] {
  const lines: LogLine[] = [];
  const players = telling.names.length;
  const add = (type: GameEvent['type'], text: string | null, reveal?: TierReveal) => {
    if (text) lines.push({ id: firstId + lines.length, flood, type, text, ...(reveal ? { reveal } : {}) });
  };
  const said = new Set<GameEvent>();

  for (const event of events) {
    if (said.has(event)) continue;
    if (event.type === 'grain' && (event.source === 'flood' || event.source === 'earlyRains')) {
      const alike = events.filter((e): e is Of<'grain'> => e.type === 'grain' && e.source === event.source && e.amount === event.amount);
      if (alike.length === players) {
        for (const e of alike) said.add(e);
        add('grain', `Everyone takes ${event.amount} grain${event.source === 'earlyRains' ? ' from the Early Rains' : ''}.`);
        continue;
      }
    }
    if (event.type === 'drew') {
      const draws = events.filter((e): e is Of<'drew'> => e.type === 'drew');
      if (draws.length === players) {
        for (const e of draws) said.add(e);
        add('drew', tellDraws(draws, telling));
        continue;
      }
    }
    add(event.type, describeEvent(event, telling), event.type === 'tierResolved' ? event.reveal : undefined);
  }
  return lines;
}

/** "You draw 2, 3 and 4. Asha and Ben draw 3 cards. Mira draws 4." */
function tellDraws(draws: Of<'drew'>[], telling: Telling): string {
  const parts: string[] = [];
  const mine = draws.find((e) => e.seat === telling.you);
  if (mine)
    parts.push(mine.cards && mine.amount > 0 ? `You draw ${listOf(mine.cards.map(String))}.` : `You draw ${count(mine.amount, 'card')}.`);
  const byAmount = new Map<number, string[]>();
  for (const draw of draws) {
    if (draw === mine) continue;
    byAmount.set(draw.amount, [...(byAmount.get(draw.amount) ?? []), telling.names[draw.seat] ?? '']);
  }
  const groups = [...byAmount].sort((a, b) => b[1].length - a[1].length);
  for (const [amount, names] of groups) {
    const everyone = groups.length === 1 && names.length > 2 ? (mine ? 'everyone else' : 'everyone') : null;
    parts.push(`${capital(everyone ?? listOf(names))} ${names.length > 1 && !everyone ? 'draw' : 'draws'} ${count(amount, 'card')}.`);
  }
  return parts.join(' ');
}
