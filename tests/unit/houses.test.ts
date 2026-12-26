import { describe, expect, it } from 'vitest';
import { findDistrict, HOUSE_IDS, PRESETS, RULES_1_0, type HouseId } from '@game/data';
import { settleCost, viewFor } from '@game/engine';
import { act, advance, build, refused, river, setLevee, setSilt, settleDown, table, works } from '../helpers.ts';

const others: HouseId[] = ['maroun', 'ombrel', 'suvan', 'ishel', 'kesh', 'yalde', 'tiska', 'varrun'];
const withFirst = (house: HouseId, count = 4): HouseId[] => [house, ...others.filter((h) => h !== house)].slice(0, count);

/** Gathers until Works is over. */
function finishWorks(s: ReturnType<typeof table>) {
  let state = s;
  while (state.phase === 'works') state = act(state, { type: 'gather', seat: state.turn!, take: 'grain' }).state;
  return state;
}

describe('starting grain', () => {
  it('follows the House table', () => {
    const s = table({ houses: [...HOUSE_IDS] });
    expect(s.players.map((p) => p.grain)).toEqual([5, 3, 2, 4, 5, 5, 5, 5]);
  });

  it('is the same for everyone when powers are off', () => {
    const s = table({ houses: [...HOUSE_IDS], mode: 'first-flood' });
    expect(new Set(s.players.map((p) => p.grain))).toEqual(new Set([RULES_1_0.startingGrainWithoutPowers]));
  });
});

describe('Varrun', () => {
  it('may place one free levee after Works, under any of its pieces', () => {
    const s = works(table({ houses: withFirst('varrun') }), 0, { grain: 0 });
    build(s, 0, 'Tern Market', 'stilthouse');
    build(s, 0, 'Upper Weir');
    setLevee(s, 'Upper Weir', 1);
    const after = finishWorks(s);
    expect(after.phase).toBe('freeLevee');
    expect(after.turn).toBe(0);
    expect(refused(after, { type: 'freeLevee', seat: 0, district: 0 })).toBe('Upper Weir already has a levee.');
    expect(refused(after, { type: 'freeLevee', seat: 0, district: 5 })).toBe('You have no piece in Old Ropewalk.');
    const grain = after.players[0]!.grain;
    const placed = act(after, { type: 'freeLevee', seat: 0, district: findDistrict('Tern Market') }).state;
    expect(placed.board[findDistrict('Tern Market')]!.levee).toBe(0);
    expect(placed.players[0]!.grain).toBe(grain);
    expect(placed.phase).toBe('parley');
    expect(act(after, { type: 'skip', seat: 0 }).state.phase).toBe('parley');
  });

  it('is passed over when it has nowhere to put a levee', () => {
    expect(finishWorks(works(table({ houses: withFirst('varrun') }), 0)).phase).toBe('parley');
  });

  it('scores 2 when its levee takes a flood', () => {
    const s = river(table({ houses: withFirst('varrun') }), { 1: { 1: 'W4' } });
    setLevee(s, 'Upper Weir', 0);
    const { state } = advance(s, 7);
    expect(state.players[0]!.points).toBe(2);
    expect(state.players[0]!.sources.levees).toBe(2);
  });
});

describe('Ishel', () => {
  it('pays 1 less for its first Settle each flood, never below 0', () => {
    const s = works(table({ houses: withFirst('ishel') }), 0, { grain: 5 });
    setSilt(s, 'Tern Market', 2);
    expect(settleCost(s, 0, findDistrict('Tern Market'))).toBe(2);
    expect(settleCost(s, 0, findDistrict('Upper Weir'))).toBe(0);
    const next = act(s, { type: 'settle', seat: 0, district: findDistrict('Upper Weir') }).state;
    expect(next.players[0]!.grain).toBe(5);
    expect(settleCost(next, 0, findDistrict('Tern Market'))).toBe(3);
  });
});

describe('Ombrel', () => {
  it('takes 1 extra grain if any piece is beside the river, and only 1', () => {
    const s = river(table({ houses: withFirst('ombrel') }), {});
    build(s, 0, 'Bellwether');
    build(s, 0, 'Tern Market');
    const before = s.players[0]!.grain;
    expect(advance(s, 6).state.players[0]!.grain).toBe(before + 3);
    const dry = river(table({ houses: withFirst('ombrel') }), {});
    build(dry, 0, 'Last Light');
    expect(advance(dry, 6).state.players[0]!.grain).toBe(before);
  });
});

