import { describe, expect, it } from 'vitest';
import { findDistrict, GUILD_IDS } from '@game/data';
import { legalActions } from '@game/engine';
import { act, build, giveGuild, refused, setLevee, setSilt, table, works } from '../helpers.ts';

const MARKET = findDistrict('Tern Market');

describe('opening steadings', () => {
  it('go round the table and back again, free, with slot and one-piece limits', () => {
    let s = table({ firstPlayer: 2 });
    const order: number[] = [];
    const places = ['Upper Weir', 'Upper Weir', 'Upper Weir', 'Bellwether', 'Hollow Kiln', 'Tern Market', 'Sedge Gate', 'Salt Row'];
    for (const place of places) {
      order.push(s.turn!);
      s = act(s, { type: 'place', seat: s.turn!, district: findDistrict(place) }).state;
    }
    expect(order).toEqual([2, 3, 0, 1, 1, 0, 3, 2]);
    expect(s.phase).toBe('omen');
    expect(s.players.map((p) => p.steadings)).toEqual([6, 6, 6, 6]);
    expect(s.players[0]!.grain).toBe(s.rules.startingGrain.maroun);
  });

  it('refuses a full district, a second piece and playing out of turn', () => {
    let s = table();
    s = act(s, { type: 'place', seat: 0, district: MARKET }).state;
    expect(refused(s, { type: 'place', seat: 0, district: 3 })).toBe("It is Joel's turn.");
    s = act(s, { type: 'place', seat: 1, district: MARKET }).state;
    s = act(s, { type: 'place', seat: 2, district: MARKET }).state;
    expect(refused(s, { type: 'place', seat: 3, district: MARKET })).toBe('Tern Market is full.');
    s = act(s, { type: 'place', seat: 3, district: 0 }).state;
    expect(refused(s, { type: 'place', seat: 3, district: 0 })).toBe('You already have a piece in Upper Weir.');
  });
});

describe('Settle', () => {
  it('costs 1 grain plus the silt and uses a steading from supply', () => {
    const s = works(table(), 0, { grain: 5 });
    setSilt(s, 'Tern Market', 2);
    const { state, events } = act(s, { type: 'settle', seat: 0, district: MARKET });
    expect(state.players[0]!.grain).toBe(2);
    expect(state.players[0]!.steadings).toBe(7);
    expect(state.board[MARKET]!.pieces).toEqual([{ owner: 0, kind: 'steading' }]);
    expect(events[0]).toEqual({ type: 'settled', seat: 0, district: MARKET, cost: 3 });
  });

  it('is refused without the grain, a slot, a supply, or where you already are', () => {
    const s = works(table(), 0, { grain: 2 });
    setSilt(s, 'Tern Market', 2);
    expect(refused(s, { type: 'settle', seat: 0, district: MARKET })).toBe('You need 3 grain, you have 2.');
    build(s, 0, 'Upper Weir');
    expect(refused(s, { type: 'settle', seat: 0, district: 0 })).toBe('You already have a piece in Upper Weir.');
    for (const seat of [1, 2, 3]) build(s, seat, 'Bellwether');
    expect(refused(s, { type: 'settle', seat: 0, district: 1 })).toBe('Bellwether is full.');
    s.players[0]!.steadings = 0;
    expect(refused(s, { type: 'settle', seat: 0, district: 2 })).toBe('You have no steading left in your supply.');
  });

  it('allows three pieces in a district up to 6 players and four from 7', () => {
    for (const [count, slots] of [
      [4, 3],
      [5, 3],
      [6, 3],
      [7, 4],
      [8, 4],
    ] as const) {
      const s = works(table({ count }), 0, { grain: 5 });
      for (let seat = 1; seat < slots; seat++) build(s, seat, 'Tern Market');
      const next = works(act(s, { type: 'settle', seat: 0, district: MARKET }).state, slots, { grain: 5 });
      if (slots < count) expect(refused(next, { type: 'settle', seat: slots, district: MARKET })).toBe('Tern Market is full.');
    }
  });
});

describe('Raise', () => {
  it('costs 3 and swaps a steading for a stilthouse', () => {
    const s = works(table(), 0, { grain: 4 });
    build(s, 0, 'Tern Market');
    const { state } = act(s, { type: 'raise', seat: 0, district: MARKET });
    expect(state.players[0]!.grain).toBe(1);
    expect(state.players[0]!.steadings).toBe(8);
    expect(state.players[0]!.stilthouses).toBe(4);
    expect(state.board[MARKET]!.pieces).toEqual([{ owner: 0, kind: 'stilthouse' }]);
  });

  it('is refused without a steading, a stilthouse in supply, or the grain', () => {
    const s = works(table(), 0, { grain: 2 });
    expect(refused(s, { type: 'raise', seat: 0, district: MARKET })).toBe('You have no steading in Tern Market.');
    build(s, 0, 'Tern Market');
    expect(refused(s, { type: 'raise', seat: 0, district: MARKET })).toBe('You need 3 grain, you have 2.');
    build(s, 0, 'Upper Weir', 'stilthouse');
    expect(refused(s, { type: 'raise', seat: 0, district: 0 })).toBe('You already have a stilthouse in Upper Weir.');
    s.players[0]!.stilthouses = 0;
    expect(refused(s, { type: 'raise', seat: 0, district: MARKET })).toBe('You have no stilthouse left in your supply.');
  });
});

