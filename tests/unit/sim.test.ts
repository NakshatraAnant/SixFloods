import { describe, expect, it } from 'vitest';
import { HOUSE_IDS, RULES, versionsFor } from '@game/data';
import { BLUEPRINT } from '../../tools/sim/src/blueprint.ts';
import { compareWithBlueprint, describeTally, judgeChange } from '../../tools/sim/src/findings.ts';
import { changeRule, listConstants, readOptions, TypedWrong } from '../../tools/sim/src/options.ts';
import { renderReport } from '../../tools/sim/src/page.ts';
import type { Report } from '../../tools/sim/src/Report.tsx';
import { problemsWith } from '../../tools/sim/src/sanity.ts';
import { playRange, type Job } from '../../tools/sim/src/simulate.ts';
import { differs, mean, quantile, rateOf } from '../../tools/sim/src/stats.ts';
import { addTallies, emptyTally } from '../../tools/sim/src/tally.ts';

const job: Job = {
  name: 'test',
  players: 5,
  games: 30,
  rules: RULES,
  mode: 'full',
  shortWorks: undefined,
  bots: 'mix',
  difficulty: 'normal',
  seed: 'test',
};

const run = (args: string) => {
  const request = readOptions(args.split(' ').filter(Boolean));
  if (request.kind !== 'run') throw new Error('not a run');
  return request.options;
};

describe('Statistics', () => {
  it('give honest intervals', () => {
    // Checked against the published Wilson interval for 10 out of 50.
    const rate = rateOf(10, 50);
    expect(rate.low).toBeCloseTo(0.1124, 3);
    expect(rate.high).toBeCloseTo(0.3304, 3);
    expect(rateOf(0, 20).low).toBe(0);
    expect(rateOf(0, 20).high).toBeGreaterThan(0.1);
    expect(rateOf(0, 0)).toMatchObject({ low: 0, high: 1 });
  });

  it('only call a difference real when chance would not explain it', () => {
    expect(differs(rateOf(100, 1000), rateOf(110, 1000))).toBe(false);
    expect(differs(rateOf(100, 1000), rateOf(200, 1000))).toBe(true);
    expect(differs(rateOf(0, 0), rateOf(200, 1000))).toBe(false);
  });

  it('find the mean and the middle', () => {
    const histogram = { 10: 1, 20: 2, 90: 1 };
    expect(mean(histogram)).toBe(35);
    expect(quantile(histogram, 0.5)).toBe(20);
  });
});

