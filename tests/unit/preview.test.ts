import { describe, expect, it } from 'vitest';
import { TIER_COUNT } from '@game/data';
import { applyInPlace, courseValue, nextInt, projectCourse, viewFor, type CommittedCard } from '@game/engine';
import { advance } from '../helpers.ts';
import { randomAction, randomGame } from '../randomPlay.ts';

describe('The preview of the river', () => {
  it('matches what the river then does when nobody else pushes', () => {
    let checked = 0;
    for (let game = 0; game < 12; game++) {
      const begun = randomGame(4 + (game % 5), `preview-${game}`);
      const { rng } = begun;
      let { state } = begun;
      while (state.phase !== 'finished') {
        if (state.phase !== 'commit') {
          expect(applyInPlace(state, randomAction(state, rng))).toBeNull();
          continue;
        }
        // One player commits at random. Everyone else leaves every tier empty.
        const seat = nextInt(rng, state.players.length);
        const hand = [...viewFor(state, seat).own!.hand];
        const cards = Array.from({ length: TIER_COUNT }, (): CommittedCard | null => {
          const strength = nextInt(rng, 3) > 0 ? hand.shift() : undefined;
          return strength === undefined ? null : { strength, side: nextInt(rng, 2) === 0 ? 'W' : 'E' };
        });
        const hasSluice = state.config.housePowers && state.players[seat]!.house === 'kesh';
        const filled = cards.findIndex(Boolean);
        const plan = { cards, sluice: hasSluice && filled >= 0 ? filled + 1 : null };
        const foretold = projectCourse(viewFor(state, seat), seat, plan);
        const course = foretold.map((tier) => tier.position);
        const worth = courseValue(state, seat, course);

        for (let other = 0; other < state.players.length; other++) {
          const empty = { cards: Array<null>(TIER_COUNT).fill(null), sluice: null };
          expect(applyInPlace(state, { type: 'commit', seat: other, ...(other === seat ? plan : empty) })).toBeNull();
        }
        while (state.phase === 'river' || state.phase === 'turnCard') {
          if (state.phase === 'river') state = advance(state).state;
          else expect(applyInPlace(state, { type: 'skip', seat: state.turn! })).toBeNull();
        }
        expect(state.course).toEqual(course);
        state.reveals.forEach((reveal, i) => {
          expect(reveal.west).toEqual(foretold[i]!.west);
          expect(reveal.east).toEqual(foretold[i]!.east);
        });
        expect(courseValue(state, seat, state.course)).toEqual(worth);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(40);
  });
});
