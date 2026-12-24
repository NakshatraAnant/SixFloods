import { DISTRICT_COUNT, FAN_TIERS, OMENS, tierOf, TIER_COUNT, type DistrictId, type GuildId } from '@game/data';
import {
  floodDraw,
  guildCount,
  leveeFloodPoints,
  leveeStrength,
  lostSteadingPoints,
  pieceIn,
  type Player,
  type PlayerView,
  type Seat,
} from '@game/engine';
import { at, forecastFrom, JUNCTION_COUNT, standingPushes, swingFor, type Forecast } from './lattice.ts';
import type { Temperament } from './styles.ts';

/** How likely each district is to be flooded, or beside the river, in this flood and every one after it. */
export interface Outlook {
  floods: Forecast[];
  /** Points one grain is worth now. */
  grainWorth: number;
  /** Points an ordinary action is worth. */
  actionWorth: number;
}

function playerIn(view: PlayerView, seat: Seat): Player {
  const player = view.players[seat];
  if (!player) throw new Error('There is no such seat.');
  return player;
}

/** Actions this seat still has in this flood's Works, counting the one it is about to take. */
export function actionsLeftNow(view: PlayerView): number {
  if (view.phase !== 'works') return 0;
  return view.config.worksRounds - Math.floor(view.turnCount / view.players.length);
}

/** Grain is worth more while there are actions left to spend it on. */
export function grainWorth(view: PlayerView, seat: Seat): number {
  const floodsAfter = view.config.floods - view.flood;
  const actions = actionsLeftNow(view) + floodsAfter * view.config.worksRounds;
  const leftover = 1 / view.rules.grainPerPoint;
  if (actions <= 0) return leftover;
  const grain = playerIn(view, seat).grain + 3 * floodsAfter;
  const demand = (actions * view.rules.raiseCost * 0.8) / Math.max(1, grain);
  return Math.min(0.55, Math.max(leftover, leftover + 0.3 * (demand - 0.6)));
}

export function lookAhead(view: PlayerView, cardPush: readonly number[] | null, horizon: number): Outlook {
  const swing = swingFor(view.players.length);
  const none = new Array<number>(TIER_COUNT).fill(0);
  const flat = new Array<number>(JUNCTION_COUNT).fill(0);
  const floods: Forecast[] = [forecastFrom(cardPush ? standingPushes(view) : flat, cardPush ?? none, swing)];
  const current = Math.max(1, view.flood);
  for (let flood = current + 1; flood <= view.config.floods && floods.length < horizon; flood++) {
    const before = floods[floods.length - 1] as Forecast;
    // Next flood's old bed lies wherever the river probably ran, so its push is weighted by that chance.
    const standing = before.east.map((east, j) => at(before.reach, j) * (2 * east - 1) * view.rules.oldBedStrength);
    floods.push(forecastFrom(standing, none, swing));
  }
  return { floods, grainWorth: grainWorth(view, view.viewer ?? 0), actionWorth: 1.1 };
}

const usualSilt = (view: PlayerView, district: DistrictId) => view.rules.siltByTier[tierOf(district) - 1] ?? 0;

/** Points a steading here should bring from now to the end, allowing for losing it. */
export function steadingWorth(view: PlayerView, outlook: Outlook, d: DistrictId, t: Temperament, levee: boolean, from = 0): number {
  const r = view.rules;
  const seat = view.viewer ?? 0;
  const silt = view.board[d]?.silt ?? 0;
  let here = 1;
  let leveeStands = levee ? 1 : 0;
  let worth = 0;
  for (let f = from; f < outlook.floods.length; f++) {
    const forecast = outlook.floods[f] as Forecast;
    const flooded = at(forecast.flooded, d);
    worth += here * at(forecast.beside, d) * (r.besideGrain + silt) * outlook.grainWorth * t.grain;
    const lost = here * flooded * (1 - leveeStands);
    worth += lost * (lostSteadingPoints(view, seat) - (t.safety - 1));
    here -= lost;
    leveeStands *= 1 - flooded;
  }
  return worth + here * silt * r.endPointsPerSiltSteading;
}

/** Points a stilthouse here should bring from now to the end. */
export function stilthouseWorth(view: PlayerView, outlook: Outlook, d: DistrictId, t: Temperament, from = 0): number {
  const r = view.rules;
  const seat = view.viewer ?? 0;
  const drums = hasGuild(view, seat, 'drumTower') * r.drumTowerPoints;
  const highStilts = view.omen && OMENS[view.omen].kind === 'highStilts' ? r.highStiltsPoints : 0;
  let silt = view.board[d]?.silt ?? 0;
  let worth = 0;
  for (let f = from; f < outlook.floods.length; f++) {
    const forecast = outlook.floods[f] as Forecast;
    const flooded = at(forecast.flooded, d);
    worth += t.stilts * flooded * (r.stilthousePoints + silt + drums + (f === 0 ? highStilts : 0));
    worth += at(forecast.beside, d) * (r.besideGrain + silt) * outlook.grainWorth * t.grain;
    silt = Math.min(r.maxSilt, silt + flooded * usualSilt(view, d));
  }
  return worth + silt * r.endPointsPerSiltStilthouse;
}

