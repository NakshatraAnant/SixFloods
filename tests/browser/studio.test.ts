import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { expectSound } from './check.ts';
import { studioKey, watchForErrors } from './table.ts';

/** The founder's studio: its key, logging a playtest from start to finish, with and without a server, and what comes out. */

async function enter(page: Page) {
  await page.goto('/studio');
  await page.getByLabel('Studio key').fill(studioKey());
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Playtests', level: 1 })).toBeVisible();
}

const go = (page: Page, name: string) => page.getByRole('navigation', { name: 'Studio' }).getByRole('link', { name, exact: true }).click();
const part = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Parts of the form' }).getByRole('button', { name, exact: true }).click();

const PLAYERS = [
  { name: 'Mira', house: 'Kesh', stilts: 21, grain: 3, enjoyment: '9', again: 'Yes', price: '4,000' },
  { name: 'Joel', house: 'Varrun', stilts: 12, grain: 2, enjoyment: '6', again: 'No', price: '1500' },
  { name: 'Asha', house: 'Suvan', stilts: 8, grain: 1, enjoyment: '8', again: 'Yes', price: '3999' },
  { name: 'Ben', house: 'Yalde', stilts: 0, grain: 5, enjoyment: '7', again: 'Yes', price: '' },
];

/** Fills in the first part of the form for a full game with four players. */
async function fillBefore(page: Page, venue: string, version: string) {
  await page.getByLabel('City').fill('Pune');
  await page.getByLabel('Venue').fill(venue);
  await page.getByLabel('Host', { exact: true }).fill('Tomas');
  await page.getByLabel('Rules version').fill(version);
  await page
    .getByRole('group', { name: /^An outside group/ })
    .getByRole('radio', { name: 'Yes' })
    .check();
  await page.getByRole('radio', { name: 'Full game' }).check();
  await page.getByRole('radio', { name: '4', exact: true }).check();
  for (const [seat, { name, house }] of PLAYERS.entries()) {
    const place = page.getByRole('group', { name: `Seat ${seat + 1}` });
    await place.getByLabel('Name or initials').fill(name);
    await place.getByLabel('House').selectOption({ label: house });
  }
  await page.getByRole('group', { name: 'Seat 3' }).getByLabel('First player').check();
}

async function fillAfter(page: Page) {
  for (const [seat, player] of PLAYERS.entries()) {
    const one = page.locator('.player-after').nth(seat);
    await one.locator('summary').click();
    await one.getByLabel('Flooded stilthouses').fill(String(player.stilts));
    await one.getByLabel('Grain left over').fill(String(player.grain));
    await one.getByRole('radio', { name: player.enjoyment, exact: true }).check();
    await one.getByRole('radio', { name: player.again, exact: true }).check();
    await one.getByLabel('What would you pay for it, in rupees?').fill(player.price);
  }
}