describe('Tiska', () => {
  const sliding = (count = 4, rules = RULES_1_0) => {
    const s = works(table({ houses: withFirst('tiska', count), rules }), 0);
    build(s, 0, 'Tern Market');
    build(s, 0, 'Netmakers');
    return s;
  };

  it('may slide one steading a single step after Works', () => {
    const s = finishWorks(sliding());
    expect(s.phase).toBe('slide');
    const to = findDistrict('Sedge Gate');
    expect(refused(s, { type: 'slide', seat: 0, from: findDistrict('Netmakers'), to: findDistrict('Clay Pits') })).toBe(
      'A steading slides to the next district west or east in the same tier.',
    );
    const slid = act(s, { type: 'slide', seat: 0, from: findDistrict('Tern Market'), to }).state;
    expect(slid.board[to]!.pieces).toEqual([{ owner: 0, kind: 'steading' }]);
    expect(slid.board[findDistrict('Tern Market')]!.pieces).toEqual([]);
    expect(slid.phase).toBe('parley');
  });

  it('cannot slide a stilthouse, into a full district, or onto itself', () => {
    const s = sliding();
    build(s, 0, 'Hollow Kiln', 'stilthouse');
    for (const seat of [1, 2, 3]) build(s, seat, 'Sedge Gate');
    const after = finishWorks(s);
    const from = findDistrict('Tern Market');
    expect(refused(after, { type: 'slide', seat: 0, from, to: findDistrict('Sedge Gate') })).toBe('Sedge Gate is full.');
    expect(refused(after, { type: 'slide', seat: 0, from, to: findDistrict('Hollow Kiln') })).toBe(
      'You already have a piece in Hollow Kiln.',
    );
    expect(refused(after, { type: 'slide', seat: 0, from: findDistrict('Hollow Kiln'), to: from })).toBe(
      'You have no steading in Hollow Kiln.',
    );
  });

  it('goes before Varrun', () => {
    const s = works(table({ houses: ['varrun', 'tiska', 'maroun', 'suvan'] }), 0);
    build(s, 0, 'Upper Weir');
    build(s, 1, 'Upper Weir');
    const after = finishWorks(s);
    expect([after.phase, after.turn]).toEqual(['slide', 1]);
    const next = act(after, { type: 'skip', seat: 1 }).state;
    expect([next.phase, next.turn]).toEqual(['freeLevee', 0]);
  });
});

describe('Kesh', () => {
  it('pushes 2 harder with the Sluice marker, on its own cards only', () => {
    const { state } = advance(river(table({ houses: withFirst('kesh') }), { 0: { 1: 'E1' }, 1: { 1: 'W2' } }, { sluice: { 0: 1 } }));
    expect(state.reveals[0]!.east).toMatchObject({ total: 3, parts: [{ kind: 'card', seat: 0, strength: 1, sluice: 2 }] });
    expect(state.reveals[0]!.side).toBe('E');
  });

  it('takes the marker back once its card is face up', () => {
    const s = river(table({ houses: withFirst('kesh') }), { 0: { 1: 'E1', 4: 'E2' } }, { sluice: { 0: 1 } });
    expect(viewFor(s, 1).committed![0]!.sluice).toBe(1);
    expect(viewFor(advance(s).state, 1).committed![0]!.sluice).toBeNull();
  });

  it('needs a committed card under the marker, and nobody else has one', () => {
    let s = table({ houses: withFirst('kesh') });
    s.phase = 'commit';
    s.turn = null;
    s.ready = [false, false, false, false];
    s.secret.hands[0] = [1, 2, 3];
    s.secret.hands[1] = [1, 2, 3];
    expect(refused(s, { type: 'sluice', seat: 0, tier: 2 })).toBe('The Sluice marker goes on a card you have committed.');
    s = act(s, { type: 'putCard', seat: 0, tier: 2, strength: 3, side: 'E' }).state;
    s = act(s, { type: 'putCard', seat: 1, tier: 2, strength: 3, side: 'E' }).state;
    s = act(s, { type: 'sluice', seat: 0, tier: 2 }).state;
    expect(s.secret.commits[0]!.sluice).toBe(2);
    expect(refused(s, { type: 'sluice', seat: 1, tier: 2 })).toBe('Only Kesh has the Sluice marker.');
    // Swapping the card keeps the marker. Taking the card back removes it.
    s = act(s, { type: 'putCard', seat: 0, tier: 2, strength: 1, side: 'W' }).state;
    expect(s.secret.commits[0]!.sluice).toBe(2);
    expect(s.secret.hands[0]).toEqual([2, 3]);
    s = act(s, { type: 'takeBack', seat: 0, tier: 2 }).state;
    expect(s.secret.commits[0]!.sluice).toBeNull();
  });
});

