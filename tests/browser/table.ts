import { expect, type Page } from '@playwright/test';

/** Notes anything that goes wrong inside the page, so a test fails even if the screen looks fine. */
export function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

export async function chooseSpeed(page: Page, speed: 'normal' | 'quick' | 'instant', sound = false): Promise<void> {
  await page.addInitScript((settings) => localStorage.setItem('settings', JSON.stringify(settings)), { speed, sound });
}

export interface NewGameOptions {
  full?: boolean;
  players?: number;
  /** How many of the players share this screen. */
  people?: number;
  house?: string;
  difficulty?: 'Easy' | 'Normal' | 'Hard';
  names?: string[];
}

/** Fills in the new-game form as a person would, and starts. */
export async function startGame(page: Page, options: NewGameOptions = {}): Promise<void> {
  const { full = false, players = 5, people = 1, house, difficulty, names = [] } = options;
  await page.goto('/play');
  if (people > 1) await page.getByRole('radio', { name: 'Several of us, one screen' }).check();
  if (full) await page.getByRole('radio', { name: 'Full game' }).check();
  const count = page.getByRole('group', { name: 'players', exact: true });
  for (let now = 5; now < players; now++) await count.getByRole('button', { name: 'More players' }).click();
  for (let now = 5; now > players; now--) await count.getByRole('button', { name: 'Less players' }).click();
  for (const [i, name] of names.entries()) {
    await page.getByLabel(people > 1 ? `Name of player ${i + 1}` : 'Your name').fill(name);
  }
  if (people > 1) {
    for (let seat = people + 1; seat <= players; seat++)
      await page
        .getByRole('checkbox', { name: 'Computer' })
        .nth(seat - 2)
        .check();
  }
  if (house) await page.getByLabel(people > 1 ? 'House of player 1' : 'Your House').selectOption(house);
  if (difficulty) await page.getByRole('radio', { name: difficulty }).check();
  await page.getByRole('button', { name: 'Start the game' }).click();
}

/** What the screen offers right now. */
type Offer =
  | 'finished'
  | 'cover'
  | 'confirm'
  | 'answer'
  | 'place'
  | 'actions'
  | 'gather'
  | 'power'
  | 'parley'
  | 'commit'
  | 'turnCard'
  | 'discard'
  | 'rest'
  | 'wait';

function look(page: Page): Promise<Offer> {
  return page.evaluate(() => {
    const has = (selector: string) => document.querySelector(selector) !== null;
    const says = (selector: string, text: RegExp) => [...document.querySelectorAll(selector)].some((e) => text.test(e.textContent ?? ''));
    if (has('.final')) return 'finished';
    if (has('.cover')) return 'cover';
    if (has('.confirm-bar .button.main')) return 'confirm';
    if (has('.offer')) return 'answer';
    if (says('.button.main', /^(Begin flood|Count the final)/)) return 'rest';
    if (says('.button', /^(Leave them where they are|No levee this flood)/)) return 'power';
    if (says('.button.main', /^(Done talking|Everyone is done)/)) return 'parley';
    if (has('.hand-bar')) return 'commit';
    if (has('.turn-cards')) return 'turnCard';
    if (has('.hand.discard')) return 'discard';
    if (says('.next-step', /Take which/)) return 'gather';
    if (has('[data-legal]')) return 'place';
    if (has('.actions')) return 'actions';
    return 'wait';
  });
}

/** Plays through the interface like someone clicking about, choosing something different each time. */
export class Hand {
  turns = 0;
  /** Every kind of screen met along the way. */
  readonly met = new Set<Offer>();

  constructor(readonly page: Page) {}

  /** Plays until `stop` says so, or the final scores are up. */
  async playUntil(stop: (offer: Offer) => boolean | Promise<boolean> = () => false, limit = 3000): Promise<Offer> {
    for (let i = 0; i < limit; i++) {
      const offer = await look(this.page);
      this.met.add(offer);
      if (offer === 'finished' || (await stop(offer))) return offer;
      await this.answer(offer);
    }
    throw new Error('The game did not come to an end.');
  }

  private async answer(offer: Offer): Promise<void> {
    const { page } = this;
    const button = (name: RegExp | string) => page.getByRole('button', { name });
    this.turns++;
    switch (offer) {
      case 'cover':
        await button(/^I am /).click();
        return;
      case 'confirm':
        await page.locator('.confirm-bar .button.main').click();
        return;
      case 'answer':
        await page
          .locator('.offer')
          .first()
          .getByRole('button', { name: this.turns % 2 ? 'Decline' : /^Accept/ })
          .click();
        // Accepting may ask for a seal to be promised, or may no longer be possible.
        if (await page.locator('dialog').count()) await page.locator('dialog .button.main').click();
        else if (await page.locator('.offer .button.main[aria-disabled]').count()) {
          await page.locator('.offer').first().getByRole('button', { name: 'Decline' }).click();
        }
        return;
      case 'place': {
        const legal = page.locator('[data-legal]');
        const count = await legal.count();
        if (count > 0) await legal.nth(this.turns % count).click();
        return;
      }
      case 'actions': {
        const open = page.locator('.actions .action:not([aria-disabled])');
        // Gather is always open and always last. It is taken only when it comes round.
        const count = await open.count();
        if (count > 0) await open.nth(this.turns % count).click();
        // Commission needs a card from the row.
        const card = page.locator('.guild-row button:not([aria-disabled])').first();
        if (await card.count()) await card.click();
        return;
      }
      case 'gather':
        await page
          .locator('.next-step')
          .getByRole('button', { name: this.turns % 2 ? /grain$/ : /cards$/ })
          .click();
        return;
      case 'power':
        if (await page.locator('[data-legal]').count()) await page.locator('[data-legal]').first().click();
        else await page.getByRole('button', { name: /^(Leave them|No levee)/ }).click();
        return;
      case 'parley':
        await button(/^(Done talking|Everyone is done)/).click();
        await page.waitForTimeout(20);
        return;
      case 'commit': {
        for (let i = 0; i < 2; i++) {
          const card = page.locator('.hand-bar .hand-card').last();
          if (!(await card.count())) break;
          await card.click();
          await page
            .locator('.commit-rows .push')
            .nth((this.turns * 3 + i * 4) % 10)
            .click();
        }
        await button(/^Lock/).click();
        return;
      }
      case 'turnCard':
        await page.locator('.turn-card').first().click();
        return;
      case 'discard':
        while (await page.locator('.button.main[aria-disabled]').count()) {
          await page.locator('.hand.discard .hand-card:not(.held)').first().click();
        }
        await button(/^Discard/).click();
        return;
      case 'rest':
        await button(/^(Begin flood|Count the final)/).click();
        return;
      default:
        await page.waitForTimeout(25);
    }
  }
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(extra, 'the page must not scroll sideways').toBeLessThanOrEqual(0);
}
