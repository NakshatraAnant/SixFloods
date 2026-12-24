import { describe, expect, it } from 'vitest';
import { act, advance, parley, refused, river, table } from '../helpers.ts';
import type { Action, GameState } from '@game/engine';

const houses = ['yalde', 'maroun', 'suvan', 'ombrel'] as const;
const talking = () => parley(table({ houses: [...houses] }));

/** Ends Parley with these pledges standing, then commits the given cards. */
function commitAfter(s: GameState, plans: Parameters<typeof river>[1]): GameState {
  const pledges = s.pledges;
  const next = river(s, plans, { omen: 'wind-W' });
  next.pledges = pledges;
  return next;
}

describe('giving grain', () => {
  it('moves it at once', () => {
    const { state, events } = act(talking(), { type: 'give', seat: 0, to: 2, grain: 3 });
    expect(state.players.map((p) => p.grain)).toEqual([2, 5, 8, 2]);
    expect(events).toEqual([{ type: 'gave', seat: 0, to: 2, grain: 3 }]);
  });

  it('is refused if you have too little, name yourself, or it is not Parley', () => {
    expect(refused(talking(), { type: 'give', seat: 0, to: 1, grain: 6 })).toBe('You have only 5 grain.');
    expect(refused(talking(), { type: 'give', seat: 0, to: 0, grain: 1 })).toBe('Choose another player, not yourself.');
    expect(refused(talking(), { type: 'give', seat: 0, to: 1, grain: 0 })).toBe('Give at least 1 grain.');
    expect(refused(talking(), { type: 'give', seat: 0, to: 1, grain: 1.5 })).toBe('Give at least 1 grain.');
    expect(refused(table(), { type: 'give', seat: 0, to: 1, grain: 1 })).toMatch(/^That belongs to Parley/);
  });
});

describe('two-sided offers', () => {
  const offer = {
    type: 'offer',
    seat: 0,
    to: 1,
    give: { grain: 2, pledge: null },
    ask: { grain: 0, pledge: { tier: 3, side: 'E' } },
  } as const;

  it('do nothing until accepted, then both sides hand over together', () => {
    let s = act(talking(), offer).state;
    expect(s.players[0]!.grain).toBe(5);
    s = act(s, { type: 'answer', seat: 1, offer: s.offers[0]!.id, accept: true }).state;
    expect(s.players.map((p) => p.grain)).toEqual([3, 7, 5, 2]);
    expect(s.players[1]!.seals).toBe(1);
    expect(s.pledges).toMatchObject([{ from: 1, to: 0, tier: 3, side: 'E', status: 'open' }]);
    expect(s.offers).toEqual([]);
  });

  it('can be declined, withdrawn, or left to lapse', () => {
    const s = act(talking(), offer).state;
    const id = s.offers[0]!.id;
    expect(act(s, { type: 'answer', seat: 1, offer: id, accept: false }).state.offers).toEqual([]);
    expect(act(s, { type: 'withdraw', seat: 0, offer: id }).state.offers).toEqual([]);
    expect(refused(s, { type: 'answer', seat: 2, offer: id, accept: true })).toBe('That offer is no longer open.');
    const over = act(s, { type: 'endParley' });
    expect(over.state.offers).toEqual([]);
    expect(over.events[0]).toMatchObject({ type: 'offerClosed', how: 'expired' });
  });

  it('are checked again when accepted', () => {
    let s = act(talking(), { ...offer, give: { grain: 4, pledge: null } }).state;
    const id = s.offers[0]!.id;
    s = act(s, { type: 'give', seat: 0, to: 2, grain: 3 }).state;
    expect(refused(s, { type: 'answer', seat: 1, offer: id, accept: true })).toBe('Mira has only 2 grain.');
  });

  it('must ask for something, and are limited to three at a time', () => {
    let s = talking();
    expect(refused(s, { ...offer, ask: { grain: 0, pledge: null } })).toMatch(/^Ask for something/);
    for (let i = 0; i < 3; i++) s = act(s, offer).state;
    expect(refused(s, offer)).toBe('You already have 3 offers open. Withdraw one first.');
  });

  it('wake up a player who had finished talking', () => {
    let s = act(talking(), { type: 'ready', seat: 1, ready: true }).state;
    s = act(s, offer).state;
    expect(s.ready[1]).toBe(false);
  });

  it('are answered before a player is done talking, so that none is lost unread', () => {
    let s = talking();
    for (const seat of [0, 2, 3]) s = act(s, { type: 'ready', seat, ready: true }).state;
    s = act(s, offer).state;
    const done: Action = { type: 'ready', seat: 1, ready: true };
    expect(refused(s, done)).toBe("Answer Mira's offer first.");
    s = act(s, { type: 'answer', seat: 1, offer: s.offers[0]!.id, accept: false }).state;
    expect(act(s, done).state.phase).toBe('commit');
  });
});

