import {
  GUILD,
  neighbours,
  OMENS,
  districtAt,
  FAN_TIERS,
  prophecy,
  reliefThreshold,
  step,
  SCORE_SOURCES,
  tierOf,
  TIER_COUNT,
  type DistrictId,
  type GuildId,
  type ProphecyId,
  type ScoreSource,
  type Side,
} from '@game/data';
import { emptyCommit, nextGuildCard, noPoints } from './create.ts';
import {
  besideGrain,
  commissionCost,
  districtOf,
  floodDraw,
  guildCount,
  hasPower,
  leveeFloodPoints,
  lostSteadingPoints,
  must,
  pieceIn,
  piecesOnBoard,
  playerAt,
  seatWithPower,
  settleCost,
  siltAdded,
  standingPull,
  stilthouseFlood,
  totalStrength,
  windOf,
} from './helpers.ts';
import { possibleFreeLevees, possibleSlides, slidesAllowed } from './legal.ts';
import { shuffle } from './rng.ts';
import type {
  Action,
  Bundle,
  Commit,
  GameEvent,
  GameResult,
  GameState,
  GrainSource,
  Offer,
  PublicState,
  PushPart,
  Seat,
  Sources,
  TierReveal,
} from './types.ts';

/** Collects events. The simulator passes null and skips the cost of building them. */
export type EventSink = GameEvent[] | null;

const ascending = (a: number, b: number) => a - b;

/** Carries out an action that `refusal` has already allowed. Changes the state in place. */
export function perform(s: GameState, action: Action, ev: EventSink): void {
  switch (action.type) {
    case 'advance':
      advance(s, ev);
      return;
    case 'place':
      placeOpening(s, action.seat, action.district, ev);
      return;
    case 'settle':
    case 'raise':
    case 'embank':
    case 'commission':
    case 'tithe':
    case 'gather':
      works(s, action, ev);
      nextWorksTurn(s, ev);
      return;
    case 'slide':
      slide(s, action.seat, action.from, action.to, ev);
      return;
    case 'freeLevee':
      districtOf(s, action.district).levee = action.seat;
      s.freeLevees++;
      ev?.push({ type: 'embanked', seat: action.seat, district: action.district, cost: 0, free: true });
      beginFreeLevee(s, ev);
      return;
    case 'skip':
      skip(s, action.seat, ev);
      return;
    case 'give':
      moveGrain(s, action.seat, action.to, action.grain, ev);
      return;
    case 'offer': {
      const offer: Offer = { id: s.nextId++, from: action.seat, to: action.to, give: action.give, ask: action.ask };
      s.offers.push(offer);
      s.ready[action.to] = false;
      ev?.push({ type: 'offered', offer });
      return;
    }
    case 'answer':
      answerOffer(s, action.offer, action.accept, ev);
      return;
    case 'withdraw':
      closeOffer(s, action.offer, 'withdrawn', ev);
      return;
    case 'pledge':
      makePledge(s, action.seat, action.to, action.tier, action.side, ev);
      return;
    case 'ready':
      s.ready[action.seat] = action.ready;
      if (s.ready.every(Boolean)) endParley(s, ev);
      return;
    case 'endParley':
      endParley(s, ev);
      return;
    case 'putCard':
      putCard(s, action.seat, action.tier, action.strength, action.side);
      ev?.push({ type: 'drafted', seat: action.seat });
      return;
    case 'takeBack':
      takeBack(s, action.seat, action.tier);
      ev?.push({ type: 'drafted', seat: action.seat });
      return;
    case 'sluice':
      commitOf(s, action.seat).sluice = action.tier;
      ev?.push({ type: 'drafted', seat: action.seat });
      return;
    case 'commit':
      for (let tier = 1; tier <= TIER_COUNT; tier++) takeBack(s, action.seat, tier);
      action.cards.forEach((card, i) => {
        if (card) putCard(s, action.seat, i + 1, card.strength, card.side);
      });
      commitOf(s, action.seat).sluice = action.sluice;
      lock(s, action.seat, ev);
      return;
    case 'lock':
      lock(s, action.seat, ev);
      return;
    case 'turnCard': {
      const card = must(commitOf(s, action.seat).cards[action.tier - 1], 'card to turn');
      card.side = card.side === 'W' ? 'E' : 'W';
      ev?.push({ type: 'cardTurned', seat: action.seat, tier: action.tier });
      s.turn = null;
      s.phase = 'river';
      return;
    }
    case 'discard':
      discard(s, action.seat, action.cards, ev);
      return;
  }
}

