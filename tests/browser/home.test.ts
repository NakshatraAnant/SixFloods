import { readFileSync } from 'node:fs';
import { KIT, PRODUCT_NAME, WHOLE_KIT } from '@game/data';
import { expect, type Page, test } from '@playwright/test';
import { LESSONS } from '../../apps/web/src/learn/lessons.ts';
import { expectSound } from './check.ts';

/** The public page: push the river, read on, print, offer to host, and have it all deleted again. */

const lever = (page: Page, tier: number, side: 'West' | 'East') =>
  page
    .locator('.lever')
    .nth(tier - 1)
    .getByRole('button', { name: new RegExp(`${side}$|${side} old bed`) });

async function offerToHost(page: Page, email: string) {
  await page.getByLabel('Your name').fill('Mira');
  await page.getByLabel('City or town').fill('Pune');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('radio', { name: '5', exact: true }).check();
  await page.getByLabel(/Anything we should know/).fill('We meet on Thursdays.');
  await page.getByRole('checkbox', { name: /^Keep these details/ }).check();
  await page.getByRole('button', { name: 'Offer to host' }).click();
}

test('a visitor pushes the river for four floods on the first screen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page).toHaveTitle(PRODUCT_NAME);
  const foot = page.locator('.demo-foot');
  await expect(foot).toContainText('If nobody else pushed, the river would');

  // By the board: only the two places the river can turn to next are glowing.
  const glowing = page.locator('.demo [data-legal]');
  await expect(glowing).toHaveCount(2);
  await page.getByRole('button', { name: /^Bellwether/ }).click();
  await expect(lever(page, 1, 'East')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.demo [data-legal]').first()).toHaveAttribute('aria-label', /, tier II,/);
  // By the levers, and back again.
  await lever(page, 2, 'West').click();
  await expect(lever(page, 2, 'West')).toHaveAttribute('aria-pressed', 'true');
  await lever(page, 2, 'West').click();
  await expect(lever(page, 2, 'West')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: /^Salt Row/ }).click();
  await expect(foot).toContainText('the river can only turn to');

  for (let flood = 1; flood <= 4; flood++) {
    await expect(page.locator('.demo-title')).toContainText(`Flood ${flood} of 4`);
    await page.getByRole('button', { name: 'Let the river run' }).click();
    if (flood > 1) await page.getByRole('button', { name: 'Skip to the end' }).click();
    if (flood < 4) await page.getByRole('button', { name: 'Next flood' }).click();
  }
  await expect(foot).toContainText(/You (win|come second|come third|come last) with \d+ points?\./);
  await page.getByRole('button', { name: 'Push again' }).click();
  await expect(page.locator('.demo-title')).toContainText('Flood 1 of 4');
  expect(errors).toEqual([]);
});

test('a visitor offers to host, and deletes it again from the same screen', async ({ page }) => {
  await page.goto('/');
  // An empty form says what is missing beside each question, and goes to the first.
  await page.getByRole('button', { name: 'Offer to host' }).click();
  await expect(page.getByText('Write your name.')).toBeVisible();
  await expect(page.getByText('Tick this box, or your details cannot be kept.')).toBeVisible();
  await expect(page.getByLabel('Your name')).toBeFocused();

  await offerToHost(page, `mira-${Date.now()}@example.com`);
  await expect(page.getByRole('heading', { name: 'Thank you, Mira' })).toBeVisible();
  await expect(page.getByText('This site sends no email')).toBeVisible();
  await page.getByRole('button', { name: 'Delete my details' }).click();
  await expect(page.getByRole('heading', { name: 'Your details are deleted' })).toBeVisible();
});

test('anyone can have their details deleted later, and clear this browser', async ({ page }) => {
  await page.goto('/#host');
  await expect(page.getByRole('heading', { name: 'Host a test game' })).toBeInViewport();
  const email = `asha-${Date.now()}@example.com`;
  await offerToHost(page, email);
  await expect(page.getByRole('heading', { name: 'Thank you, Mira' })).toBeVisible();

  await page.getByRole('contentinfo').getByRole('link', { name: 'Delete my data' }).click();
  await expect(page).toHaveURL(/\/delete-my-data$/);
  await expectSound(page, 'the page for deleting data');
  await page.getByLabel('The email address you gave').fill(email.toUpperCase());
  await page.getByRole('button', { name: 'Delete my details' }).click();
  await expect(page.getByText('Anything we kept under that address is deleted.')).toBeVisible();

  await page.evaluate(() => localStorage.setItem('settings', '{"sound":true}'));
  await page.getByRole('button', { name: 'Delete them from this browser' }).click();
  await expect(page.getByText('This browser has forgotten your games and settings.')).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('every link on the public page leads somewhere, and the kit can be downloaded', async ({ page, request }) => {
  await page.goto('/');
  await page.getByText('The full kit, file by file').click();
  const links = await page.locator('a[href]').evaluateAll((all) => [...new Set(all.map((a) => a.getAttribute('href')!))]);
  for (const file of [...KIT.map((each) => each.name), WHOLE_KIT]) expect(links).toContain(`/kit/${file}`);
  for (const link of links) expect((await request.get(link)).ok(), link).toBe(true);

  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download the first-table kit' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(KIT[0]!.name);
  expect(readFileSync(await file.path(), 'latin1').slice(0, 5)).toBe('%PDF-');

  for (const [name, heading] of [
    ['Learn by playing', LESSONS[0]!.title],
    ['Play against the computer', 'New game'],
    ['Play online with friends', 'Play online'],
  ] as const) {
    await page.goto('/');
    await page.getByRole('main').getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  // From another page, the link goes to the form itself.
  await page.goto('/rules');
  await page.goto('/delete-my-data');
  await page.getByRole('link', { name: 'Host a test game' }).click();
  await expect(page.getByRole('heading', { name: 'Host a test game' })).toBeInViewport();
});

for (const width of [360, 820, 1440]) {
  test(`the public page is sound at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 740 : 900 });
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Download the first-table kit' })).toBeVisible();
    await page.getByText('The full kit, file by file').click();
    await expectSound(page, 'before anything is pushed');
    await lever(page, 1, 'East').click();
    await page.getByRole('button', { name: 'Offer to host' }).click();
    await expect(page.getByText('Write your name.')).toBeVisible();
    await expectSound(page, 'with a push made and the form sent back');
    await page.getByRole('button', { name: 'Let the river run' }).click();
    await page.getByRole('button', { name: 'Skip to the end' }).click();
    await expect(page.getByRole('button', { name: 'Next flood' })).toBeVisible();
    await expectSound(page, 'after a flood');
  });
}
