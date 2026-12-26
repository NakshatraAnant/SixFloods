import { readFileSync } from 'node:fs';
import { errors, expect, type Locator, type Page } from '@playwright/test';

/** Notes anything that goes wrong inside the page, so a test fails even if the screen looks fine. */
export function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

/** The key the test server made for itself on its first start, read from where a founder would find it. */
export const studioKey = () =>
  /ADMIN_TOKEN=(\S+)/.exec(readFileSync(`${process.env.TEST_STORAGE ?? '.cache/browser-tests'}/.env`, 'utf8'))![1]!;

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
  for (let now = 5; now > players; now--) await count.getByRole('button', { name: 'Fewer players' }).click();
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
    // Online: a move is on its way to the server.
    if (has('.game[aria-busy="true"]')) return 'wait';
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

/** Everything a player can see that must survive a refresh. */
export async function picture(page: Page) {
  return {
    flood: await page.locator('.flood-count').innerText(),
    title: await page.locator('.status h1').innerText(),
    players: await page.locator('.player').evaluateAll((all) => all.map((e) => e.textContent)),
    districts: await page.locator('[data-district]').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label'))),
    plan: await page.locator('.slot-card').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label'))),
    hand: await page.locator('.hand-card, .holdings .stack svg').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label'))),
    log: await page.locator('.log-lines li').allInnerTexts(),
  };
}

/** The table may move on between looking and clicking. After this long, look again. */
const press = (target: Locator) => target.click({ timeout: 3000 });

/** Plays through the interface like someone clicking about, choosing something different each time. */
export class Hand {
  turns = 0;
  /** Takes grain whenever it can, to have something to trade. */
  saving = false;
  /** Every kind of screen met along the way. */
  readonly met = new Set<Offer>();

  constructor(readonly page: Page) {}

  /** Plays until `stop` says so, or the final scores are up. */
  async playUntil(stop: (offer: Offer) => boolean | Promise<boolean> = () => false, limit = 3000): Promise<Offer> {
    let missed = 0;
    for (let i = 0; i < limit; i++) {
      const offer = await look(this.page);
      this.met.add(offer);
      if (offer === 'finished' || (await stop(offer))) return offer;
      try {
        await this.answer(offer);
        missed = 0;
      } catch (error) {
        if (!(error instanceof errors.TimeoutError) || ++missed > 3) throw error;
      }
    }
    throw new Error('The game did not come to an end.');
  }

  private async answer(offer: Offer): Promise<void> {
    const { page } = this;
    const button = (name: RegExp | string) => page.getByRole('button', { name });
    const there = async (target: Locator) => (await target.count()) > 0;
    this.turns++;
    switch (offer) {
      case 'cover':
        await press(button(/^I am /));
        return;
      case 'confirm':
        await press(page.locator('.confirm-bar .button.main'));
        return;
      case 'answer': {
        const first = page.locator('.offer').first();
        const accept = first.getByRole('button', { name: /^Accept/ });
        const possible = !(await there(first.locator('.button.main[aria-disabled]')));
        await press(this.turns % 2 || !possible ? first.getByRole('button', { name: 'Decline' }) : accept);
        // Accepting may ask for a seal to be promised.
        const promise = page.locator('dialog .button.main');
        if (await there(promise)) await press(promise);
        return;
      }
      case 'place': {
        const legal = page.locator('[data-legal]');
        const count = await legal.count();
        if (count > 0) await press(legal.nth(this.turns % count));
        return;
      }
      case 'actions': {
        const open = page.locator('.actions .action:not([aria-disabled])');
        // Gather is always open and always last. It is taken only when it comes round.
        const count = await open.count();
        if (count > 0) await press(open.nth(this.saving ? count - 1 : this.turns % count));
        // Commission needs a card from the row.
        const card = page.locator('.guild-row button:not([aria-disabled])').first();
        if (await there(card)) await press(card);
        return;
      }
      case 'gather':
        await press(page.locator('.next-step').getByRole('button', { name: this.saving || this.turns % 2 ? /grain$/ : /cards$/ }));
        return;
      case 'power': {
        const legal = page.locator('[data-legal]');
        if (await there(legal)) await press(legal.first());
        else await press(button(/^(Leave them|No levee)/));
        return;
      }
      case 'parley':
        await press(button(/^(Done talking|Everyone is done)/));
        await page.waitForTimeout(20);
        return;
      case 'commit': {
        for (let i = 0; i < 2; i++) {
          const card = page.locator('.hand-bar .hand-card').last();
          if (!(await there(card))) break;
          await press(card);
          await press(page.locator('.commit-rows .push').nth((this.turns * 3 + i * 4) % 10));
        }
        await press(button(/^Lock/));
        return;
      }
      case 'turnCard':
        await press(page.locator('.turn-card').first());
        return;
      case 'discard':
        while (await there(page.locator('.button.main[aria-disabled]'))) {
          await press(page.locator('.hand.discard .hand-card:not(.held)').first());
        }
        await press(button(/^Discard/));
        return;
      case 'rest':
        await press(button(/^(Begin flood|Count the final)/));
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
