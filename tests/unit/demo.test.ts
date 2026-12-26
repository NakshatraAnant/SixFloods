import { districtAt, findDistrict, RULES, TIER_COUNT } from '@game/data';
import { projectCourse } from '@game/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DemoGame, YOU } from '../../apps/web/src/site/demoGame.ts';

/** The game on the front page, played without a screen. */

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** What the game shows after every change. */
function watch(game: DemoGame) {
  const views = [game.getShown()];
  game.subscribe(() => views.push(game.getShown()));
  return views;
}

const settle = () => vi.runAllTimers();
const cards = (game: DemoGame) => game.getShown().view.own!.commit.cards.map((card) => card && `${card.strength}${card.side}`);

describe('Pushing the river on the front page', () => {
  it('begins with a house in danger, so there is something to push for', () => {
    const { view, seat } = new DemoGame().getShown();
    expect(seat).toBe(YOU);
    expect(view.config.mode).toBe('first-flood');
    const course = projectCourse(view, YOU, view.own!.commit).map((tier, i) => districtAt(i + 1, tier.position));
    const taken = course.filter((district) =>
      view.board[district]!.pieces.some((piece) => piece.owner === YOU && piece.kind === 'steading'),
    );
    expect(taken.length).toBeGreaterThan(0);
  });

  it('plays the strongest card left, turns it round, and takes it back', () => {
    const game = new DemoGame();
    const strongest = Math.max(...game.getShown().view.own!.hand);
    expect(game.push(1, 'E')).toBeNull();
    expect(cards(game)[0]).toBe(`${strongest}E`);
    game.push(1, 'W');
    expect(cards(game)[0]).toBe(`${strongest}W`);
    game.push(1, 'W');
    expect(cards(game)).toEqual([null, null, null, null, null]);
  });

  it('pushes towards a district on the board, and says why the river cannot reach another', () => {
    const game = new DemoGame();
    expect(game.pushTo(findDistrict('Bellwether'))).toBeNull();
    expect(cards(game)[0]).toMatch(/E$/);
    expect(game.pushTo(findDistrict('Hollow Kiln'))).toBe('From Bellwether the river can only turn to Tern Market or Sedge Gate.');
    expect(cards(game)[1]).toBeNull();
    expect(game.pushTo(findDistrict('Sedge Gate'))).toBeNull();
    expect(cards(game)[1]).toMatch(/E$/);
    // Tapping the same place again changes nothing.
    const before = cards(game);
    expect(game.pushTo(findDistrict('Sedge Gate'))).toBeNull();
    expect(cards(game)).toEqual(before);
  });

  it.each(['delta-6069', 'one', 'two', 'three', 'four', 'five'])('plays every flood to the end from the start "%s"', (seed) => {
    const game = new DemoGame(seed);
    const views = watch(game);
    const last = RULES.firstFloodFloods;
    for (let flood = 1; flood <= last; flood++) {
      expect(game.getShown()).toMatchObject({ seat: YOU, resting: false, view: { flood, phase: 'commit' } });
      for (let tier = 1; tier <= TIER_COUNT; tier++) game.push(tier, (tier + flood) % 2 ? 'E' : 'W');
      game.run();
      expect(game.getShown().seat).toBeNull();
      settle();
      const { view, resting } = game.getShown();
      expect(resting).toBe(true);
      expect(view.courses).toHaveLength(flood);
      expect(view.reveals.filter((reveal) => reveal.flood === flood)).toHaveLength(TIER_COUNT);
      if (flood < last) game.goOn();
    }
    expect(game.getShown().view.phase).toBe('finished');
    // Everything it ever showed was the visitor's own view of the game.
    for (const { view } of views) expect(view.viewer).toBe(YOU);
  });

  it('can be skipped to the end of a flood, and gives the same river', () => {
    const [slow, fast] = [new DemoGame(), new DemoGame()];
    for (const game of [slow, fast]) game.push(1, 'E');
    slow.run();
    settle();
    fast.run();
    vi.advanceTimersByTime(100);
    expect(fast.getShown().resting).toBe(false);
    fast.skip();
    vi.advanceTimersByTime(100);
    expect(fast.getShown().resting).toBe(true);
    expect(fast.getShown().view).toEqual(slow.getShown().view);
  });

  it('starts another game when asked', () => {
    const game = new DemoGame();
    game.push(1, 'E');
    game.run();
    settle();
    game.again();
    expect(game.getShown()).toMatchObject({ seat: YOU, resting: false, view: { flood: 1, phase: 'commit' } });
    expect(cards(game)).toEqual([null, null, null, null, null]);
  });
});