describe('ending Parley', () => {
  it('happens when everyone is ready', () => {
    let s = talking();
    for (const seat of [0, 1, 2]) s = act(s, { type: 'ready', seat, ready: true }).state;
    expect(s.phase).toBe('parley');
    s = act(s, { type: 'ready', seat: 0, ready: false }).state;
    s = act(s, { type: 'ready', seat: 3, ready: true }).state;
    expect(s.phase).toBe('parley');
    s = act(s, { type: 'ready', seat: 0, ready: true }).state;
    expect(s.phase).toBe('commit');
    expect(s.ready).toEqual([false, false, false, false]);
  });
});

describe('pledges', () => {
  const pledge = (s: GameState, seat: number, to: number, tier: number, side: 'W' | 'E') =>
    act(s, { type: 'pledge', seat, to, tier, side }).state;

  it('kept: the seal comes back', () => {
    const s = pledge(talking(), 1, 2, 1, 'W');
    expect(s.players[1]!.seals).toBe(1);
    const { state, events } = advance(commitAfter(s, { 1: { 1: 'W1' }, 2: { 1: 'E5' } }));
    expect(state.reveals[0]!.side).toBe('E');
    expect(state.players[1]!.seals).toBe(2);
    expect(state.players[2]!.heldSeals).toEqual([]);
    expect(events.at(-1)).toMatchObject({ type: 'pledgeJudged', shown: 'W', pledge: { status: 'kept' } });
  });

  it('broken: the rival keeps the seal', () => {
    const { state } = advance(commitAfter(pledge(talking(), 1, 2, 1, 'W'), { 1: { 1: 'E1' } }));
    expect(state.players[1]!.seals).toBe(1);
    expect(state.players[2]!.heldSeals).toEqual([1]);
    expect(state.pledges[0]!.status).toBe('broken');
  });

  it('with no card there: the rival keeps the seal', () => {
    const { state, events } = advance(commitAfter(pledge(talking(), 1, 2, 1, 'W'), { 1: { 2: 'W1' } }));
    expect(state.players[2]!.heldSeals).toEqual([1]);
    expect(events.at(-1)).toMatchObject({ type: 'pledgeJudged', shown: null, pledge: { status: 'broken' } });
  });

  it('are judged by the final direction, after Yalde turns the card', () => {
    const committed = () => advance(commitAfter(pledge(talking(), 0, 3, 3, 'E'), { 0: { 3: 'W2' } }), 2).state;
    const turned = act(committed(), { type: 'turnCard', seat: 0, tier: 3 }).state;
    expect(advance(turned).state.pledges[0]!.status).toBe('kept');
    const left = act(committed(), { type: 'skip', seat: 0 }).state;
    expect(advance(left).state.pledges[0]!.status).toBe('broken');
  });

  it('are each judged alone, even when they contradict each other', () => {
    let s = pledge(talking(), 1, 2, 1, 'W');
    s = pledge(s, 1, 3, 1, 'E');
    expect(s.players[1]!.seals).toBe(0);
    expect(refused(s, { type: 'pledge', seat: 1, to: 0, tier: 2, side: 'E' })).toBe('You have no seal left to pledge with.');
    const { state } = advance(commitAfter(s, { 1: { 1: 'E1' } }));
    expect(state.pledges.map((p) => p.status)).toEqual(['broken', 'kept']);
    expect(state.players[1]!.seals).toBe(1);
    expect(state.players[2]!.heldSeals).toEqual([1]);
    expect(state.players[3]!.heldSeals).toEqual([]);
  });

  it('are not part of First Flood', () => {
    const s = parley(table({ mode: 'first-flood' }));
    expect(refused(s, { type: 'pledge', seat: 0, to: 1, tier: 1, side: 'W' })).toBe('There are no pledges in First Flood.');
  });
});
