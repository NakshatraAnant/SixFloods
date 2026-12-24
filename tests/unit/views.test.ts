import { applyAction, cloneState, createGame, describeEvent, type GameState, viewEvents, viewFor, whyNotInView } from '@game/engine';
import { describe, expect, it } from 'vitest';
import { act, advance, build, river, table } from '../helpers.ts';
import { randomAction, randomGame } from '../randomPlay.ts';

/** Every object and list inside a value. */
function parts(value: unknown, found = new Set<object>()): Set<object> {
  if (value && typeof value === 'object' && !found.has(value)) {
    found.add(value);
    for (const inner of Object.values(value)) parts(inner, found);
  }
  return found;
}

describe('viewFor', () => {
  const s = river(
    table({ houses: ['kesh', 'maroun', 'suvan', 'yalde'] }),
    { 0: { 1: 'E5', 3: 'W2' }, 1: { 2: 'W1' } },
    { sluice: { 0: 3 } },
  );

  it('shows your own hand, prophecies and commitments', () => {
    const view = viewFor(s, 0);
    expect(view.own!.hand).toEqual(s.secret.hands[0]);
    expect(view.own!.prophecies).toEqual(s.secret.prophecies[0]);
    expect(view.own!.commit).toEqual(s.secret.commits[0]);
  });

  it('shows only which tiers rivals committed to and where the Sluice marker is', () => {
    const view = viewFor(s, 1);
    expect(view.committed![0]).toEqual({ tiers: [true, false, true, false, false], sluice: 3 });
    expect(JSON.stringify(view)).not.toContain('secret');
    expect(view.own!.hand).toEqual(s.secret.hands[1]);
    expect(Object.keys(view)).not.toContain('secret');
  });

  it('keeps even the tiers hidden until everyone has locked', () => {
    const early: GameState = { ...s, phase: 'commit' };
    expect(viewFor(early, 1).committed).toBeNull();
  });

  it('does not show how many cards a rival has laid down so far', () => {
    const start = river(table(), {});
    const s: GameState = { ...start, phase: 'commit', ready: start.players.map(() => false) };
    s.secret.hands[0] = [1, 2, 3, 5];
    const before = viewFor(s, 1);
    const { state } = act(s, { type: 'putCard', seat: 0, tier: 2, strength: 5, side: 'W' });
    expect(state.secret.hands[0]).toEqual([1, 2, 3]);
    expect(viewFor(state, 1)).toEqual(before);
    expect(viewFor(state, 0).own!.commit.cards[1]).toEqual({ strength: 5, side: 'W' });
  });

  it('shows no one in particular on the shared table', () => {
    expect(viewFor(s, null).own).toBeNull();
  });

  it('never shares a live reference to a hidden hand', () => {
    const view = viewFor(s, 0);
    view.own!.hand.push(99);
    expect(s.secret.hands[0]).not.toContain(99);
  });

  it('only lets you act for yourself', () => {
    expect(whyNotInView(viewFor(s, 1), { type: 'lock', seat: 0 })).toBe('You can only act for yourself.');
  });
});

describe('events', () => {
  it('hide drawn cards from everyone but the player who drew', () => {
    const start = table();
    start.phase = 'omen';
    start.turn = null;
    const { events } = advance(start);
    const drew = (seat: number | null) => viewEvents(events, seat).filter((e) => e.type === 'drew');
    expect(drew(1).map((e) => (e.type === 'drew' ? e.cards !== null : false))).toEqual([false, true, false, false]);
    expect(drew(null).every((e) => e.type === 'drew' && e.cards === null)).toBe(true);
  });

  it('all have a plain-English line, with no leftover placeholders', () => {
    const lines = new Set<string>();
    for (let game = 0; game < 30; game++) {
      const { state, rng } = randomGame(4 + (game % 5), `log-${game}`);
      let s = state;
      while (s.phase !== 'finished') {
        const result = act(s, randomAction(s, rng));
        s = result.state;
        for (const you of [null, 0]) {
          for (const event of result.events) {
            const line = describeEvent(event, { names: s.players.map((p) => p.name), rules: s.rules, you });
            if (event.type === 'drafted') expect(line).toBeNull();
            else {
              expect(line).toMatch(/^[A-Z].*[.!]$/);
              expect(line).not.toMatch(/undefined|null|NaN|\[object/);
              lines.add(event.type);
            }
          }
        }
      }
    }
    expect(lines.size).toBeGreaterThan(28);
  });
});

describe('the engine', () => {
  it('never changes the state it is given', () => {
    const { state, rng } = randomGame(6, 'frozen');
    let s = state;
    while (s.phase !== 'finished') {
      const before = JSON.stringify(s);
      const next = act(s, randomAction(s, rng)).state;
      expect(JSON.stringify(s)).toBe(before);
      s = next;
    }
  });

  it('clones everything that can change', () => {
    const s = table();
    build(s, 0, 'Tern Market');
    const copy = cloneState(s);
    expect(copy).toEqual(s);
    const shared = parts(s);
    // Rules and configuration are fixed for the game, so sharing them is safe.
    const allowed = parts([s.rules, s.config]);
    for (const part of parts(copy)) if (shared.has(part)) expect(allowed.has(part)).toBe(true);
  });

  it('gives the same game for the same seed and a different one for another', () => {
    const setup = { players: ['A', 'B', 'C', 'D'].map((name) => ({ name })) };
    expect(createGame(setup, 'one')).toEqual(createGame(setup, 'one'));
    expect(createGame(setup, 'one')).not.toEqual(createGame(setup, 'two'));
  });

  it('refuses impossible tables', () => {
    const named = (count: number) => ({ players: Array.from({ length: count }, (_, i) => ({ name: `P${i}` })) });
    expect(() => createGame(named(3), 1)).toThrow('The game is for 4 to 8 players.');
    expect(() => createGame(named(9), 1)).toThrow('The game is for 4 to 8 players.');
    const twice = { players: [{ name: 'A', house: 'kesh' as const }, { name: 'B', house: 'kesh' as const }, { name: 'C' }, { name: 'D' }] };
    expect(() => createGame(twice, 1)).toThrow('Two players cannot have the same House.');
  });

  it('returns the unchanged state with a refusal', () => {
    const s = table();
    const result = applyAction(s, { type: 'advance' });
    expect(result.ok).toBe(false);
    expect(result.state).toBe(s);
  });
});