function advance(s: GameState, ev: EventSink): void {
  switch (s.phase) {
    case 'omen':
      beginFlood(s, ev);
      return;
    case 'river':
      resolveTier(s, ev);
      return;
    case 'beside':
      harvestBeside(s, ev);
      return;
    case 'under':
      harvestUnder(s, ev);
      return;
    case 'silt':
      harvestSilt(s, ev);
      return;
    case 'scoring':
      finish(s, ev);
      return;
  }
}

// ---------------------------------------------------------------- Shared pieces

function handOf(s: GameState, seat: Seat): number[] {
  return must(s.secret.hands[seat], 'hand');
}

function commitOf(s: GameState, seat: Seat): Commit {
  return must(s.secret.commits[seat], 'commit');
}

function gainGrain(s: GameState, seat: Seat, amount: number, source: GrainSource, ev: EventSink, district?: DistrictId) {
  if (amount === 0) return;
  playerAt(s, seat).grain += amount;
  ev?.push(district === undefined ? { type: 'grain', seat, amount, source } : { type: 'grain', seat, amount, source, district });
}

function gainPoints(s: GameState, seat: Seat, points: number, source: ScoreSource) {
  const player = playerAt(s, seat);
  player.points += points;
  player.sources[source] += points;
}

/** Draws Current cards, shuffling the discards in whenever the deck runs out. */
function draw(s: GameState, seat: Seat, wanted: number, ev: EventSink): void {
  const player = playerAt(s, seat);
  const deck = must(s.secret.decks[seat], 'deck');
  const drawn: number[] = [];
  while (drawn.length < wanted) {
    if (deck.length === 0) {
      if (player.discard.length === 0) break;
      ev?.push({ type: 'reshuffled', seat, amount: player.discard.length });
      deck.push(...shuffle(s.secret.rng, player.discard));
      player.discard = [];
    }
    drawn.push(must(deck.pop(), 'card'));
  }
  const hand = handOf(s, seat);
  hand.push(...drawn);
  hand.sort(ascending);
  ev?.push({ type: 'drew', seat, amount: drawn.length, wanted, cards: drawn.sort(ascending) });
}

// ---------------------------------------------------------------- Setup

/** Forward round the table, then back again, and so on. */
function openingSeat(s: PublicState, turnCount: number): Seat {
  const n = s.players.length;
  const round = Math.floor(turnCount / n);
  const place = turnCount % n;
  return (s.firstVoice + (round % 2 === 0 ? place : n - 1 - place)) % n;
}

function placeOpening(s: GameState, seat: Seat, district: DistrictId, ev: EventSink): void {
  districtOf(s, district).pieces.push({ owner: seat, kind: 'steading' });
  playerAt(s, seat).steadings--;
  ev?.push({ type: 'placed', seat, district });
  s.turnCount++;
  if (s.turnCount < s.players.length * s.rules.openingSteadings) {
    s.turn = openingSeat(s, s.turnCount);
  } else {
    s.turn = null;
    s.phase = 'omen';
  }
}

// ---------------------------------------------------------------- Omen

