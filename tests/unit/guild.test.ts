import { describe, expect, it } from 'vitest';
import { findDistrict, guildCards, GUILD_IDS, RULES_1_0 } from '@game/data';
import { score, settleCost } from '@game/engine';
import { act, advance, build, currentCards, giveGuild, river, setSilt, settleDown, table, works } from '../helpers.ts';

const quiet = () => table({ powers: false });

describe('guild cards', () => {
  it('come in 32, four of each', () => {
    const deck = guildCards(RULES_1_0);
    expect(deck).toHaveLength(32);
    for (const id of GUILD_IDS) expect(deck.filter((card) => card === id)).toHaveLength(4);
  });

  it('Granary Lease pays 1 for each copy, once, if any piece is beside the river', () => {
    const s = river(quiet(), {});
    build(s, 0, 'Bellwether');
    build(s, 0, 'Tern Market');
    giveGuild(s, 0, 'granaryLease', 'granaryLease');
    giveGuild(s, 1, 'granaryLease');
    expect(advance(s, 6).state.players.map((p) => p.grain)).toEqual([5 + 2 + 2, 5, 5, 5]);
  });

  it('Silt Rights pays 1 for each of your districts beside the river that has silt', () => {
    const s = river(quiet(), {});
    build(s, 0, 'Bellwether');
    build(s, 0, 'Tern Market');
    build(s, 0, 'Last Light');
    setSilt(s, 'Tern Market', 2);
    setSilt(s, 'Last Light', 3);
    giveGuild(s, 0, 'siltRights');
    // Bellwether 1, Tern Market 1 + 2, Silt Rights 1. Last Light is not beside the river.
    expect(advance(s, 6).state.players[0]!.grain).toBe(5 + 1 + 3 + 1);
  });

  it('Drum Tower adds 1 to each flooded stilthouse, and copies stack', () => {
    const s = river(quiet(), {});
    build(s, 0, 'Upper Weir', 'stilthouse');
    build(s, 0, 'Gull Mouth', 'stilthouse');
    giveGuild(s, 0, 'drumTower', 'drumTower');
    expect(advance(s, 7).state.players[0]!.points).toBe(10);
  });

  it("Scribe's Seat draws 1 extra card each flood", () => {
    const s = quiet();
    s.phase = 'omen';
    s.turn = null;
    giveGuild(s, 0, 'scribesSeat', 'scribesSeat');
    expect(advance(s).state.secret.hands.map((hand) => hand.length)).toEqual([8, 6, 6, 6]);
  });

  it('Spring Tide adds a strength 4 card that stays in the deck for good', () => {
    let s = works(quiet(), 0, { grain: 2 });
    s.guildRow[0] = 'springTide';
    const before = currentCards(s, 0).sort();
    s = act(s, { type: 'commission', seat: 0, slot: 0, card: 'springTide' }).state;
    expect(s.players[0]!.grain).toBe(0);
    expect(s.secret.hands[0]).toHaveLength(4);
    expect(currentCards(s, 0).sort()).toEqual([...before, 4].sort());
    // Spent like any other card, it goes to the discards and is shuffled back in.
    const spent = advance(river(s, { 0: { 1: 'W4' } })).state;
    expect(spent.players[0]!.discard).toEqual([4]);
    expect(currentCards(spent, 0)).toHaveLength(15);
  });

  it("Tenants' Union takes 1 off every Settle for each copy, never below 0", () => {
    const s = works(quiet(), 0);
    setSilt(s, 'Tern Market', 3);
    const market = findDistrict('Tern Market');
    expect(settleCost(s, 0, market)).toBe(4);
    giveGuild(s, 0, 'tenantsUnion');
    expect(settleCost(s, 0, market)).toBe(3);
    giveGuild(s, 0, 'tenantsUnion');
    expect(settleCost(s, 0, market)).toBe(2);
    expect(settleCost(s, 0, 0)).toBe(0);
    s.players[0]!.settlesThisFlood = 3;
    expect(settleCost(s, 0, market)).toBe(2);
  });

  it('Fan Charter scores 1 for each piece in tiers IV and V, and stacks', () => {
    const s = quiet();
    build(s, 0, 'Salt Row');
    build(s, 0, 'Clay Pits', 'stilthouse');
    build(s, 0, 'Last Light');
    build(s, 0, 'Old Ropewalk');
    giveGuild(s, 0, 'fanCharter', 'fanCharter');
    expect(score(s)[0]!.atEnd.guild).toBe(6);
  });

  it('Causeway scores 1 for each tier where you have a piece', () => {
    const s = quiet();
    for (const place of ['Upper Weir', 'Bellwether', 'Tern Market', 'Last Light']) build(s, 0, place);
    giveGuild(s, 0, 'causeway');
    expect(score(s)[0]!.atEnd.guild).toBe(3);
  });

  it('are left out of First Flood, with prophecies and pledges', () => {
    const s = table({ mode: 'first-flood' });
    expect(s.guildRow).toEqual([]);
    expect(s.secret.guildDeck).toEqual([]);
    expect(s.secret.prophecies).toEqual([[], [], [], []]);
    expect(s.config).toMatchObject({ floods: 4, housePowers: false, pledges: false, guildCards: false, prophecies: false });
    expect(s.secret.omens).toHaveLength(4);
  });
});

describe('a First Flood game', () => {
  it('ends after four floods', () => {
    let s = table({ mode: 'first-flood' });
    let guard = 0;
    while (s.phase !== 'finished' && guard++ < 1000) {
      if (s.phase === 'setup') {
        const free = s.board.findIndex((d) => d.pieces.length < 3 && !d.pieces.some((p) => p.owner === s.turn));
        s = act(s, { type: 'place', seat: s.turn!, district: free }).state;
      } else if (s.phase === 'works') s = act(s, { type: 'gather', seat: s.turn!, take: 'grain' }).state;
      else if (s.phase === 'parley') s = act(s, { type: 'endParley' }).state;
      else if (s.phase === 'commit') s = act(s, { type: 'lock', seat: s.ready.indexOf(false) }).state;
      else if (s.phase === 'discard') {
        const seat = s.ready.indexOf(false);
        s = act(s, { type: 'discard', seat, cards: s.secret.hands[seat]!.slice(8) }).state;
      } else s = settleDown(s).state;
    }
    expect(s.phase).toBe('finished');
    expect(s.courses).toHaveLength(4);
  });
});
