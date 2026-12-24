import { expect, test } from '@playwright/test';
import { chooseSpeed, expectNoSidewaysScroll, Hand, startGame, watchForErrors } from './table.ts';

test('a solo First Flood game is finished through the interface', async ({ page }) => {
  const errors = watchForErrors(page);
  // With sound on, so that a fault in the sounds would show up as an error.
  await chooseSpeed(page, 'instant', true);
  await startGame(page);
  const hand = new Hand(page);
  await hand.playUntil();
  await expect(page.locator('.ranking li')).toHaveCount(5);
  await expect(page.locator('.courses li')).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
  // The learning game has none of these.
  await expect(page.getByText('Prophecies', { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a solo six-flood game with five computer players is finished through the interface', async ({ page }) => {
  const errors = watchForErrors(page);
  await chooseSpeed(page, 'instant');
  await startGame(page, { full: true, players: 6, difficulty: 'Normal' });
  const hand = new Hand(page);
  await hand.playUntil();
  await expect(page.locator('.ranking li')).toHaveCount(6);
  await expect(page.locator('.courses li')).toHaveCount(6);
  await expect(page.locator('.final-prophecies > li')).toHaveCount(6);
  await expectNoSidewaysScroll(page);
  // The totals in the table are the totals in the ranking.
  const totals = await page.locator('.score-table .total td').allTextContents();
  const ranked = await page.locator('.ranking .points').allTextContents();
  expect(totals).toEqual(ranked.map((text) => text.replace(/\D/g, '')));
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.locator('.flood-count')).toHaveText('Setting up');
  expect(errors).toEqual([]);
});