function beginFlood(s: GameState, ev: EventSink): void {
  const r = s.rules;
  const n = s.players.length;
  s.flood++;
  if (s.omen) s.pastOmens.push(s.omen);
  s.omen = must(s.secret.omens.shift(), 'omen');
  ev?.push({ type: 'floodBegan', flood: s.flood, omen: s.omen, lastFlood: s.flood === s.config.floods });

  for (let seat = 0; seat < n; seat++) {
    const player = playerAt(s, seat);
    player.settlesThisFlood = 0;
    player.tithesThisFlood = 0;
    gainGrain(s, seat, r.incomeGrain, 'flood', ev);
    if (OMENS[s.omen].kind === 'earlyRains') gainGrain(s, seat, r.earlyRainsGrain, 'earlyRains', ev);
  }

  if (s.flood >= r.reliefFromFlood) {
    for (let seat = 0; seat < n; seat++) {
      if (playersAhead(s, seat) >= reliefThreshold(r, n)) gainGrain(s, seat, r.reliefGrain, 'relief', ev);
    }
  }

  for (let seat = 0; seat < n; seat++) draw(s, seat, floodDraw(s, seat), ev);

  if (s.flood > 1) passFirstVoice(s, ev);
  s.slid = [];
  s.freeLevees = 0;
  s.phase = 'works';
  s.turnCount = 0;
  s.turn = s.firstVoice;
}

function playersAhead(s: PublicState, seat: Seat): number {
  const points = playerAt(s, seat).points;
  return s.players.filter((p) => p.points > points).length;
}

function passFirstVoice(s: GameState, ev: EventSink): void {
  const n = s.players.length;
  const fewest = Math.min(...s.players.map((p) => p.points));
  const tied: Seat[] = [];
  for (let i = 1; i <= n; i++) {
    const seat = (s.firstVoice + i) % n;
    if (playerAt(s, seat).points === fewest) tied.push(seat);
  }
  s.firstVoice = must(tied[0], 'First Voice');
  ev?.push({ type: 'firstVoice', seat: s.firstVoice, tied });
}

// ---------------------------------------------------------------- Works

type WorksAction = Extract<Action, { type: 'settle' | 'raise' | 'embank' | 'commission' | 'tithe' | 'gather' }>;

function works(s: GameState, action: WorksAction, ev: EventSink): void {
  const r = s.rules;
  const seat = action.seat;
  const player = playerAt(s, seat);
  switch (action.type) {
    case 'settle': {
      const cost = settleCost(s, seat, action.district);
      player.grain -= cost;
      player.steadings--;
      player.settlesThisFlood++;
      districtOf(s, action.district).pieces.push({ owner: seat, kind: 'steading' });
      ev?.push({ type: 'settled', seat, district: action.district, cost });
      return;
    }
    case 'raise': {
      player.grain -= r.raiseCost;
      player.steadings++;
      player.stilthouses--;
      must(pieceIn(districtOf(s, action.district), seat), 'steading').kind = 'stilthouse';
      ev?.push({ type: 'raised', seat, district: action.district, cost: r.raiseCost });
      return;
    }
    case 'embank':
      player.grain -= r.embankCost;
      districtOf(s, action.district).levee = seat;
      ev?.push({ type: 'embanked', seat, district: action.district, cost: r.embankCost, free: false });
      return;
    case 'commission':
      commission(s, seat, action.slot, action.card, ev);
      return;
    case 'tithe':
      player.grain -= r.titheCost;
      player.tithesThisFlood++;
      gainPoints(s, seat, r.tithePoints, 'tithes');
      ev?.push({ type: 'tithed', seat, cost: r.titheCost, points: r.tithePoints });
      return;
    case 'gather':
      if (action.take === 'grain') gainGrain(s, seat, r.gatherGrain, 'gather', ev);
      else draw(s, seat, r.gatherCards, ev);
      return;
  }
}

function commission(s: GameState, seat: Seat, slot: number, card: GuildId, ev: EventSink): void {
  const player = playerAt(s, seat);
  const cost = commissionCost(s, card);
  player.grain -= cost;
  if (GUILD[card].permanent) {
    player.guild.push(card);
  } else {
    const hand = handOf(s, seat);
    hand.push(s.rules.springTideStrength);
    hand.sort(ascending);
    player.springTides++;
  }
  const refill = nextGuildCard(s);
  s.guildRow[slot] = refill;
  ev?.push({ type: 'commissioned', seat, card, cost, slot, refill });
}

