import type { StudioData } from '@game/records';
import { expect, test } from '@playwright/test';
import { chooseSpeed, expectNoSidewaysScroll, Hand, startGame, studioKey, watchForErrors } from './table.ts';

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

  // The game has written itself down for the founder. What the player thinks is theirs to add.
  await expect(page.getByText('This game has been sent.')).toBeVisible();
  const quote = `I should have built on stilts. ${Date.now()}`;
  await page.getByRole('button', { name: 'Answer the questions' }).click();
  await page.getByRole('button', { name: 'Send my answers' }).click();
  await expect(page.getByText('Answer at least one question first.')).toBeVisible();
  await page.getByRole('radio', { name: '8', exact: true }).check();
  await page.getByRole('radio', { name: 'Yes' }).check();
  await page.getByLabel(/^What would you pay/).fill('2,500');
  await page.getByLabel(/^Anything else/).fill(quote);
  await page.getByRole('button', { name: 'Send my answers' }).click();
  await expect(page.getByText(/^Thank you\. Your answers have been added/)).toBeVisible();
  await expect(page.getByText('This game has been sent.')).toBeVisible();

  const kept = async () => {
    const { playtests } = (await (await page.request.get('/api/studio/all')).json()) as StudioData;
    return playtests.find((playtest) => playtest.quotes.includes(quote));
  };
  await page.request.post('/api/studio/enter', { data: { key: studioKey() } });
  const record = (await kept())!;
  expect(record).toMatchObject({ place: 'screen', mode: 'first-flood', city: '', venue: '', host: '' });
  expect(record.players.map((player) => player.bot)).toEqual([false, true, true, true, true]);
  expect(record.players[0]).toMatchObject({ name: '', enjoyment: 8, again: true, price: 2500 });
  expect(record.times).toHaveLength(4);
  const ranked = await page.locator('.ranking .points').first().innerText();
  expect(record.players[record.winners[0]!]!.total).toBe(Number(ranked.replace(/\D/g, '')));

  // Whoever changes their mind can take the record back.
  await page.getByRole('checkbox', { name: /^Send the scores and timings/ }).uncheck();
  await expect(page.getByText('Nothing about this game is kept outside this browser.')).toBeVisible();
  await expect.poll(kept).toBeUndefined();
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
