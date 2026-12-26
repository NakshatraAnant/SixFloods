import { expect, test } from '@playwright/test';
import { cutOff } from './check.ts';
import { chooseSpeed, Hand, startGame } from './table.ts';

test('a hand with every strength fits beside its button on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await chooseSpeed(page, 'instant');
  await startGame(page, { full: true });
  await new Hand(page).playUntil((offer) => offer === 'commit');
  // Every computer player that locks its cards saves the game, and would write over the hand set below.
  await expect(page.locator('.player .mark.done')).toHaveCount(4);
  await page.evaluate(() => {
    const game = JSON.parse(localStorage.getItem('game')!);
    game.state.secret.hands[0] = [1, 1, 2, 2, 3, 3, 4, 5];
    localStorage.setItem('game', JSON.stringify(game));
  });
  await page.reload();

  const cards = page.locator('.hand-bar .hand-card');
  await expect(cards).toHaveCount(5);
  expect(await cutOff(page)).toEqual([]);
  const lock = (await page.getByRole('button', { name: 'Lock no cards' }).boundingBox())!;
  expect(lock.x + lock.width).toBeLessThanOrEqual(360);
  for (const card of await cards.all()) {
    const box = (await card.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(38);
    expect(box.x + box.width).toBeLessThanOrEqual(lock.x);
  }
});

// What is left of the commonest laptop screens once the browser has taken its share.
for (const [width, height] of [
  [1366, 650],
  [1280, 590],
] as const) {
  test(`the whole board is drawn in a window of ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await chooseSpeed(page, 'instant');
    await startGame(page, { full: true, house: 'maroun' });
    const whole = () =>
      page.evaluate(() => {
        const board = document.querySelector('.stage svg')!.getBoundingClientRect();
        const room = document.querySelector('.stage')!.getBoundingClientRect();
        return board.bottom <= room.bottom + 1 && board.bottom <= innerHeight && board.top >= room.top - 1;
      });
    const hand = new Hand(page);
    await hand.playUntil((offer) => offer === 'actions');
    expect(await whole()).toBe(true);
    await hand.playUntil();
    expect(await whole()).toBe(true);
    // The page itself never scrolls here: the two halves do, each on its own.
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
  });
}