function nextWorksTurn(s: GameState, ev: EventSink): void {
  s.turnCount++;
  if (s.turnCount < s.players.length * s.config.worksRounds) {
    s.turn = (s.firstVoice + s.turnCount) % s.players.length;
    return;
  }
  s.turn = null;
  beginSlide(s, ev);
}

/** After Works: Tiska, then Varrun. Either is passed over when it has nothing it could do. */
function beginSlide(s: GameState, ev: EventSink): void {
  const tiska = seatWithPower(s, 'tiska');
  if (tiska !== null && s.slid.length < slidesAllowed(s) && possibleSlides(s, tiska).length > 0) {
    s.phase = 'slide';
    s.turn = tiska;
    return;
  }
  beginFreeLevee(s, ev);
}

function slide(s: GameState, seat: Seat, from: DistrictId, to: DistrictId, ev: EventSink): void {
  const start = districtOf(s, from);
  start.pieces = start.pieces.filter((piece) => piece.owner !== seat);
  districtOf(s, to).pieces.push({ owner: seat, kind: 'steading' });
  s.slid.push(to);
  ev?.push({ type: 'slid', seat, from, to });
  beginSlide(s, ev);
}

function beginFreeLevee(s: GameState, ev: EventSink): void {
  const varrun = seatWithPower(s, 'varrun');
  if (varrun !== null && s.freeLevees < s.rules.varrunFreeLevees && possibleFreeLevees(s, varrun).length > 0) {
    s.phase = 'freeLevee';
    s.turn = varrun;
    return;
  }
  beginParley(s, ev);
}

function skip(s: GameState, seat: Seat, ev: EventSink): void {
  if (s.phase === 'slide') {
    ev?.push({ type: 'skipped', seat, what: 'slide' });
    beginFreeLevee(s, ev);
  } else if (s.phase === 'freeLevee') {
    ev?.push({ type: 'skipped', seat, what: 'freeLevee' });
    beginParley(s, ev);
  } else {
    ev?.push({ type: 'skipped', seat, what: 'turnCard' });
    s.turn = null;
    s.phase = 'river';
  }
}

// ---------------------------------------------------------------- Parley

function beginParley(s: GameState, ev: EventSink): void {
  s.phase = 'parley';
  s.turn = null;
  s.ready.fill(false);
  s.pledges = [];
  ev?.push({ type: 'parleyBegan' });
}

function moveGrain(s: GameState, from: Seat, to: Seat, grain: number, ev: EventSink): void {
  if (grain === 0) return;
  playerAt(s, from).grain -= grain;
  playerAt(s, to).grain += grain;
  ev?.push({ type: 'gave', seat: from, to, grain });
}

function makePledge(s: GameState, from: Seat, to: Seat, tier: number, side: Side, ev: EventSink): void {
  playerAt(s, from).seals--;
  const pledge = { id: s.nextId++, from, to, tier, side, status: 'open' as const };
  s.pledges.push(pledge);
  ev?.push({ type: 'pledged', pledge: { ...pledge } });
}

function closeOffer(s: GameState, id: number, how: 'accepted' | 'declined' | 'withdrawn' | 'expired', ev: EventSink): Offer {
  const offer = must(
    s.offers.find((o) => o.id === id),
    'offer',
  );
  s.offers = s.offers.filter((o) => o.id !== id);
  ev?.push({ type: 'offerClosed', offer, how });
  return offer;
}

function answerOffer(s: GameState, id: number, accept: boolean, ev: EventSink): void {
  const offer = closeOffer(s, id, accept ? 'accepted' : 'declined', ev);
  if (!accept) return;
  handOver(s, offer.from, offer.to, offer.give, ev);
  handOver(s, offer.to, offer.from, offer.ask, ev);
}

function handOver(s: GameState, from: Seat, to: Seat, bundle: Bundle, ev: EventSink): void {
  moveGrain(s, from, to, bundle.grain, ev);
  if (bundle.pledge) makePledge(s, from, to, bundle.pledge.tier, bundle.pledge.side, ev);
}