function hasGuild(view: PlayerView, seat: number, card: GuildId): number {
  const player = view.players[seat];
  return player ? guildCount(player, card) : 0;
}

/** The best use of a free slot: keep a steading there, or raise it soon after. */
export function settleWorth(view: PlayerView, outlook: Outlook, d: DistrictId, t: Temperament): number {
  const player = playerIn(view, view.viewer ?? 0);
  const plain = steadingWorth(view, outlook, d, t, view.board[d]?.levee !== null);
  if (player.stilthouses < 1) return plain;
  const soon = actionsLeftNow(view) > 1 ? 0 : 1;
  const raised = stilthouseWorth(view, outlook, d, t, soon) - view.rules.raiseCost * outlook.grainWorth - outlook.actionWorth;
  return Math.max(plain, raised);
}

/** What a new levee here is worth: the steadings it saves, Varrun's points, and the push it adds. */
export function leveeWorth(view: PlayerView, outlook: Outlook, d: DistrictId, t: Temperament): number {
  const seat = view.viewer ?? 0;
  const place = view.board[d];
  const now = outlook.floods[0];
  if (!place || !now) return 0;
  const mine = pieceIn(place, seat);
  let used = 0;
  let stands = 1;
  for (const forecast of outlook.floods) {
    used += stands * at(forecast.flooded, d);
    stands *= 1 - at(forecast.flooded, d);
  }
  const saved = mine?.kind === 'steading' ? steadingWorth(view, outlook, d, t, true) - steadingWorth(view, outlook, d, t, false) : 0;
  // Pushing the river away helps a steading and hurts a stilthouse that wants the water.
  const push = leveeStrength(view, seat) / (now.swing * 4);
  const water = mine?.kind === 'stilthouse' ? -(view.rules.stilthousePoints + place.silt) : 0.6 * t.safety;
  return t.levees * (saved + push * at(now.flooded, d) * water) + used * leveeFloodPoints(view, seat);
}

/** What a guild card is worth to this seat over the rest of the game. */
export function guildWorth(view: PlayerView, outlook: Outlook, card: GuildId, t: Temperament): number {
  const r = view.rules;
  const seat = view.viewer ?? 0;
  const floods = outlook.floods.length;
  const grain = outlook.grainWorth * t.grain;
  const mine = Array.from({ length: DISTRICT_COUNT }, (_, d) => d).filter((d) => {
    const place = view.board[d];
    return place !== undefined && pieceIn(place, seat) !== null;
  });
  const actions = actionsLeftNow(view) - 1 + (floods - 1) * view.config.worksRounds;
  switch (card) {
    case 'granaryLease': {
      let paid = 0;
      for (const forecast of outlook.floods) {
        let dry = 1;
        for (const d of mine) dry *= 1 - at(forecast.beside, d);
        paid += 1 - dry;
      }
      return r.granaryLeaseGrain * paid * grain;
    }
    case 'siltRights': {
      let paid = 0;
      for (const forecast of outlook.floods) {
        for (const d of mine) if ((view.board[d]?.silt ?? 0) > 0) paid += at(forecast.beside, d);
      }
      return r.siltRightsGrain * (paid * 1.3 + (floods - 1) * 0.4) * grain;
    }
    case 'drumTower': {
      let hits = 0;
      for (const [f, forecast] of outlook.floods.entries()) {
        for (const d of mine) {
          const place = view.board[d];
          if (place && pieceIn(place, seat)?.kind === 'stilthouse') hits += at(forecast.flooded, d);
        }
        // Stilthouses still to be built.
        hits += Math.min(2, f * 0.35);
      }
      return r.drumTowerPoints * hits * t.stilts;
    }
    case 'scribesSeat':
      return r.scribesSeatCards * (floods - 1) * cardWorth(view);
    case 'springTide':
      return (floods * r.springTideStrength * cardWorth(view)) / 5;
    case 'tenantsUnion':
      return r.tenantsUnionDiscount * Math.min(playerIn(view, seat).steadings, actions * 0.4) * grain;
    case 'fanCharter': {
      const now = mine.filter((d) => FAN_TIERS.includes(tierOf(d))).length;
      return r.fanCharterPoints * Math.min(8, now * 0.85 + actions * 0.2);
    }
    case 'causeway': {
      const tiers = new Set(mine.map(tierOf)).size;
      return r.causewayPoints * Math.min(TIER_COUNT, tiers * 0.9 + actions * 0.25);
    }
  }
}

/** Points an average Current card is worth. Falls away as the hand fills up. */
export function cardWorth(view: PlayerView): number {
  const seat = view.viewer ?? 0;
  const held = view.own?.hand.length ?? 0;
  const left = view.config.floods - view.flood + 1;
  const need = left * 4;
  const coming = held + floodDraw(view, seat) * (left - 1);
  return coming >= need ? 0.15 : 0.15 + 0.35 * Math.min(1, (need - coming) / 6);
}
