import { describe, expect, it } from 'vitest';
import { findDistrict } from '@game/data';
import { advance, act, build, river, setLevee, settleDown, table, refused } from '../helpers.ts';

const bed = ['Bellwether', 'Tern Market', 'Lantern Bar', 'Netmakers', 'Broken Quay'];
const quiet = () => table({ powers: false });

describe('which way the river goes', () => {
  it('follows the higher total', () => {
    const { state } = advance(river(quiet(), { 0: { 1: 'E3' }, 1: { 1: 'W2' } }));
    expect(state.reveals[0]).toMatchObject({ side: 'E', decidedBy: 'strength', position: 1 });
  });

  it('breaks a tie by the wind when the river has no old bed there', () => {
    expect(advance(river(quiet(), {}, { omen: 'wind-W' })).state.reveals[0]).toMatchObject({ side: 'W', decidedBy: 'wind' });
    expect(advance(river(quiet(), {}, { omen: 'wind-E' })).state.reveals[0]).toMatchObject({ side: 'E', decidedBy: 'wind' });
  });

  it('breaks a tie by the old bed when there is one', () => {
    const s = river(quiet(), { 0: { 1: 'W2' } }, { flood: 2, omen: 'wind-W', oldBed: bed });
    expect(advance(s).state.reveals[0]).toMatchObject({ side: 'E', decidedBy: 'oldBed' });
  });

  it('counts the old bed only while the river stands where it stood', () => {
    const s = river(quiet(), { 0: { 1: 'W3' } }, { flood: 2, omen: 'wind-E', oldBed: bed });
    const { state } = advance(s, 2);
    expect(state.reveals[0]!.oldBedSide).toBe('E');
    expect(state.course).toEqual([0, 1]);
    expect(state.reveals[1]!.oldBedSide).toBeNull();
    expect(state.reveals[1]!.decidedBy).toBe('wind');
    // In tier II the river is back at Tern Market, where it stood last flood.
    expect(advance(state).state.reveals[2]!.oldBedSide).toBe('W');
  });

  it('has no old bed in flood 1', () => {
    expect(advance(river(quiet(), {})).state.reveals[0]!.oldBedSide).toBeNull();
  });
});

describe('levees', () => {
  it('push 2 away from the district they stand in', () => {
    const s = river(quiet(), { 0: { 1: 'W1' } });
    setLevee(s, 'Upper Weir', 1);
    const { state } = advance(s);
    expect(state.reveals[0]!.east.total).toBe(2);
    expect(state.reveals[0]!.side).toBe('E');
  });

  it('cancel out when both options have one', () => {
    const s = river(quiet(), {}, { omen: 'wind-E' });
    setLevee(s, 'Upper Weir', 1);
    setLevee(s, 'Bellwether', 2);
    const reveal = advance(s).state.reveals[0]!;
    expect([reveal.west.total, reveal.east.total]).toEqual([2, 2]);
    expect(reveal.decidedBy).toBe('wind');
  });

  it("push 3 when they are Varrun's and House powers are on", () => {
    const strength = (powers: boolean) => {
      const s = river(table({ houses: ['varrun', 'maroun', 'suvan', 'ombrel'], powers }), {});
      setLevee(s, 'Upper Weir', 0);
      return advance(s).state.reveals[0]!.east.total;
    };
    expect(strength(true)).toBe(3);
    expect(strength(false)).toBe(2);
  });

  it("save everyone's steadings once, then are gone", () => {
    const s = river(quiet(), {}, { omen: 'wind-W' });
    for (const seat of [0, 1, 2]) build(s, seat, 'Upper Weir');
    setLevee(s, 'Upper Weir', 0);
    s.secret.commits[3]!.cards[0] = { side: 'W', strength: 5 };
    s.secret.decks[3]!.splice(s.secret.decks[3]!.indexOf(5), 1);
    const { state, events } = advance(s, 7);
    const weir = state.board[findDistrict('Upper Weir')]!;
    expect(weir.pieces).toHaveLength(3);
    expect(weir.levee).toBeNull();
    expect(state.players.map((p) => p.points)).toEqual([0, 0, 0, 0]);
    expect(events).toContainEqual({ type: 'leveeTook', district: 0, seat: 0, points: 0, saved: [0, 1, 2] });

    // The next flood through the same district takes all three.
    const again = settleDown(river(state, { 3: { 1: 'W4' } }, { flood: 2, omen: 'wind-W' })).state;
    expect(again.board[findDistrict('Upper Weir')]!.pieces).toEqual([]);
    expect(again.players.slice(0, 3).map((p) => p.points)).toEqual([1, 1, 1]);
    expect(again.players[0]!.steadings).toBe(8);
  });

  it('do not stop a stilthouse from scoring', () => {
    const s = river(quiet(), { 1: { 1: 'W5' } });
    build(s, 0, 'Upper Weir', 'stilthouse');
    setLevee(s, 'Upper Weir', 1);
    expect(advance(s, 7).state.players[0]!.points).toBe(3);
  });
});

describe('winners pay, losers keep', () => {
  it('discards only the cards pointing the winning way', () => {
    const { state } = advance(river(quiet(), { 0: { 1: 'E5' }, 1: { 1: 'E1' }, 2: { 1: 'W4' } }));
    expect(state.players[0]!.discard).toEqual([5]);
    expect(state.players[1]!.discard).toEqual([1]);
    expect(state.players[2]!.discard).toEqual([]);
    expect(state.secret.hands[2]).toContain(4);
    expect(state.reveals[0]).toMatchObject({ spent: [0, 1], kept: [2] });
  });

  it('applies to ties as well', () => {
    const { state } = advance(river(quiet(), { 0: { 1: 'E3' }, 1: { 1: 'W3' } }, { omen: 'wind-W' }));
    expect(state.reveals[0]).toMatchObject({ side: 'W', spent: [1], kept: [0] });
  });
});

describe('discarding down to 8', () => {
  it('asks only players over the limit and lets them choose', () => {
    const s = river(quiet(), {});
    s.secret.hands[0] = [1, 1, 1, 1, 2, 2, 2, 2, 3, 3];
    s.secret.decks[0] = [3, 4, 4, 5];
    const { state } = settleDown(s);
    expect(state.phase).toBe('discard');
    expect(state.ready).toEqual([false, true, true, true]);
    expect(refused(state, { type: 'discard', seat: 0, cards: [1] })).toBe('Discard exactly 2 cards.');
    expect(refused(state, { type: 'discard', seat: 0, cards: [5, 5] })).toBe('You do not hold those cards.');
    expect(refused(state, { type: 'discard', seat: 1, cards: [] })).toBe('You have no cards to discard.');
    const done = act(state, { type: 'discard', seat: 0, cards: [1, 1] }).state;
    expect(done.secret.hands[0]).toEqual([1, 1, 2, 2, 2, 2, 3, 3]);
    expect(done.players[0]!.discard).toEqual([1, 1]);
    expect(done.phase).toBe('omen');
    expect(done.oldBed).toEqual([0, 0, 0, 0, 0]);
  });
});
