import { describe, expect, it } from 'vitest';
import { chooseStyles, createBot, STYLES, type Difficulty, type Style } from '@game/bots';
import { RULES } from '@game/data';
import { applyAction, isAutomatic, seedRng, viewFor, waitingFor, whyNotInView, type GameState } from '@game/engine';
import { playGame } from '../../tools/sim/src/play.ts';
import { scramble } from '../randomPlay.ts';
import { act, table } from '../helpers.ts';

const seats = (count: number, style: Style, difficulty: Difficulty) => Array.from({ length: count }, () => ({ style, difficulty }));

describe('bots', () => {
  it('accept only a view, never the full state', () => {
    const bot = createBot({ style: 'strategist', difficulty: 'normal', seed: 1 });
    const state = table();
    // @ts-expect-error A GameState holds everybody's secrets, so the compiler must refuse it.
    const attempt = () => bot.act(state);
    expect(attempt).toBeTypeOf('function');
    expect(bot.act(viewFor(state, 0))).not.toBeNull();
  });

  it('decide the same whatever is hidden from them', () => {
    for (const difficulty of ['normal', 'hard'] as const) {
      let s: GameState = table({ count: 5, seed: `hidden-${difficulty}` });
      const rng = seedRng('hidden');
      let checked = 0;
      for (let step = 0; s.phase !== 'finished'; step++) {
        if (isAutomatic(s.phase)) {
          s = act(s, { type: 'advance' }).state;
          continue;
        }
        const seat = waitingFor(s)[0]!;
        const decide = (state: GameState) => createBot({ style: 'strategist', difficulty, seed: step }).act(viewFor(state, seat));
        const action = decide(s)!;
        expect(decide(scramble(s, seat, rng))).toEqual(action);
        checked++;
        s = act(s, action).state;
      }
      expect(checked).toBeGreaterThan(60);
    }
  });

  it('do nothing when it is not their turn', () => {
    const s = table();
    expect(createBot({ style: 'economic', difficulty: 'normal', seed: 1 }).act(viewFor(s, 1))).toBeNull();
    expect(createBot({ style: 'economic', difficulty: 'normal', seed: 1 }).act(viewFor(s, null))).toBeNull();
  });

  it('finish every kind of game without an illegal move', () => {
    for (let count = 4; count <= 8; count++) {
      for (const style of STYLES) {
        for (const mode of ['full', 'first-flood'] as const) {
          for (const difficulty of ['easy', 'normal'] as const) {
            const end = playGame({ seats: seats(count, style, difficulty), rules: RULES, mode, seed: `${count}-${style}-${mode}` });
            expect(end.phase).toBe('finished');
          }
        }
      }
      expect(playGame({ seats: seats(count, 'strategist', 'hard'), rules: RULES, seed: `hard-${count}` }).phase).toBe('finished');
    }
  });

  it('make pledges and usually keep them', () => {
    let kept = 0;
    let broken = 0;
    for (let game = 0; game < 30; game++) {
      const plan = { seats: seats(5, 'negotiator', 'normal'), rules: RULES, seed: `pledge-${game}` };
      playGame(plan, (s) => {
        if (s.phase !== 'beside') return;
        for (const pledge of s.pledges) pledge.status === 'kept' ? kept++ : broken++;
      });
    }
    expect(kept + broken).toBeGreaterThan(150);
    expect(kept / (kept + broken)).toBeGreaterThan(0.8);
    expect(broken).toBeGreaterThan(0);
  });

  it('answer an offer that would hand them something for nothing', () => {
    const s = table({ count: 4 });
    s.phase = 'parley';
    s.flood = 2;
    s.omen = 'wind-W';
    s.turn = null;
    const offered = applyAction(s, { type: 'offer', seat: 0, to: 1, give: { grain: 4, pledge: null }, ask: { grain: 1, pledge: null } });
    expect(offered.ok).toBe(true);
    const view = viewFor(offered.state, 1);
    const answer = createBot({ style: 'negotiator', difficulty: 'normal', seed: 3 }).act(view)!;
    expect(answer).toMatchObject({ type: 'answer', accept: true });
    expect(whyNotInView(view, answer)).toBeNull();
  });

  it('come as a mix of characters, never the random one', () => {
    const styles = chooseStyles(7, 'normal', 'table');
    expect(styles).toHaveLength(7);
    expect(new Set(styles).size).toBe(5);
    expect(styles).not.toContain('random');
    expect(new Set(chooseStyles(5, 'hard', 1))).toEqual(new Set(['strategist']));
  });
});
