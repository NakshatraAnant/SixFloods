import { describe, expect, it } from 'vitest';
import { OMEN_CARDS, OMENS, type OmenId } from '@game/data';
import { besideGrain, type GameState } from '@game/engine';
import { advance, build, giveGuild, river, setSilt, settleDown, table, findDistrict } from '../helpers.ts';

/** A game about to reveal the omen of a given flood. */
function beforeFlood(s: GameState, flood: number, omen: OmenId = 'wind-W'): GameState {
  s.phase = 'omen';
  s.turn = null;
  s.flood = flood - 1;
  s.secret.omens = [omen, 'wind-E', 'wind-E', 'wind-E', 'wind-E', 'wind-E'];
  return s;
}

describe('the omen step', () => {
  it('uses 18 omens, with one west and one east of each special pair', () => {
    expect(OMEN_CARDS).toHaveLength(18);
    for (const kind of ['dryBed', 'deepBed', 'heavyWater', 'earlyRains', 'highStilts']) {
      const pair = OMEN_CARDS.map((id) => OMENS[id]).filter((omen) => omen.kind === kind);
      expect(pair.map((omen) => omen.wind).sort()).toEqual(['E', 'W']);
    }
    expect(OMEN_CARDS.filter((id) => id === 'wind-W')).toHaveLength(4);
    expect(OMEN_CARDS.filter((id) => id === 'wind-E')).toHaveLength(4);
  });

  it('pays everyone 1 grain and deals 3 cards', () => {
    const s = beforeFlood(table({ count: 4 }), 1);
    const before = s.players.map((p) => p.grain);
    const { state } = advance(s);
    expect(state.players.map((p, i) => p.grain - before[i]!)).toEqual([1, 1, 1, 1]);
    expect(state.secret.hands.map((hand) => hand.length)).toEqual([6, 6, 6, 6]);
    expect(state.phase).toBe('works');
    expect(state.flood).toBe(1);
  });

  it('pays 1 more with Early Rains', () => {
    const s = beforeFlood(table(), 1, 'earlyRains-E');
    const before = s.players.map((p) => p.grain);
    expect(advance(s).state.players.map((p, i) => p.grain - before[i]!)).toEqual([2, 2, 2, 2]);
  });
});

describe('relief', () => {
  const needed: Record<number, number> = { 4: 2, 5: 3, 6: 3, 7: 4, 8: 4 };

  for (const [countText, ahead] of Object.entries(needed)) {
    const count = Number(countText);
    it(`goes to a player with at least ${ahead} of ${count} players strictly ahead`, () => {
      const s = beforeFlood(table({ count, powers: false }), 2);
      s.players.forEach((p, seat) => {
        p.points = count - seat;
      });
      const before = s.players.map((p) => p.grain);
      const gained = advance(s).state.players.map((p, i) => p.grain - before[i]!);
      expect(gained).toEqual(s.players.map((_, seat) => (seat >= ahead ? 3 : 1)));
    });
  }

  it('is not paid in flood 1, nor to players who are only level', () => {
    const first = beforeFlood(table({ powers: false }), 1);
    first.players.forEach((p, seat) => {
      p.points = 4 - seat;
    });
    expect(advance(first).state.players.map((p) => p.grain)).toEqual([6, 6, 6, 6]);
    const level = beforeFlood(table({ powers: false }), 2);
    level.players.forEach((p, seat) => {
      p.points = seat === 0 ? 5 : 3;
    });
    expect(advance(level).state.players.map((p) => p.grain)).toEqual([6, 6, 6, 6]);
  });
});

describe('First Voice', () => {
  const next = (points: number[], holder: number) => {
    const s = beforeFlood(table({ count: points.length, powers: false }), 3);
    points.forEach((value, seat) => {
      s.players[seat]!.points = value;
    });
    s.firstVoice = holder;
    const { state } = advance(s);
    expect(state.turn).toBe(state.firstVoice);
    return state.firstVoice;
  };

  it('goes to the fewest points', () => {
    expect(next([5, 2, 7, 9], 0)).toBe(1);
  });

  it('breaks a tie clockwise from the left of the previous holder', () => {
    expect(next([3, 3, 9, 3], 0)).toBe(1);
    expect(next([3, 9, 9, 3], 0)).toBe(3);
    expect(next([3, 3, 9, 9], 1)).toBe(0);
    expect(next([4, 4, 4, 4], 3)).toBe(0);
  });

  it('may return to the holder, who is asked last in a tie', () => {
    expect(next([1, 9, 9, 9], 0)).toBe(0);
    expect(next([1, 9, 1, 9], 0)).toBe(2);
  });

  it('stays with the random first player in flood 1', () => {
    const s = beforeFlood(table({ firstPlayer: 2 }), 1);
    s.players[0]!.points = -1;
    expect(advance(s).state.firstVoice).toBe(2);
  });
});

