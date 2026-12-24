import { expect, test } from '@playwright/test';
import { chooseSpeed, Hand, picture, startGame } from './table.ts';

test('a refresh in the middle of a game returns to the same moment', async ({ page }) => {
  await chooseSpeed(page, 'instant');
  await startGame(page, { full: true, players: 5 });
  const hand = new Hand(page);

  await hand.playUntil((offer) => offer === 'actions');
  let before = await picture(page);
  await page.reload();
  await expect(page.locator('.actions')).toBeVisible();
  expect(await picture(page)).toEqual(before);

  // Half way through choosing cards, with two placed and none locked.
  await hand.playUntil((offer) => offer === 'commit');
  await page.locator('.hand-card').first().click();
  await page.locator('.push.east').nth(0).click();
  await page.locator('.hand-card').last().click();
  await page.locator('.push.west').nth(3).click();
  await expect(page.locator('.slot-card')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Lock 2 cards' })).toBeVisible();
  // Rivals lock while we think. Wait for them, so that nothing else changes.
  await expect(page.locator('.player .done')).toHaveCount(4);
  before = await picture(page);
  await page.reload();
  await expect(page.locator('.slot-card')).toHaveCount(2);
  expect(await picture(page)).toEqual(before);

  // Resting after the flood, with the whole river on the board.
  await hand.playUntil((offer) => offer === 'rest');
  before = await picture(page);
  expect(before.log.length).toBeGreaterThan(20);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Begin flood 2' })).toBeVisible();
  expect(await picture(page)).toEqual(before);
});

test('a refresh while the river runs loses nothing', async ({ page }) => {
  await chooseSpeed(page, 'normal');
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('begun')) localStorage.setItem('settings', JSON.stringify({ speed: 'instant', sound: false }));
    sessionStorage.setItem('begun', 'yes');
  });
  await startGame(page);
  const hand = new Hand(page);
  await hand.playUntil((offer) => offer === 'commit');
  await page.reload();
  await expect(page.getByRole('button', { name: /^Lock/ })).toBeVisible();
  await page.getByRole('button', { name: /^Lock/ }).click();
  await expect(page.locator('.tier-show')).toBeVisible();
  await page.reload();
  // The river carries on, and the log still tells the whole of it.
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('button', { name: 'Begin flood 2' })).toBeVisible();
  await expect(page.locator('.log-lines li', { hasText: /^Tier (I|II|III|IV|V): / })).toHaveCount(5);
  await expect(page.locator('.tiers-so-far li')).toHaveCount(5);
});
