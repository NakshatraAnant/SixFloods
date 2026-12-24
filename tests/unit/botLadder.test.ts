import { expect, it } from 'vitest';
import { RULES } from '@game/data';
import { playGame } from '../../tools/sim/src/play.ts';

it('bots play better as the difficulty rises', () => {
  const wins = { easy: 0, normal: 0, hard: 0 };
  const levels = ['easy', 'normal', 'hard'] as const;
  for (let game = 0; game < 240; game++) {
    // Every order of seats comes up equally often.
    const order = [0, 1, 2].map((i) => levels[(i + game) % 3]!);
    const plan = [...order, ...order].map((difficulty) => ({ style: 'strategist' as const, difficulty }));
    const end = playGame({ seats: plan, rules: RULES, shortWorks: true, seed: `ladder-${game}` });
    for (const winner of end.result!.winners) wins[plan[winner]!.difficulty] += 1 / end.result!.winners.length;
  }
  expect(wins.normal).toBeGreaterThan(wins.easy * 2);
  expect(wins.hard).toBeGreaterThan(wins.normal);
});
