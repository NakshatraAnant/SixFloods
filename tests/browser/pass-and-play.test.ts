import { expect, test } from '@playwright/test';
import { chooseSpeed, Hand, startGame, watchForErrors } from './table.ts';

const NAMES = ['Mira', 'Joel', 'Asha', 'Ben'];

test('a four-player pass-and-play flood never shows a secret on a cover screen', async ({ page }) => {
  const errors = watchForErrors(page);
  await chooseSpeed(page, 'instant');
  await startGame(page, { full: true, players: 4, people: 4, names: NAMES });
  const hand = new Hand(page);
  const covered: string[] = [];
  let flood = 0;

  await hand.playUntil(async (offer) => {
    if (offer === 'cover') {
      const heading = await page.locator('.cover h1').innerText();
      const name = heading.replace('Pass to ', '');
      expect(NAMES).toContain(name);
      covered.push(name);
      // Nothing on the page but the cover itself: one mark, one heading, one reason and one button.
      const seen = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
      const page_ = await page.evaluate(() => ({
        cards: document.querySelectorAll('.current-card, .hand, .prophecy-card, .holdings, .commit, .board, .log').length,
        drawings: document.querySelectorAll('svg').length,
        labels: [...document.querySelectorAll('[aria-label], [title], [alt]')].map((e) => e.getAttribute('aria-label')),
        // Hidden text counts too: a screen reader would find it.
        numbers: /\d/.test(document.body.textContent),
      }));
      expect(seen).toMatch(new RegExp(`^Pass to ${name} ${name} [^.]*\\. Nobody else should look[^.]*\\. I am ${name}$`));
      expect(page_.cards).toBe(0);
      expect(page_.drawings).toBe(1);
      expect(page_.labels).toEqual([]);
      expect(page_.numbers).toBe(false);
    } else if (['actions', 'place', 'parley', 'rest'].includes(offer)) {
      // Screens the whole table sees never hold anyone's hand or prophecies.
      expect(await page.locator('.hand, .prophecy-card, .holdings').count()).toBe(0);
    }
    const now = Number(
      /Flood (\d)/.exec(
        (await page
          .locator('.flood-count')
          .textContent({ timeout: 200 })
          .catch(() => null)) ?? '',
      )?.[1] ?? flood,
    );
    flood = Math.max(flood, now);
    return offer === 'rest' && flood >= 1;
  });

  // Everyone was asked for the device before committing.
  for (const name of NAMES) expect(covered).toContain(name);
  expect(errors).toEqual([]);
});

test('a player can look at their own cards behind a cover, and hide them again', async ({ page }) => {
  await chooseSpeed(page, 'instant');
  await startGame(page, { full: true, players: 4, people: 4, names: NAMES });
  const hand = new Hand(page);
  await hand.playUntil((offer) => offer === 'parley');
  await page.getByRole('button', { name: 'Asha: look at my cards' }).click();
  await expect(page.getByRole('heading', { name: 'Pass to Asha' })).toBeVisible();
  await expect(page.locator('.hand')).toHaveCount(0);
  await page.getByRole('button', { name: 'I am Asha' }).click();
  await expect(page.locator('.holdings .prophecy-card')).not.toHaveCount(0);
  await page.getByRole('button', { name: 'Hide my cards' }).click();
  await expect(page.locator('.holdings')).toHaveCount(0);
});