describe('Maroun', () => {
  it('is dealt 3 prophecies, the others 2', () => {
    const s = table({ houses: withFirst('maroun') });
    expect(s.secret.prophecies.map((cards) => cards.length)).toEqual([3, 2, 2, 2]);
    expect(table({ houses: withFirst('maroun'), powers: false }).secret.prophecies[0]).toHaveLength(2);
  });
});

describe('Suvan', () => {
  it('scores 3 for a lost steading where others score 1', () => {
    const s = river(table({ houses: withFirst('suvan') }), {});
    build(s, 0, 'Upper Weir');
    build(s, 1, 'Upper Weir');
    expect(advance(s, 7).state.players.map((p) => p.points)).toEqual([3, 1, 0, 0]);
  });
});

describe('Yalde', () => {
  it('may turn one unrevealed card after tier II', () => {
    const s = river(table({ houses: withFirst('yalde') }), { 0: { 3: 'W4', 4: 'W2' } });
    const paused = advance(s, 2).state;
    expect([paused.phase, paused.turn]).toEqual(['turnCard', 0]);
    expect(refused(paused, { type: 'turnCard', seat: 0, tier: 2 })).toBe('The cards in tier II are already face up.');
    expect(refused(paused, { type: 'turnCard', seat: 0, tier: 5 })).toBe('You have no card in tier V.');
    const { state } = act(paused, { type: 'turnCard', seat: 0, tier: 3 });
    expect(state.secret.commits[0]!.cards[2]).toEqual({ side: 'E', strength: 4 });
    expect(advance(state).state.reveals[2]!.side).toBe('E');
  });

  it('is not asked when it has nothing left face down, or when powers are off', () => {
    expect(advance(river(table({ houses: withFirst('yalde') }), { 0: { 1: 'W1' } }), 2).state.phase).toBe('river');
    expect(advance(river(table({ houses: withFirst('yalde'), powers: false }), { 0: { 4: 'W1' } }), 2).state.phase).toBe('river');
  });
});

describe('the 1.1 candidate', () => {
  it('changes nothing below 7 players', () => {
    const s = river(table({ houses: withFirst('varrun', 6), rules: PRESETS['1.1-candidate'].rules }), {});
    setLevee(s, 'Upper Weir', 0);
    setLevee(s, 'Bellwether', 0);
    expect(advance(s, 7).state.players[0]!.points).toBe(2);
  });

  it('at 7 or 8 players scores Varrun 1 and lets Tiska slide two different steadings', () => {
    const s = river(table({ houses: withFirst('varrun', 7), rules: PRESETS['1.1-candidate'].rules }), {});
    setLevee(s, 'Upper Weir', 0);
    setLevee(s, 'Bellwether', 0);
    expect(advance(s, 7).state.players[0]!.points).toBe(1);

    const start = works(table({ houses: withFirst('tiska', 7), rules: PRESETS['1.1-candidate'].rules }), 0);
    build(start, 0, 'Tern Market');
    build(start, 0, 'Netmakers');
    let t = start;
    while (t.phase === 'works') t = act(t, { type: 'gather', seat: t.turn!, take: 'grain' }).state;
    t = act(t, { type: 'slide', seat: 0, from: findDistrict('Tern Market'), to: findDistrict('Sedge Gate') }).state;
    expect(t.phase).toBe('slide');
    expect(refused(t, { type: 'slide', seat: 0, from: findDistrict('Sedge Gate'), to: findDistrict('Tern Market') })).toBe(
      'You have already moved that steading this flood.',
    );
    t = act(t, { type: 'slide', seat: 0, from: findDistrict('Netmakers'), to: findDistrict('Salt Row') }).state;
    expect(t.phase).toBe('parley');
  });

  it('leaves version 1.0 as it was', () => {
    const s = river(table({ houses: withFirst('varrun', 8) }), {});
    setLevee(s, 'Upper Weir', 0);
    setLevee(s, 'Bellwether', 0);
    expect(settleDown(s).state.players[0]!.points).toBe(2);
  });
});
