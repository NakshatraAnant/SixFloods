import { PRESETS, RULES } from '@game/data';
import { expect, test } from '@playwright/test';
import { expectSound } from './check.ts';
import { chooseSpeed, Hand, startGame, watchForErrors } from './table.ts';

test('a rule can be found by searching, and by its address', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Rules', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rulebook');

  const search = page.getByRole('searchbox', { name: 'Search the rules' });
  await search.fill('levee');
  const results = page.getByRole('region', { name: 'Search results' });
  await expect(results.getByRole('link').first()).toHaveText('Levees');
  await results.getByRole('link', { name: 'Levees' }).click();
  await expect(results).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Levees', exact: true })).toBeInViewport();
  expect(new URL(page.url()).hash).toBe('#levees');

  await search.fill('who goes first when players are level');
  await search.press('Enter');
  await expect(page.locator(':target')).toBeInViewport();
  await search.fill('zebra');
  await expect(results).toContainText('Nothing in the rules mentions “zebra”.');

  await page.goto('/rules#prophecies');
  await expect(page.getByRole('heading', { name: 'Prophecies', exact: true })).toBeInViewport();
  expect(errors).toEqual([]);
});

test('a game with a version that is being tried links to the rulebook of that version', async ({ page }) => {
  const { label, note } = PRESETS['1.1-candidate'];
  await chooseSpeed(page, 'instant');
  await page.goto('/play');
  await page.getByRole('radio', { name: 'Full game' }).check();
  for (let players = 5; players < 8; players++) await page.getByRole('button', { name: 'More players' }).click();
  await page.getByText('More options').click();
  await page.getByRole('radio', { name: label }).check();
  await page.getByRole('button', { name: 'Start the game' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  const address = await page.getByRole('link', { name: 'Open the rulebook in a new tab' }).getAttribute('href');
  await page.goto(address!);
  await expect(page.locator('.rules-head')).toContainText(note);
  await page.goto('/rules?version=thrown-away');
  await expect(page.locator('.rules-head')).toContainText(`Rules version ${RULES.version}. The printed rulebook has the same words.`);
});

test('words in the game open their rule, and the game waits meanwhile', async ({ page }) => {
  await chooseSpeed(page, 'quick');
  await startGame(page, { full: true, players: 4 });
  await page.getByRole('button', { name: /^Read the rule/ }).click();
  const rule = page.getByRole('dialog', { name: 'Setting up' });
  await expect(rule).toBeVisible();
  // One rule leads to another, and back.
  await rule.getByRole('button', { name: 'prophecies' }).click();
  await expect(page.getByRole('dialog', { name: 'Prophecies' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the rulebook in a new tab' })).toHaveAttribute('href', '/rules#prophecies');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(rule).toBeVisible();
  await rule.getByRole('button', { name: 'Close' }).click();
  await expect(rule).toBeHidden();

  const hand = new Hand(page);
  await hand.playUntil((offer) => offer === 'commit');
  await page.getByRole('button', { name: /^Lock/ }).click();
  await page.getByRole('button', { name: /^Read the rule/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const before = await page.locator('.status h1').textContent();
  await page.waitForTimeout(3000);
  expect(await page.locator('.status h1').textContent()).toBe(before);
  await page.keyboard.press('Escape');
  await expect(page.locator('.tiers-so-far li')).toHaveCount(5, { timeout: 25_000 });
});

for (const width of [360, 820, 1440]) {
  test(`the rulebook is sound at ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 500 ? 740 : 900 });
    await page.goto('/rules');
    await expectSound(page, 'the rulebook');
    if (width < 1000) {
      await page.getByRole('button', { name: 'Contents' }).click();
      await expectSound(page, 'the contents');
    }
    await page.getByRole('searchbox').fill('silt');
    await expectSound(page, 'search results');
    await startGame(page);
    await page.getByRole('button', { name: /^Read the rule/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectSound(page, 'a rule over the game');
  });
}