function endParley(s: GameState, ev: EventSink): void {
  for (const offer of [...s.offers]) closeOffer(s, offer.id, 'expired', ev);
  ev?.push({ type: 'parleyEnded' });
  s.phase = 'commit';
  s.ready.fill(false);
  s.secret.commits = s.players.map(emptyCommit);
}

// ---------------------------------------------------------------- Commit

function takeBack(s: GameState, seat: Seat, tier: number): void {
  const commit = commitOf(s, seat);
  const card = commit.cards[tier - 1];
  if (!card) return;
  const hand = handOf(s, seat);
  hand.push(card.strength);
  hand.sort(ascending);
  commit.cards[tier - 1] = null;
  if (commit.sluice === tier) commit.sluice = null;
}

function putCard(s: GameState, seat: Seat, tier: number, strength: number, side: Side): void {
  const commit = commitOf(s, seat);
  const hadSluice = commit.sluice === tier;
  takeBack(s, seat, tier);
  const hand = handOf(s, seat);
  hand.splice(hand.indexOf(strength), 1);
  commit.cards[tier - 1] = { strength, side };
  if (hadSluice) commit.sluice = tier;
}

function lock(s: GameState, seat: Seat, ev: EventSink): void {
  s.ready[seat] = true;
  ev?.push({ type: 'locked', seat });
  if (!s.ready.every(Boolean)) return;
  ev?.push({ type: 'allLocked' });
  s.reveals = [];
  s.course = [];
  s.phase = 'river';
}

// ---------------------------------------------------------------- The river runs

function resolveTier(s: GameState, ev: EventSink): void {
  const tier = s.course.length + 1;
  const above = tier === 1 ? 0 : must(s.course[tier - 2], 'river position');
  const pull = standingPull(s, tier, above);
  const west: PushPart[] = [];
  const east: PushPart[] = [];
  s.secret.commits.forEach((commit, seat) => {
    const card = commit.cards[tier - 1];
    if (!card) return;
    const sluice = commit.sluice === tier ? s.rules.keshSluice : 0;
    (card.side === 'W' ? west : east).push({ kind: 'card', seat, strength: card.strength, sluice });
  });
  west.push(...pull.west);
  east.push(...pull.east);
  const westTotal = totalStrength(west);
  const eastTotal = totalStrength(east);
  const wind = windOf(s);

  let side: Side;
  let decidedBy: TierReveal['decidedBy'];
  if (westTotal !== eastTotal) {
    side = westTotal > eastTotal ? 'W' : 'E';
    decidedBy = 'strength';
  } else if (pull.oldBedSide) {
    side = pull.oldBedSide;
    decidedBy = 'oldBed';
  } else {
    side = wind;
    decidedBy = 'wind';
  }

  const spent: Seat[] = [];
  const kept: Seat[] = [];
  const shown: (Side | null)[] = [];
  s.secret.commits.forEach((commit, seat) => {
    const card = commit.cards[tier - 1];
    shown.push(card?.side ?? null);
    if (!card) return;
    commit.cards[tier - 1] = null;
    if (commit.sluice === tier) commit.sluice = null;
    if (card.side === side) {
      playerAt(s, seat).discard.push(card.strength);
      spent.push(seat);
    } else {
      const hand = handOf(s, seat);
      hand.push(card.strength);
      hand.sort(ascending);
      kept.push(seat);
    }
  });

  const position = step(above, side);
  s.course.push(position);
  const reveal: TierReveal = {
    flood: s.flood,
    tier,
    west: { district: pull.westDistrict, total: westTotal, parts: west },
    east: { district: pull.eastDistrict, total: eastTotal, parts: east },
    side,
    position,
    decidedBy,
    oldBedSide: pull.oldBedSide,
    wind,
    spent,
    kept,
  };
  s.reveals.push(reveal);
  ev?.push({ type: 'tierResolved', reveal });

  for (const pledge of s.pledges) {
    if (pledge.tier !== tier) continue;
    const side = shown[pledge.from] ?? null;
    const kept = side === pledge.side;
    pledge.status = kept ? 'kept' : 'broken';
    if (kept) playerAt(s, pledge.from).seals++;
    else playerAt(s, pledge.to).heldSeals.push(pledge.from);
    ev?.push({ type: 'pledgeJudged', pledge: { ...pledge }, shown: side });
  }

  if (tier === TIER_COUNT) {
    s.phase = 'beside';
    return;
  }
  const yalde = seatWithPower(s, 'yalde');
  if (tier === s.rules.yaldeTurnsAfterTier && yalde !== null && commitOf(s, yalde).cards.some(Boolean)) {
    s.phase = 'turnCard';
    s.turn = yalde;
  }
}

