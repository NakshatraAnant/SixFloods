import { test } from '@playwright/test';
import { expectSound } from './check.ts';
import { chooseSpeed, Hand, startGame } from './table.ts';

/** Every kind of game screen, at three widths: no sideways scrolling and no serious accessibility failures. */
for (const width of [360, 820, 1440]) {
  test(`the game is sound at ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 500 ? 740 : 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await chooseSpeed(page, 'instant');
    await page.goto('/play');
    await expectSound(page, 'new game');
    // Eight players is the tightest fit.
    await startGame(page, { full: true, players: 8, house: 'kesh' });
    const hand = new Hand(page);
    const checked = new Set<string>();
    await hand.playUntil(async (offer) => {
      if (offer !== 'wait' && !checked.has(offer)) {
        checked.add(offer);
        await expectSound(page, offer);
      }
      return false;
    });
    await expectSound(page, 'finished');
  });
}