describe('Embank', () => {
  it('costs 2 and leaves a levee where you have a steading', () => {
    const s = works(table(), 0, { grain: 2 });
    build(s, 0, 'Tern Market');
    const { state } = act(s, { type: 'embank', seat: 0, district: MARKET });
    expect(state.players[0]!.grain).toBe(0);
    expect(state.board[MARKET]!.levee).toBe(0);
  });

  it('is refused on a stilthouse alone, on a second levee, or without the grain', () => {
    const s = works(table(), 0, { grain: 1 });
    build(s, 0, 'Tern Market', 'stilthouse');
    expect(refused(s, { type: 'embank', seat: 0, district: MARKET })).toBe('You need a steading in Tern Market to build a levee there.');
    build(s, 0, 'Upper Weir');
    expect(refused(s, { type: 'embank', seat: 0, district: 0 })).toBe('You need 2 grain, you have 1.');
    setLevee(s, 'Upper Weir', 1);
    expect(refused(s, { type: 'embank', seat: 0, district: 0 })).toBe('Upper Weir already has a levee.');
  });
});

describe('Commission', () => {
  it('costs the printed price, takes the card and refills the row', () => {
    for (const card of GUILD_IDS) {
      const s = works(table(), 0, { grain: 5 });
      s.guildRow[1] = card;
      const next = s.secret.guildDeck.at(-1);
      const { state } = act(s, { type: 'commission', seat: 0, slot: 1, card });
      expect(state.players[0]!.grain).toBe(5 - s.rules.guildCost[card]);
      expect(state.players[0]!.guild).toEqual(card === 'springTide' ? [] : [card]);
      expect(state.guildRow[1]).toBe(next);
      expect(state.secret.guildDeck).toHaveLength(27);
    }
  });

  it('stops at 4 permanent cards, but Spring Tide does not count', () => {
    const s = works(table(), 0, { grain: 9 });
    giveGuild(s, 0, 'causeway', 'causeway', 'drumTower', 'siltRights');
    s.guildRow = ['fanCharter', 'springTide', 'causeway', 'drumTower'];
    expect(refused(s, { type: 'commission', seat: 0, slot: 0, card: 'fanCharter' })).toBe(
      'You already hold 4 guild cards, the most allowed.',
    );
    const { state } = act(s, { type: 'commission', seat: 0, slot: 1, card: 'springTide' });
    expect(state.players[0]!.springTides).toBe(1);
    expect(state.players[0]!.guild).toHaveLength(4);
  });

  it('is refused without the grain or when the card has gone', () => {
    const s = works(table(), 0, { grain: 1 });
    s.guildRow = ['causeway', 'springTide', 'causeway', 'drumTower'];
    expect(refused(s, { type: 'commission', seat: 0, slot: 0, card: 'causeway' })).toBe('You need 3 grain, you have 1.');
    expect(refused(s, { type: 'commission', seat: 0, slot: 0, card: 'drumTower' })).toBe('That guild card is not in the row.');
  });

  it('leaves the row short when the guild deck runs out', () => {
    const s = works(table(), 0, { grain: 5 });
    s.guildRow = ['causeway', 'springTide', 'causeway', 'drumTower'];
    s.secret.guildDeck = [];
    const { state } = act(s, { type: 'commission', seat: 0, slot: 2, card: 'causeway' });
    expect(state.guildRow).toEqual(['causeway', 'springTide', null, 'drumTower']);
  });
});

describe('Tithe', () => {
  it('turns 3 grain into 2 points, once per flood', () => {
    let s = works(table(), 0, { grain: 7 });
    s = act(s, { type: 'tithe', seat: 0 }).state;
    expect(s.players[0]!.grain).toBe(4);
    expect(s.players[0]!.points).toBe(2);
    expect(s.players[0]!.sources.tithes).toBe(2);
    s.turn = 0;
    expect(refused(s, { type: 'tithe', seat: 0 })).toBe('You have already tithed this flood.');
  });

  it('is refused without the grain', () => {
    expect(refused(works(table(), 0, { grain: 2 }), { type: 'tithe', seat: 0 })).toBe('You need 3 grain, you have 2.');
  });
});

describe('Gather', () => {
  it('takes 2 grain or draws 2 cards, free, and is always open', () => {
    const s = works(table(), 0, { grain: 0 });
    expect(act(s, { type: 'gather', seat: 0, take: 'grain' }).state.players[0]!.grain).toBe(2);
    const drew = act(s, { type: 'gather', seat: 0, take: 'cards' }).state;
    expect(drew.secret.hands[0]).toHaveLength(5);
    expect(drew.secret.decks[0]).toHaveLength(9);
    expect(legalActions(s, 0).filter((a) => a.type === 'gather')).toHaveLength(2);
  });
});

describe('turns in Works', () => {
  const gatherAll = (count: number, shortWorks?: boolean) => {
    let s = works(table({ count, shortWorks, powers: false }), 1, { flood: 1 });
    const order: number[] = [];
    while (s.phase === 'works') {
      order.push(s.turn!);
      s = act(s, { type: 'gather', seat: s.turn!, take: 'grain' }).state;
    }
    expect(s.phase).toBe('parley');
    return order;
  };

  it('start at First Voice and go clockwise twice up to 6 players', () => {
    expect(gatherAll(4)).toEqual([1, 2, 3, 0, 1, 2, 3, 0]);
    expect(gatherAll(6)).toHaveLength(12);
  });

  it('go round once with 7 or 8 players, unless the host switches it', () => {
    expect(gatherAll(7)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(gatherAll(8)).toHaveLength(8);
    expect(gatherAll(8, false)).toHaveLength(16);
    expect(gatherAll(4, true)).toHaveLength(4);
  });

  it('refuse an action in the wrong phase, in words', () => {
    const s = table();
    expect(refused(s, { type: 'tithe', seat: 0 })).toBe('That belongs to Works. Now it is placing opening steadings.');
  });
});
