import { allSections, HOUSES, listOf, RULES, rulebook } from '@game/data';
import type { GameMode } from '@game/engine';
import { type Playtest, totalOf } from '@game/records';

export const shortDate = (moment: string) =>
  new Date(moment).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const modeName = (mode: GameMode) => (mode === 'full' ? 'Full game' : 'First Flood');

/** "Asha", or "Seat 3" where nobody wrote a name. */
export const seatName = ({ players }: Playtest, seat: number) => players[seat]?.name || `Seat ${seat + 1}`;

/** "Asha (Kesh) won with 41 points." */
export function winnerSentence(playtest: Playtest): string {
  const { players, winners } = playtest;
  if (winners.length === 0) return 'Nobody wrote down who won.';
  const names = winners.map((seat) => {
    const house = players[seat]?.house;
    return house ? `${seatName(playtest, seat)} (${HOUSES[house].name})` : seatName(playtest, seat);
  });
  const total = totalOf(players[winners[0]!]!);
  return `${listOf(names)} ${winners.length > 1 ? 'shared the win' : 'won'}${total === null ? '' : ` with ${total} points`}.`;
}

/** For a rule that is not in the rulebook. */
export const OTHER_RULE = 'other';
const SECTIONS = allSections(rulebook(RULES));
/** Every section of the rulebook, to choose from. */
export const RULE_OPTIONS = SECTIONS.map(({ section, depth }) => ({ id: section.id, title: section.title, depth }));
export const ruleTitle = (id: string) => SECTIONS.find(({ section }) => section.id === id)?.section.title ?? 'Something else';

export const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

/** "1 min 20 s". */
export function duration(seconds: number): string {
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  return minutes === 0 ? `${whole} s` : `${minutes} min${whole % 60 ? ` ${whole % 60} s` : ''}`;
}
