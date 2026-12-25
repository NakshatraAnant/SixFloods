import { expect, test } from '@playwright/test';
import { expectSound } from './check.ts';
import { chooseSpeed, Hand, startGame } from './table.ts';

/** The screens that only games with other people have: rooms, talk, deals, and the cover between players. */
for (const width of [360, 820, 1440]) {
  test.describe(`at ${width} pixels wide`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: width < 500 ? 740 : 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await chooseSpeed(page, 'instant');
    });

    test('online rooms are sound', async ({ page }) => {
      await page.goto('/online');
      await expectSound(page, 'the door');
      await page.getByRole('button', { name: 'Join the room' }).click();
      await expectSound(page, 'the door, with nothing filled in');
      await page.getByLabel('Your name').fill('Asha');
      await page.getByRole('button', { name: 'Open a new room' }).click();
      await expect(page.locator('.room-code')).toBeVisible();
      await page.getByRole('radio', { name: 'Full game' }).check();
      await page.getByText('More options').click();
      await expectSound(page, 'the lobby');
      await page.getByRole('button', { name: 'Begin the game' }).click();
      const hand = new Hand(page);
      await hand.playUntil((offer) => offer === 'parley');
      await page.getByLabel('Message to everyone').fill('Shall we push it east together?');
      await page.getByRole('button', { name: 'Send' }).click();
      await expect(page.locator('.talk')).toContainText('push it east');
      await expectSound(page, 'talking');
      const deal = page.getByRole('region', { name: 'Make a deal' });
      await deal.getByRole('button').first().click();
      await deal.getByRole('group', { name: 'You give', exact: true }).getByRole('checkbox', { name: 'A pledge' }).check();
      await expectSound(page, 'making a deal');
      await deal.getByRole('button', { name: /^Pledge to / }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectSound(page, 'confirming a pledge');
    });

    test('a shared device is sound', async ({ page }) => {
      await startGame(page, { full: true, players: 4, people: 4 });
      const hand = new Hand(page);
      await hand.playUntil((offer) => offer === 'parley');
      await page.getByRole('button', { name: 'Player 2: look at my cards' }).click();
      await expectSound(page, 'the cover');
      await page.getByRole('button', { name: 'I am Player 2' }).click();
      await expectSound(page, 'my own cards');
    });
  });
}