test('the studio stays shut without its key', async ({ page, request }) => {
  await page.goto('/studio/hosts');
  await expect(page.getByRole('heading', { name: 'Open the studio' })).toBeVisible();
  await page.getByLabel('Studio key').fill('not-the-key-at-all');
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByText('That is not the key.')).toBeVisible();
  for (const path of ['all', 'simulated', 'export/everything.json', 'export/hosts.csv'])
    expect((await request.get(`/api/studio/${path}`)).status(), path).toBe(401);
  // Dashes and capital letters are easily mistyped on a phone, so they do not matter.
  await page.getByLabel('Studio key').fill(studioKey().replaceAll('-', '').toUpperCase());
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Host sign-ups' })).toBeVisible();
  await page.getByRole('button', { name: 'Lock the studio on this device' }).click();
  await expect(page.getByRole('heading', { name: 'Open the studio' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Open the studio' })).toBeVisible();
});

test('a host sign-up is saved, appears in the studio, and can be deleted', async ({ page }) => {
  const errors = watchForErrors(page);
  const name = `Noor ${Date.now()}`;
  await page.goto('/#host');
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('City or town').fill('Kochi');
  await page.getByLabel('Email').fill('noor@example.com');
  await page.getByRole('radio', { name: '7', exact: true }).check();
  await page.getByLabel(/Anything we should know/).fill('=We meet in a library.');
  await page.getByRole('checkbox', { name: /^Keep these details/ }).check();
  await page.getByRole('button', { name: 'Offer to host' }).click();
  await expect(page.getByRole('heading', { name: /^Thank you/ })).toBeVisible();

  await enter(page);
  await go(page, 'Host sign-ups');
  const host = page.getByRole('listitem').filter({ hasText: name });
  await expect(host).toContainText('Kochi, usually 7 players');
  await expect(host).toContainText('We meet in a library.');
  await expect(host.getByRole('link', { name: 'noor@example.com' })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Download as a spreadsheet' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^hosts-\d{4}-\d\d-\d\d\.csv$/);
  const table = readFileSync(await download.path(), 'utf8');
  expect(table).toContain(name);
  // A spreadsheet must not take what a stranger wrote for a formula.
  expect(table).toContain("'=We meet in a library.");

  await host.getByRole('button', { name: `Delete the details of ${name}` }).click();
  await expect(host.getByRole('status')).toHaveText(`Delete the details of ${name} for good?`);
  await host.getByRole('button', { name: 'Keep' }).click();
  await host.getByRole('button', { name: `Delete the details of ${name}` }).click();
  await host.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(host).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Host sign-ups' })).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a playtest is logged and appears in results', async ({ page }) => {
    const errors = watchForErrors(page);
    const stamp = Date.now();
    const venue = `Test library ${stamp}`;
    // Rules of its own keep this game apart from every other test's.
    const version = `test-${stamp}`;
    await enter(page);
    await page.getByRole('button', { name: 'Log a playtest' }).click();
    await fillBefore(page, venue, version);

    // At the table: the clock goes through the first flood, and survives a refresh.
    await page.getByRole('button', { name: 'Go to the table' }).click();
    await page.getByRole('button', { name: 'Start the timer' }).click();
    await expect(page.getByRole('heading', { name: 'Placing the first steadings' })).toBeVisible();
    await page.getByRole('button', { name: 'On to Flood 1, Works' }).click();
    await expect(page.getByRole('timer')).toHaveText('0:02');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Flood 1, Works' })).toBeVisible();
    await page.getByRole('button', { name: 'On to Flood 1, Parley' }).click();
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByText(/^Paused at 0:\d\d in all$/)).toBeVisible();
    await page.getByRole('button', { name: 'Stop here' }).click();
    await expect(page.getByText(/^The timer has stopped/)).toBeVisible();
    // The rest is typed in from a paper sheet.
    const works = page.getByLabel('Flood 1, Works, in minutes');
    await expect(works).toHaveValue(/^0(\.\d)?$/);
    await works.fill('8');
    await page.getByLabel('Flood 1, Parley, in minutes').fill('3.5');
    await page.getByLabel('Flood 1, Commit, in minutes').fill('about 2');
    await expect(page.getByText('A number up to 1,440')).toBeVisible();
    await page.getByLabel('Flood 1, Commit, in minutes').fill('2');

    const flips = page.getByRole('group', { name: 'Cards turned the wrong way' });
    await flips.getByRole('button', { name: 'One more' }).click();
    await flips.getByRole('button', { name: 'One more' }).click();
    await expect(flips.getByRole('status')).toHaveText('2');
    await page.getByRole('radio', { name: 'Played wrongly' }).check();
    await page.getByLabel('Which rule').selectOption('old-bed');
    await page.getByLabel(/^What exactly/).fill('Added it in every tier.');
    await page.getByRole('button', { name: 'Add it' }).click();
    await expect(page.getByText('Added it in every tier.')).toBeVisible();
    await page.getByRole('group', { name: 'Pledges made' }).getByRole('button', { name: 'One more' }).click();
    await page.getByRole('group', { name: 'Pledges broken' }).getByRole('button', { name: 'None so far' }).click();
    await page.getByLabel('Exact words').fill(`One more flood! ${stamp}`);
    await page.getByRole('button', { name: 'Keep these words' }).click();

    await page.getByRole('button', { name: 'Go on to the scores' }).click();
    await fillAfter(page);
    await expect(page.getByText('Mira won with 24 points.')).toBeVisible();
    await page.getByLabel('Cards turned over in all').fill('80');
    await page.getByLabel(/^Minutes, from the first piece/).fill('102');
    await page.getByLabel('What would you take out?').fill('Tithe.');
    await page.getByRole('button', { name: 'Add it' }).click();
    await page.getByRole('button', { name: 'Save the playtest' }).click();

    const saved = page.getByRole('listitem').filter({ hasText: venue });
    await expect(saved).toContainText('Full game with 4 players, 102 minutes.');
    await expect(saved).toContainText('Mira (Kesh) won with 24 points. An outside group. Whether they asked to play again is still open.');

    await go(page, 'Results');
    // There is a choice only when games with other rules have been logged, too.
    const rules = page.getByLabel('Which rules');
    if (await rules.isVisible()) await rules.selectOption({ label: `Full game, rules ${version} (1 game)` });
    await expect(page.getByText(`Full game, rules ${version}: 1 game with 4 people.`)).toBeVisible();
    await expect(page.getByText('Too few games to tell.', { exact: true })).toBeVisible();
    await expect(page.getByText('Too few games to tell: 1 of 40')).toHaveCount(4 + 4);
    await expect(page.getByRole('row', { name: /^4 1 102 min/ })).toBeVisible();
    await expect(page.getByText(/^3 of 4 people, 75%\./)).toBeVisible();
    await expect(page.getByText('The middle mark is 7.5 out of 10.')).toBeVisible();
    await expect(page.getByText('The middle answer is ₹3,999.')).toBeVisible();
    await expect(page.getByText(/2 of 80 cards, 2\.5%/)).toBeVisible();
    await expect(page.getByRole('row', { name: /The old bed 1 0 1/ })).toBeVisible();
    await expect(page.getByText(`One more flood! ${stamp}`)).toBeVisible();

    // A week later the founder knows whether they asked for more.
    await go(page, 'Playtests');
    await saved.getByRole('button', { name: 'Open' }).click();
    await page.getByRole('group', { name: 'Did the group ask to play again within the week?' }).getByRole('radio', { name: 'Yes' }).check();
    await page.getByRole('button', { name: 'Save the playtest' }).click();
    await expect(saved).toContainText('An outside group that asked to play again.');
    await expect(saved).toHaveCount(1);
    await go(page, 'Gate 1');
    await expect(page.getByRole('listitem').filter({ hasText: 'of outside groups' })).toContainText(/asked to play again/);

    // The exports hold it, and then it is deleted.
    const exported = async (name: string) => (await page.request.get(`/api/studio/export/${name}`)).text();
    expect(await exported('playtests.csv')).toContain(venue);
    expect(await exported('players.csv')).toContain(`${version},Full game,3,Asha,no,no,Suvan,yes,no,9`);
    expect(await exported('times.csv')).toContain(version);
    expect(JSON.parse(await exported('everything.json')).playtests.map((each: { venue: string }) => each.venue)).toContain(venue);
    await go(page, 'Playtests');
    await saved.getByRole('button', { name: 'Delete this playtest' }).click();
    await saved.getByRole('button', { name: 'Yes, delete' }).click();
    await expect(saved).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('a playtest logged without a server is kept, and sends itself later', async ({ page, context }) => {
    const venue = `Test island ${Date.now()}`;
    await enter(page);
    await copyIsReady(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText('The server does not answer.')).toBeVisible();
    await page.getByRole('button', { name: 'Log a playtest' }).click();
    await fillBefore(page, venue, '1.0');
    // A form that is left half finished is still there after a restart.
    await page.reload();
    await expect(page.getByLabel('Venue')).toHaveValue(venue);
    await part(page, 'After');
    await fillAfter(page);
    await page.getByRole('button', { name: 'Save the playtest' }).click();
    await expect(page.getByRole('heading', { name: 'Saved on this device, not sent yet' })).toBeVisible();
    await page.reload();
    const saved = page.getByRole('listitem').filter({ hasText: venue });
    await expect(saved).toContainText('Mira (Kesh) won with 24 points.');

    await context.setOffline(false);
    await expect(page.getByRole('heading', { name: 'Saved on this device, not sent yet' })).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'At a table' })).toBeVisible();
    await expect(saved).toHaveCount(1);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(saved).toHaveCount(1);
    await saved.getByRole('button', { name: 'Delete this playtest' }).click();
    await saved.getByRole('button', { name: 'Yes, delete' }).click();
    await expect(saved).toHaveCount(0);
  });
});