describe('The simulator', () => {
  const tally = playRange(job, 0, job.games);

  it('adds up', () => {
    const problems = problemsWith(tally, job.games, RULES.floods);
    // Thirty games are too few to judge win rates or rare districts, only the arithmetic.
    expect(problems.filter((text) => text.includes('found'))).toEqual([]);
  });

  it('gives the same answer however the work is shared out', () => {
    const parts = [playRange(job, 0, 7), playRange(job, 7, 20), playRange(job, 20, 30)];
    expect(parts.reduce((a, b) => addTallies(a, b), emptyTally(job.players))).toEqual(tally);
  });

  it('notices when something is wrong', () => {
    const broken = structuredClone(tally);
    broken.houses.kesh.wins += 1;
    expect(problemsWith(broken, job.games, RULES.floods).join(' ')).toContain('Houses: wins');
  });

  it('describes what happened in words', () => {
    const lines = describeTally(tally);
    expect(lines.join(' ')).toMatch(/points/);
    expect(lines.join(' ')).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('writes one self-contained page that says the games were simulated', () => {
    const report: Report = {
      kind: 'simulated',
      version: '1.0-changed',
      made: '2026-01-01T00:00:00.000Z',
      command: 'npm run sim',
      games: job.games,
      seed: job.seed,
      bots: 'mix',
      difficulty: 'normal',
      mode: 'The full game',
      guildRefill: 'deck',
      twoActions: false,
      changes: ['raiseCost is 4, not 3'],
      sections: [{ players: 5, worksRounds: 2, now: tally, before: tally, noFreeLevee: null }],
      skill: [],
    };
    const html = renderReport(report);
    expect(html).toContain('No human played any of them');
    expect(html).toContain('raiseCost is 4, not 3');
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/NaN|undefined/);
  });
});

describe('Judging a changed rule', () => {
  it('says so when nothing really changed', () => {
    const tally = playRange(job, 0, 10);
    expect(judgeChange(tally, tally).helps).toBe('unclear');
  });

  it('recognises a fairer table', () => {
    const make = (wins: number[]) => {
      const tally = emptyTally(8);
      HOUSE_IDS.forEach((house, i) => {
        tally.houses[house] = { appearances: 1000, wins: wins[i]!, points: 0 };
      });
      return tally;
    };
    const lopsided = make([300, 100, 100, 100, 100, 100, 100, 100]);
    const fair = make([128, 124, 126, 122, 125, 125, 125, 125]);
    expect(judgeChange(lopsided, fair).helps).toBe('yes');
    expect(judgeChange(fair, lopsided).helps).toBe('no');
    const better = make([200, 114, 114, 114, 114, 114, 115, 115]);
    expect(judgeChange(lopsided, better).helps).toBe('partly');
  });
});

describe('The blueprint table', () => {
  it('is copied correctly: the Houses average out to an even share', () => {
    for (const [players, target] of Object.entries(BLUEPRINT)) {
      const average = HOUSE_IDS.reduce((sum, house) => sum + target.houses[house], 0) / HOUSE_IDS.length;
      expect(average).toBeCloseTo(100 / Number(players), 1);
    }
  });

  it('is compared only at the sizes it covers', () => {
    expect(compareWithBlueprint(emptyTally(5))).toBeNull();
    expect(compareWithBlueprint(emptyTally(6))?.lines).toHaveLength(8);
  });
});

describe('The command line', () => {
  it('reads the command in the brief', () => {
    const options = run('--players 6 --games 20000');
    expect(options).toMatchObject({ players: [6], games: 20_000, baseline: null, twoActions: false, shortWorks: undefined });
    expect(options.rules).toBe(RULES);
  });

  it('sets up the blueprint comparison', () => {
    const options = run('--two-actions');
    expect(options).toMatchObject({ players: [4, 6, 8], shortWorks: false });
    expect(options.rules.guildRefill).toBe('random');
    expect(options.rules.version).toBe(RULES.version);
  });

  it('changes any number in the rules and keeps the usual ones to compare with', () => {
    const { raiseCost } = RULES;
    const options = run('--set raiseCost=9 --set startingGrain.tiska=5 --set currentDeck=1,2,3');
    expect(options.rules).toMatchObject({ raiseCost: 9, version: `${RULES.version}-changed`, currentDeck: [1, 2, 3] });
    expect(options.rules.startingGrain.tiska).toBe(5);
    expect(options.baseline).toBe(RULES);
    expect(RULES.raiseCost).toBe(raiseCost);
    expect(options.changes).toContain(`raiseCost is 9, not ${raiseCost}`);
  });

  it('can change every constant it lists', () => {
    for (const [name, value] of listConstants(RULES)) expect(() => changeRule(RULES, `${name}=${value}`)).not.toThrow();
  });

  it('runs the 1.1 candidate against the usual rules, at large tables if it changes nothing elsewhere', () => {
    const options = run('--preset 1.1-candidate');
    expect(options.players).toEqual(versionsFor(6).includes('1.1-candidate') ? [6] : [7, 8]);
    expect(options.rules).toMatchObject({ version: '1.1-candidate', varrunLeveePointsLargeTable: 1, tiskaSlidesLargeTable: 2 });
    expect(options.baseline).toBe(RULES);
  });

  it('explains mistakes in plain words', () => {
    const wrong = (args: string) => {
      try {
        run(args);
      } catch (error) {
        expect(error).toBeInstanceOf(TypedWrong);
        return (error as Error).message;
      }
      throw new Error(`"${args}" was accepted`);
    };
    expect(wrong('--set leveeStrenth=4')).toContain('no rule called');
    expect(wrong('--set cost=4')).toContain('raiseCost');
    expect(wrong('--set raiseCost=lots')).toContain('not a number');
    expect(wrong('--set raiseCost=-1')).toContain('not a number');
    expect(wrong('--players 9')).toContain('4 to 8');
    expect(wrong('--games 0')).toContain('whole number');
    expect(wrong('--games')).toContain('needs a value');
    expect(wrong('--bots clever')).toContain('strategist');
    expect(wrong('fast')).toContain('--help');
  });
});