// ---------------------------------------------------------------- Harvest

/** Districts the river ran through this flood, tier I to V. */
export function floodedDistricts(s: PublicState): DistrictId[] {
  return s.course.map((position, i) => districtAt(i + 1, position));
}

export function besideDistricts(s: PublicState): DistrictId[] {
  return floodedDistricts(s).flatMap(neighbours);
}

function harvestBeside(s: GameState, ev: EventSink): void {
  const r = s.rules;
  const beside = besideDistricts(s);
  for (const district of beside) {
    for (const piece of districtOf(s, district).pieces) {
      gainGrain(s, piece.owner, besideGrain(s, district), 'beside', ev, district);
    }
  }
  for (let seat = 0; seat < s.players.length; seat++) {
    const mine = beside.filter((district) => pieceIn(districtOf(s, district), seat));
    if (mine.length === 0) continue;
    const player = playerAt(s, seat);
    const silted = mine.filter((district) => districtOf(s, district).silt > 0).length;
    gainGrain(s, seat, r.granaryLeaseGrain * guildCount(player, 'granaryLease'), 'granaryLease', ev);
    gainGrain(s, seat, r.siltRightsGrain * guildCount(player, 'siltRights') * silted, 'siltRights', ev);
    if (hasPower(s, seat, 'ombrel')) gainGrain(s, seat, r.ombrelGrain, 'ombrel', ev);
  }
  s.phase = 'under';
}

function harvestUnder(s: GameState, ev: EventSink): void {
  for (const district of floodedDistricts(s)) {
    const place = districtOf(s, district);
    for (const piece of place.pieces) {
      if (piece.kind !== 'stilthouse') continue;
      const { points, silt, highStilts, drumTowers } = stilthouseFlood(s, piece.owner, district);
      gainPoints(s, piece.owner, points, 'stilthouses');
      ev?.push({ type: 'stilthouseScored', seat: piece.owner, district, points, silt, highStilts, drumTowers });
    }
    const steadings = place.pieces.filter((piece) => piece.kind === 'steading').map((piece) => piece.owner);
    if (place.levee !== null) {
      const seat = place.levee;
      const points = leveeFloodPoints(s, seat);
      if (points > 0) gainPoints(s, seat, points, 'levees');
      place.levee = null;
      ev?.push({ type: 'leveeTook', district, seat, points, saved: steadings });
      continue;
    }
    for (const seat of steadings) {
      const points = lostSteadingPoints(s, seat);
      gainPoints(s, seat, points, 'lostSteadings');
      playerAt(s, seat).steadings++;
      ev?.push({ type: 'steadingLost', seat, district, points });
    }
    if (steadings.length > 0) place.pieces = place.pieces.filter((piece) => piece.kind === 'stilthouse');
  }
  s.phase = 'silt';
}

function harvestSilt(s: GameState, ev: EventSink): void {
  for (const district of floodedDistricts(s)) {
    const place = districtOf(s, district);
    const from = place.silt;
    place.silt = Math.min(s.rules.maxSilt, from + siltAdded(s, tierOf(district)));
    if (place.silt !== from) ev?.push({ type: 'silted', district, from, to: place.silt });
  }
  if (s.flood === s.config.floods) {
    endFlood(s);
    s.phase = 'scoring';
    return;
  }
  s.ready = s.secret.hands.map((hand) => hand.length <= s.rules.handLimit);
  if (s.ready.every(Boolean)) endFlood(s);
  else s.phase = 'discard';
}