/** Waits until the browser has kept its own copy of the studio. */
async function copyIsReady(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const copy = await caches.open('studio-pages');
        const kept = (await copy.keys()).map((request) => new URL(request.url).pathname);
        return kept.includes('/studio') && kept.some((path) => path.endsWith('.js')) && kept.some((path) => path.endsWith('.css'));
      }),
    )
    .toBe(true);
}

/** Moves a slider the way a finger or an arrow key does. */
const slide = (page: Page, name: string, value: number) => page.getByRole('slider', { name }).fill(String(value));

test('the finance page shows the base case, and what changes when a slider moves', async ({ page }) => {
  // It is only arithmetic, so it needs no key.
  await page.goto('/studio/finance');
  await expect(page.getByText('Planning assumptions, not a forecast.')).toBeVisible();
  await expect(page.getByText('The company needs ₹138.6 lakh before it pays its own way, in month 37.')).toBeVisible();
  await expect(page.getByText('The plan is worth ₹23.9 lakh today.')).toBeVisible();
  await expect(page.getByRole('row', { name: 'Revenue 0.0 167.5 283.9 401.9 538.7' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'EBITDA −55.0 −0.4 25.0 43.6 77.8' })).toBeVisible();
  await expect(page.getByText('Both sides agree in every month, so the balance sheet ties.')).toBeVisible();
  await slide(page, 'Copies sold', 60);
  await expect(page.getByRole('row', { name: 'Revenue 0.0 100.5 170.3 241.1 323.2' })).toBeVisible();
  await expect(page.getByText(/In the base case it needs ₹138\.6 lakh and is worth ₹23\.9 lakh/)).toBeVisible();
  await expect(page.getByText('Both sides agree in every month, so the balance sheet ties.')).toBeVisible();
  await page.getByRole('button', { name: /^Back to the base case/ }).click();
  await expect(page.getByRole('slider', { name: 'Copies sold' })).toHaveValue('100');
});

for (const width of [360, 820, 1440]) {
  test(`every page of the studio is sound at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    const errors = watchForErrors(page);
    await page.goto('/studio');
    await expect(page.getByLabel('Studio key')).toBeVisible();
    await expectSound(page, 'the key');
    await enter(page);
    await expectSound(page, 'Playtests');
    for (const name of ['Results', 'Gate 1', 'Finance', 'Host sign-ups', 'Export']) {
      await go(page, name);
      await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
      await expectSound(page, name);
    }
    await go(page, 'Results');
    await page.getByRole('radio', { name: 'Simulated' }).check();
    await expect(page.getByText(/Nobody played these games\.|There is no report yet\./)).toBeVisible();
    await expectSound(page, 'Simulated results');
    await go(page, 'Playtests');
    await page.getByRole('button', { name: 'Log a playtest' }).click();
    await expectSound(page, 'the form, before');
    await part(page, 'At the table');
    await page.getByText('All times, in minutes').click();
    await page.getByRole('button', { name: 'Start the timer' }).click();
    await expectSound(page, 'the form, at the table');
    await part(page, 'After');
    await page.locator('.player-after summary').first().click();
    await expectSound(page, 'the form, after');
    expect(errors).toEqual([]);
  });
}