describe('drawing cards', () => {
  it('shuffles the discards in when the deck runs out in mid-draw', () => {
    const s = beforeFlood(table({ powers: false }), 2);
    s.secret.hands[0] = [1, 2];
    s.secret.decks[0] = [5];
    s.players[0]!.discard = [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4];
    const { state, events } = advance(s);
    expect(state.secret.hands[0]).toHaveLength(5);
    expect(state.secret.hands[0]).toContain(5);
    expect(state.players[0]!.discard).toEqual([]);
    expect(state.secret.decks[0]).toHaveLength(9);
    expect(events).toContainEqual({ type: 'reshuffled', seat: 0, amount: 11 });
  });

  it('stops when deck and discards are both empty', () => {
    const s = beforeFlood(table({ powers: false }), 2);
    s.secret.hands[0] = [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4];
    s.secret.decks[0] = [];
    s.players[0]!.discard = [5];
    const { state, events } = advance(s);
    expect(state.secret.hands[0]).toHaveLength(14);
    expect(events).toContainEqual({ type: 'drew', seat: 0, amount: 1, wanted: 3, cards: [5] });
  });

  it("gives 1 more for Yalde and for each Scribe's Seat", () => {
    const s = beforeFlood(table({ houses: ['yalde', 'maroun', 'suvan', 'ombrel'] }), 1);
    giveGuild(s, 0, 'scribesSeat');
    giveGuild(s, 1, 'scribesSeat', 'scribesSeat');
    expect(advance(s).state.secret.hands.map((hand) => hand.length - 3)).toEqual([5, 5, 3, 3]);
  });
});

describe('omens that change the flood', () => {
  const bed = ['Bellwether', 'Tern Market', 'Lantern Bar', 'Netmakers', 'Broken Quay'];

  it('Dry Bed takes away the push but still breaks a tie', () => {
    const { state } = advance(river(table(), {}, { flood: 2, omen: 'dryBed-W', oldBed: bed }));
    const reveal = state.reveals[0]!;
    expect(reveal.east).toMatchObject({ total: 0, parts: [{ kind: 'oldBed', strength: 0 }] });
    expect(reveal.decidedBy).toBe('oldBed');
    expect(reveal.side).toBe('E');
    const pushed = advance(river(table(), { 0: { 1: 'W1' } }, { flood: 2, omen: 'dryBed-E', oldBed: bed })).state;
    expect(pushed.reveals[0]!.side).toBe('W');
  });

  it('Deep Bed doubles the push to 4', () => {
    const { state } = advance(river(table(), { 0: { 1: 'W3' } }, { flood: 2, omen: 'deepBed-W', oldBed: bed }));
    expect(state.reveals[0]!.east.total).toBe(4);
    expect(state.reveals[0]!.side).toBe('E');
  });

  it('Heavy Water doubles the silt, up to 3', () => {
    const s = river(table(), {}, { omen: 'heavyWater-W' });
    setSilt(s, 'Hollow Kiln', 2);
    const { state } = advance(s, 8);
    expect(state.board[findDistrict('Upper Weir')]!.silt).toBe(2);
    expect(state.board[findDistrict('Hollow Kiln')]!.silt).toBe(3);
    expect(state.board[findDistrict('Salt Row')]!.silt).toBe(3);
  });

  it('High Stilts adds 1 to each flooded stilthouse', () => {
    const s = river(table(), {}, { omen: 'highStilts-W' });
    build(s, 0, 'Upper Weir', 'stilthouse');
    expect(advance(s, 7).state.players[0]!.points).toBe(4);
  });

  it('plain silt is 1 in tiers I to III, 2 in IV and V, and stops at 3', () => {
    const s = river(table(), {}, { omen: 'wind-W' });
    setSilt(s, 'Old Ropewalk', 3);
    setSilt(s, 'Gull Mouth', 2);
    const { state } = settleDown(s);
    const silt = (name: string) => state.board[findDistrict(name)]!.silt;
    expect([silt('Upper Weir'), silt('Hollow Kiln'), silt('Old Ropewalk'), silt('Salt Row'), silt('Gull Mouth')]).toEqual([1, 1, 3, 2, 3]);
    expect(besideGrain(state, findDistrict('Salt Row'))).toBe(3);
  });
});
