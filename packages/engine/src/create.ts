import {
  DISTRICT_COUNT,
  guildCards,
  HOUSE_IDS,
  OMEN_CARDS,
  prophecyCards,
  RULES,
  SCORE_SOURCES,
  TIER_COUNT,
  type GuildId,
  type HouseId,
} from '@game/data';
import { hasPower, must } from './helpers.ts';
import { nextInt, seedRng, shuffle } from './rng.ts';
import type { Commit, GameSetup, GameState, Player, Sources } from './types.ts';

export function noPoints(): Sources {
  return Object.fromEntries(SCORE_SOURCES.map((source) => [source, 0])) as Sources;
}

export function emptyCommit(): Commit {
  return { cards: Array<null>(TIER_COUNT).fill(null), sluice: null };
}

/** Deals a new game. The same setup and seed always give the same game. */
export function createGame(setup: GameSetup, seed: string | number): GameState {
  const rules = setup.rules ?? RULES;
  const count = setup.players.length;
  if (count < rules.minPlayers || count > rules.maxPlayers) {
    throw new Error(`The game is for ${rules.minPlayers} to ${rules.maxPlayers} players.`);
  }
  const chosen = setup.players.flatMap((p) => (p.house ? [p.house] : []));
  if (new Set(chosen).size !== chosen.length) throw new Error('Two players cannot have the same House.');
  if (setup.firstPlayer !== undefined && !setup.players[setup.firstPlayer]) throw new Error('There is no such first player.');

  const first = setup.mode === 'first-flood';
  const housePowers = setup.housePowers ?? !first;
  const shortWorks = setup.shortWorks ?? count >= rules.largeTableFrom;
  const rng = seedRng(seed);

  const spare = shuffle(rng, HOUSE_IDS.filter((house) => !chosen.includes(house)) as HouseId[]);
  const players: Player[] = setup.players.map((p) => {
    const house = p.house ?? must(spare.pop(), 'a spare House');
    return {
      name: p.name,
      house,
      grain: housePowers ? rules.startingGrain[house] : rules.startingGrainWithoutPowers,
      points: 0,
      sources: noPoints(),
      steadings: rules.steadingSupply,
      stilthouses: rules.stilthouseSupply,
      seals: rules.sealSupply,
      heldSeals: [],
      guild: [],
      springTides: 0,
      discard: [],
      settlesThisFlood: 0,
      tithesThisFlood: 0,
    };
  });

  const state: GameState = {
    rules,
    config: {
      mode: first ? 'first-flood' : 'full',
      floods: first ? rules.firstFloodFloods : rules.floods,
      housePowers,
      shortWorks,
      worksRounds: shortWorks ? rules.shortWorksRounds : rules.worksRounds,
      guildCards: !first,
      prophecies: !first,
      pledges: !first,
    },
    phase: 'setup',
    flood: 0,
    board: Array.from({ length: DISTRICT_COUNT }, () => ({ silt: 0, levee: null, pieces: [] })),
    players,
    firstVoice: 0,
    turn: 0,
    turnCount: 0,
    omen: null,
    pastOmens: [],
    oldBed: null,
    course: [],
    reveals: [],
    courses: [],
    ready: players.map(() => false),
    guildRow: [],
    offers: [],
    pledges: [],
    nextId: 1,
    slid: [],
    freeLevees: 0,
    result: null,
    secret: {
      rng,
      hands: [],
      decks: [],
      commits: players.map(emptyCommit),
      prophecies: players.map(() => []),
      omens: [],
      guildDeck: [],
    },
  };

  const secret = state.secret;
  for (let seat = 0; seat < count; seat++) {
    const deck = shuffle(rng, [...rules.currentDeck]);
    secret.hands.push(deck.splice(-rules.startingHand).sort((a, b) => a - b));
    secret.decks.push(deck);
  }
  if (state.config.prophecies) {
    const deck = shuffle(rng, prophecyCards(rules));
    for (let seat = 0; seat < count; seat++) {
      const dealt = hasPower(state, seat, 'maroun') ? rules.marounProphecies : rules.propheciesDealt;
      secret.prophecies[seat] = deck.splice(-dealt);
    }
  }
  if (state.config.guildCards) {
    secret.guildDeck = shuffle(rng, guildCards(rules));
    for (let slot = 0; slot < rules.guildRow; slot++) state.guildRow.push(nextGuildCard(state));
  }
  secret.omens = shuffle(rng, [...OMEN_CARDS]).slice(0, state.config.floods);
  state.firstVoice = setup.firstPlayer ?? nextInt(rng, count);
  state.turn = state.firstVoice;
  return state;
}

/** Takes the next guild card for the row, or null when the deck has run out. */
export function nextGuildCard(s: GameState): GuildId | null {
  if (s.rules.guildRefill === 'random') {
    const kinds = guildCards({ ...s.rules, guildCopies: 1 });
    return kinds[nextInt(s.secret.rng, kinds.length)] ?? null;
  }
  return s.secret.guildDeck.pop() ?? null;
}