function discard(s: GameState, seat: Seat, cards: number[], ev: EventSink): void {
  const hand = handOf(s, seat);
  for (const card of cards) hand.splice(hand.indexOf(card), 1);
  playerAt(s, seat).discard.push(...cards);
  s.ready[seat] = true;
  ev?.push({ type: 'discarded', seat, cards: [...cards].sort(ascending) });
  if (s.ready.every(Boolean)) endFlood(s);
}

/** This flood's course becomes the old bed. */
function endFlood(s: GameState): void {
  s.oldBed = s.course;
  s.courses.push(s.course);
  s.course = [];
  s.phase = 'omen';
}

// ---------------------------------------------------------------- The end

/** The points a seat would add if the game were scored now. `mouth` is the river's last mouth. */
export function endPoints(s: PublicState, seat: Seat, prophecies: ProphecyId[], mouth: number | null): Sources {
  const r = s.rules;
  const player = playerAt(s, seat);
  const points = noPoints();
  const tiers = new Set<number>();
  let inFan = 0;
  s.board.forEach((place, district) => {
    const piece = pieceIn(place, seat);
    if (!piece) return;
    const tier = tierOf(district);
    tiers.add(tier);
    if (FAN_TIERS.includes(tier)) inFan++;
    if (piece.kind === 'steading') points.siltSteadings += place.silt * r.endPointsPerSiltSteading;
    else points.siltStilthouses += place.silt * r.endPointsPerSiltStilthouse;
  });
  if (mouth !== null) {
    for (const id of prophecies) {
      const card = prophecy(id);
      if (card.mouths.includes(mouth)) points.prophecies += card.points(r);
    }
  }
  points.guild =
    guildCount(player, 'fanCharter') * inFan * r.fanCharterPoints + guildCount(player, 'causeway') * tiers.size * r.causewayPoints;
  points.seals = player.heldSeals.length * r.sealPoints;
  points.grain = Math.floor(player.grain / r.grainPerPoint);
  return points;
}

function finish(s: GameState, ev: EventSink): void {
  const mouth = s.oldBed?.[TIER_COUNT - 1] ?? null;
  for (let seat = 0; seat < s.players.length; seat++) {
    const added = endPoints(s, seat, must(s.secret.prophecies[seat], 'prophecies'), mouth);
    for (const source of SCORE_SOURCES) {
      if (added[source] === 0) continue;
      gainPoints(s, seat, added[source], source);
      ev?.push({ type: 'finalPoints', seat, source, points: added[source] });
    }
  }
  s.result = rank(s);
  s.result.prophecies = s.secret.prophecies.map((cards) => [...cards]);
  s.phase = 'finished';
  ev?.push({ type: 'gameOver', result: s.result });
}

/** Most points, then most grain, then most pieces, then a shared victory. */
export function rank(s: PublicState): GameResult {
  const table = s.players.map((p, seat) => ({ seat, points: p.points, grain: p.grain, pieces: piecesOnBoard(s, seat) }));
  type Row = (typeof table)[number];
  const compare = (a: Row, b: Row) => b.points - a.points || b.grain - a.grain || b.pieces - a.pieces;
  table.sort((a, b) => compare(a, b) || a.seat - b.seat);
  const ranking: GameResult['ranking'] = [];
  table.forEach((row, i) => {
    const before = table[i - 1];
    const place = before && compare(before, row) === 0 ? must(ranking[i - 1], 'rank').place : i + 1;
    ranking.push({ seat: row.seat, place });
  });
  const first = must(table[0], 'winner');
  const second = must(table[1], 'runner-up');
  const decidedBy =
    first.points !== second.points
      ? 'points'
      : first.grain !== second.grain
        ? 'grain'
        : first.pieces !== second.pieces
          ? 'pieces'
          : 'shared';
  return { winners: ranking.filter((r) => r.place === 1).map((r) => r.seat), decidedBy, ranking, prophecies: [] };
}
