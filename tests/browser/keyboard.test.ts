import { RULES } from '@game/data';
import { expect, test, type Page } from '@playwright/test';
import { chooseSpeed, startGame } from './table.ts';

/** Presses Tab until something whose name matches has the focus. */
async function tabTo(page: Page, name: RegExp): Promise<void> {
  for (let i = 0; i < 80; i++) {
    const focused = await page.evaluate(() => {
      const e = document.activeElement;
      return `${e?.getAttribute('aria-label') ?? ''} ${e?.textContent ?? ''}`.trim();
    });
    if (name.test(focused)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached ${name}`);
}

test('a turn can be played with the keyboard alone', async ({ page }) => {
  await chooseSpeed(page, 'instant');
  await startGame(page);
  await expect(page.getByRole('heading', { name: 'Your turn' })).toBeVisible();
  for (let placed = 0; placed < 2; placed++) {
    await expect(page.locator('[data-legal]').first()).toBeVisible();
    // The board is one stop for Tab. The arrow keys move about on it.
    await tabTo(page, /, tier (I|II|III|IV|V), silt/);
    const before = await page.evaluate(() => document.activeElement?.getAttribute('data-district'));
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    const after = await page.evaluate(() => document.activeElement?.getAttribute('data-district'));
    expect(after).not.toBe(before);
    await page.keyboard.press('Enter');
    // If that district is full, or already holds a piece, the screen says so and another can be tried.
    if (await page.getByRole('button', { name: 'Place it here' }).count()) {
      await tabTo(page, /^Place it here$/);
      await page.keyboard.press('Enter');
    } else {
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      await tabTo(page, /^Place it here$/);
      await page.keyboard.press('Enter');
    }
  }
  await expect(page.locator('.actions')).toBeVisible();
  await tabTo(page, /^Gather/);
  await page.keyboard.press('Enter');
  await tabTo(page, /grain$/);
  await page.keyboard.press('Enter');
  await expect(page.locator('.log-lines')).toContainText(`You take ${RULES.gatherGrain} grain by gathering`);
});

test('an action that cannot be used says why, in numbers', async ({ page }) => {
  await chooseSpeed(page, 'instant');
  await startGame(page, { house: 'ishel', full: true });
  for (let placed = 0; placed < 2; placed++) {
    await page.locator('[data-legal]').first().click();
    await page.getByRole('button', { name: 'Place it here' }).click();
  }
  const raise = page.locator('.action', { hasText: 'Raise' });
  await expect(raise).toBeVisible();
  // Ishel starts with so little grain that a first Raise leaves too little for another.
  if ((await raise.getAttribute('aria-disabled')) === null) {
    await raise.click();
    await page.locator('[data-legal]').first().click();
    await page.locator('.confirm-bar').getByRole('button', { name: 'Raise' }).click();
  }
  await expect(raise).toHaveAttribute('aria-disabled', 'true');
  await expect(raise).toContainText(new RegExp(`You need ${RULES.raiseCost} grain, you have [0-${RULES.raiseCost - 1}]`));
});
