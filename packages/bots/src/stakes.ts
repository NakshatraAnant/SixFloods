import { TIER_COUNT, type Side } from '@game/data';
import type { PlayerView, Seat } from '@game/engine';
import {
  addProphecies,
  at,
  crowdPush,
  eastPreference,
  floodGains,
  forecastFrom,
  lookDown,
  pushGain,
  standingPushes,
  swingFor,
  type Forecast,
} from './lattice.ts';
import { grainWorth } from './outlook.ts';
import { TYPICAL, type Temperament } from './styles.ts';

/** What a seat wants from the river this flood, and how much each tier matters to it. */
export interface Stakes {
  /** Value of flooding each district, before looking down. */
  values: number[];
  /** The same with everything likely to follow below. */
  total: number[];
  forecast: Forecast;
  crowd: number[];
  /** Positive: would rather go east in this tier. One entry per tier. */
  preference: number[];
}

/** What everyone at the table can work out about everyone else's interests. */
export interface TableReading {
  /** Points one grain is worth to each seat. */
  grainWorths: number[];
  /** Each seat's own gain from flooding each district. */
  gains: number[][];
  /** The same, less what it would hand to rivals, as a typical player weighs it. */
  wants: number[][];
  standing: number[];
  swing: number;
}

/** Subtracts rivals' gains. Those in front count for more: holding back a player in last place helps nobody win. */
function weighRivals(view: PlayerView, gains: readonly number[][], own: readonly number[], seat: Seat, spite: number): number[] {
  const values = [...own];
  if (spite === 0) return values;
  const mine = view.players[seat]?.points ?? 0;
  const weights = view.players.map((p, other) => (other === seat ? 0 : Math.exp((p.points - mine) / 8)));
  let sum = 1e-9;
  for (const weight of weights) sum += weight;
  for (let other = 0; other < weights.length; other++) {
    if (other === seat) continue;
    const share = (spite * at(weights, other)) / sum;
    const theirs = gains[other] as number[];
    for (let d = 0; d < values.length; d++) values[d] = at(values, d) - share * at(theirs, d);
  }
  return values;
}

export function readTable(view: PlayerView): TableReading {
  const grainWorths = view.players.map((_, seat) => grainWorth(view, seat));
  const gains = floodGains(view, grainWorths);
  const wants = gains.map((own, seat) => weighRivals(view, gains, own, seat, TYPICAL.spite));
  return { grainWorths, gains, wants, standing: standingPushes(view), swing: swingFor(view.players.length) };
}

/** One seat's stakes. For the viewer's own seat this includes the prophecies in its hand. */
export function stakesOf(view: PlayerView, seat: Seat, t: Temperament, table: TableReading): Stakes {
  const crowd = crowdPush(view, table.wants, seat, table.standing, table.swing);
  const forecast = forecastFrom(table.standing, crowd, table.swing, view.course);
  const own = floodGains(view, table.grainWorths, t)[seat] as number[];
  if (seat === view.viewer) addProphecies(view, own);
  const values = weighRivals(view, table.gains, own, seat, t.spite);
  const total = lookDown(values, forecast);
  const preference: number[] = [];
  for (let tier = 1; tier <= TIER_COUNT; tier++) preference.push(eastPreference(total, forecast, tier));
  return { values, total, forecast, crowd, preference };
}

/** The gain to the seat behind these stakes from one card pushing a tier one way. */
export function cardGain(stakes: Stakes, tier: number, side: Side, strength: number): number {
  return pushGain(stakes.total, stakes.forecast, stakes.crowd, tier, side === 'E' ? strength : -strength);
}
