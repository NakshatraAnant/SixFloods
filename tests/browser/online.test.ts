import { type Browser, type BrowserContext, expect, type Page, test, type WebSocket } from '@playwright/test';
import { chooseSpeed, expectNoSidewaysScroll, Hand, picture, watchForErrors } from './table.ts';

/** One person with a browser of their own. */
class Person {
  hand: Hand;

  private constructor(
    readonly name: string,
    readonly context: BrowserContext,
    public page: Page,
    readonly errors: string[],
  ) {
    this.hand = new Hand(page);
  }

  static async sitDown(browser: Browser, name: string, width: number, height: number): Promise<Person> {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await chooseSpeed(page, 'instant');
    return new Person(name, context, page, watchForErrors(page));
  }

  /** Opens the room again in a new tab, as after a lost connection. */
  async comeBack(address: string): Promise<void> {
    this.page = await this.context.newPage();
    await chooseSpeed(this.page, 'instant');
    this.errors.push(...watchForErrors(this.page));
    this.hand = new Hand(this.page);
    await this.page.goto(address);
  }

  player(name: string) {
    return this.page.locator('.player').filter({ hasText: name });
  }

  /** How much grain this screen shows for a player. */
  async grain(name: string): Promise<number> {
    return Number(await this.player(name).locator('.stock').first().innerText());
  }

  /** Everything the log says, oldest line first. */
  async log(): Promise<string> {
    const fold = this.page.locator('details.log:not(.folded-talk)');
    if (!(await fold.evaluate((e) => (e as HTMLDetailsElement).open))) await fold.locator('summary').click();
    return (await fold.locator('.log-lines li').allInnerTexts()).join('\n');
  }

  async commit(tier: string, side: 'West' | 'East'): Promise<void> {
    await this.page.locator('.hand-bar .hand-card').first().click();
    await this.page.getByRole('button', { name: `${tier} ${side}` }).click();
    await this.page.getByRole('button', { name: 'Lock 1 card' }).click();
  }
}

/** People leave when their test is over, so that nobody sits at a table while the next test runs. */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test('four people finish an online game with a trade, a pledge kept, a pledge broken and a lost connection', async ({ browser }) => {
  const asha = await Person.sitDown(browser, 'Asha', 1440, 900);
  const ben = await Person.sitDown(browser, 'Ben', 390, 844);
  const cleo = await Person.sitDown(browser, 'Cleo', 820, 1100);
  const dev = await Person.sitDown(browser, 'Dev', 1280, 800);
  const everyone = [asha, ben, cleo, dev];
  const everyoneUntil = (stop: string) => Promise.all(everyone.map((person) => person.hand.playUntil((offer) => offer === stop)));

  // Asha opens a room. Ben types the code. The others follow the link.
  await asha.page.goto('/online');
  await asha.page.getByLabel('Your name').fill('Asha');
  await asha.page.getByRole('button', { name: 'Open a new room' }).click();
  const code = await asha.page.locator('.room-code').innerText();
  expect(code).toMatch(/^[A-Z0-9]{6}$/);
  const address = `/room/${code}`;
  await ben.page.goto('/online');
  await ben.page.getByLabel('Your name').fill('Ben');
  await ben.page.getByLabel('Room code').fill(` ${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`);
  await ben.page.getByRole('button', { name: 'Join the room' }).click();
  for (const person of [cleo, dev]) {
    await person.page.goto(address);
    await person.page.getByLabel('Your name').fill(person.name);
    await person.page.getByRole('button', { name: 'Join the room' }).click();
  }
  for (const person of everyone) await expect(person.page.locator('.member')).toHaveCount(4);

  await asha.page.getByRole('radio', { name: 'Full game' }).check();
  await asha.page.getByRole('button', { name: 'Fewer players' }).click();
  await expect(ben.page.getByText('Full game, six floods')).toBeVisible();
  for (const person of everyone) await expectNoSidewaysScroll(person.page);
  await asha.page.getByRole('button', { name: 'Begin the game' }).click();

  // Everyone saves grain in the first flood, so that there is something to trade.
  for (const person of everyone) person.hand.saving = true;
  await everyoneUntil('parley');
  for (const person of everyone) {
    person.hand.saving = false;
    await expect(person.page.getByRole('heading', { name: 'Parley' })).toBeVisible();
  }

  // Tags in a message are only letters. A private word reaches one person.
  await ben.page.getByLabel('Message to everyone').fill('<img src=x onerror="document.title=1"> hello');
  await ben.page.getByRole('button', { name: 'Send' }).click();
  await expect(asha.page.locator('.talk')).toContainText('Ben: <img src=x onerror="document.title=1"> hello');
  await expect(asha.page.locator('.talk img')).toHaveCount(0);
  await cleo.page.locator('.talk select').selectOption('Dev alone');
  await cleo.page.getByLabel('Message to Dev alone').fill('You can trust me.');
  await cleo.page.getByRole('button', { name: 'Send' }).click();
  await expect(dev.page.locator('.talk')).toContainText('Cleo to you alone: You can trust me.');
  await dev.page.getByLabel('Message to everyone').fill('Good luck, all.');
  await dev.page.getByRole('button', { name: 'Send' }).click();
  await expect(asha.page.locator('.talk')).toContainText('Good luck, all.');
  await expect(asha.page.locator('.talk')).not.toContainText('trust me');

  // A trade: two grain from Asha for one from Ben.
  const before = [await asha.grain('You'), await asha.grain('Ben')] as const;
  const deal = asha.page.getByRole('region', { name: 'Make a deal' });
  await deal.getByRole('button', { name: 'Ben' }).click();
  await deal.getByRole('button', { name: 'More grain, You give' }).click();
  await deal.getByRole('button', { name: 'More grain, You give' }).click();
  await deal.getByRole('button', { name: 'More grain, You ask for' }).click();
  await deal.getByRole('button', { name: 'Offer this to Ben' }).click();
  const offer = ben.page.getByRole('region', { name: 'Offer from Asha' });
  await expect(offer).toContainText('Asha offers you 2 grain. In return, Asha asks for 1 grain.');
  await expect(ben.page.getByRole('button', { name: 'Done talking' })).toContainText("Answer Asha's offer first.");
  await offer.getByRole('button', { name: 'Accept' }).click();
  await expect(offer).toHaveCount(0);
  await expect.poll(() => asha.grain('You')).toBe(before[0] - 1);
  expect(await asha.grain('Ben')).toBe(before[1] + 1);

  // Two pledges, each confirmed. Ben means it. Cleo does not.
  const pledge = async (from: Person, to: string, tier: string, side: string) => {
    const form = from.page.getByRole('region', { name: 'Make a deal' });
    await form.getByRole('button', { name: to, exact: true }).click();
    const give = form.getByRole('group', { name: 'You give', exact: true });
    await give.getByRole('checkbox', { name: 'A pledge' }).check();
    await give.getByRole('radio', { name: tier, exact: true }).check();
    await give.getByRole('radio', { name: side }).check();
    await form.getByRole('button', { name: `Pledge to ${to}` }).click();
    const dialog = from.page.getByRole('dialog');
    await expect(dialog).toContainText(`${to} keeps the seal`);
    await dialog.getByRole('button', { name: 'Give the seal' }).click();
    await expect(from.page.getByRole('list', { name: 'Pledges this flood' })).toContainText(`You have pledged to ${to}`);
  };
  await pledge(ben, 'Asha', 'I', 'West');
  await pledge(cleo, 'Dev', 'II', 'East');

  await everyoneUntil('commit');
  await ben.commit('tier I', 'West');
  await cleo.commit('tier II', 'West');
  await everyoneUntil('rest');
  const story = await asha.log();
  expect(story).toContain('Ben keeps the pledge to you in tier I. The seal comes back.');
  expect(story).toContain('Cleo breaks the pledge to Dev: the card in tier II pointed west, not east. Dev keeps the seal.');

  // Dev's connection is lost in the middle of the next flood, while others play on. The seat and the table are kept.
  await everyoneUntil('commit');
  const seen = await picture(dev.page);
  await dev.page.close();
  await expect(asha.player('Dev')).toContainText('Away');
  await asha.page.getByRole('button', { name: /^Lock/ }).click();
  await dev.comeBack(address);
  await expect(dev.page.getByRole('heading', { name: 'Commit your cards' })).toBeVisible();
  await expect(asha.player('Dev')).not.toContainText('Away');
  const now = await picture(dev.page);
  expect({ ...now, players: null, log: null }).toEqual({ ...seen, players: null, log: null });
  expect(now.log.slice(-seen.log.length)).toEqual(seen.log);

  // On to the end. All four see the same result, and the broken pledge still pays.
  await everyoneUntil('finished');
  const results = await Promise.all(
    everyone.map((person) =>
      person.page
        .locator('.score-table')
        .evaluate((table) =>
          [...table.querySelectorAll('tr')].map((row) => [...row.children].map((cell) => cell.textContent).join('|')).join('\n'),
        ),
    ),
  );
  expect(new Set(results.map((text) => text.replace(/\bYou\b/g, ''))).size).toBe(1);
  const seals = asha.page.locator('.score-table tr').filter({ hasText: 'Rival seals' }).locator('td');
  expect((await seals.allInnerTexts()).sort()).toEqual(['0', '0', '0', '3']);
  for (const person of everyone) {
    await expectNoSidewaysScroll(person.page);
    expect(person.errors, person.name).toEqual([]);
  }

  // The host sets up another game. The others may read the scores first, then join.
  await asha.page.getByRole('button', { name: 'Play again with the same people' }).click();
  for (const guest of [ben, cleo, dev]) await guest.page.getByRole('button', { name: 'Join them' }).click();
  for (const person of everyone) await expect(person.page.getByRole('heading', { name: `Room ${code}` })).toBeVisible();
});

test('a page that is left ends its own connection, and takes its seat again when it comes back', async ({ browser }) => {
  const asha = await Person.sitDown(browser, 'Asha', 1280, 800);
  const ben = await Person.sitDown(browser, 'Ben', 390, 844);
  const lines: WebSocket[] = [];
  ben.page.on('websocket', (line) => lines.push(line));
  await asha.page.goto('/online');
  await asha.page.getByLabel('Your name').fill('Asha');
  await asha.page.getByRole('button', { name: 'Open a new room' }).click();
  await ben.page.goto(`/room/${await asha.page.locator('.room-code').innerText()}`);
  await ben.page.getByLabel('Your name').fill('Ben');
  await ben.page.getByRole('button', { name: 'Join the room' }).click();
  await expect(asha.page.locator('.member')).toHaveCount(2);
  expect(lines.length).toBe(1);

  // A browser would end the connection too, but on a busy computer only seconds later, and the others would wait in the dark.
  await ben.page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  await expect.poll(() => lines[0]!.isClosed()).toBe(true);

  // The Back button can bring a page back just as it was. It connects by itself, and hears what the host changes.
  await expect.poll(() => lines.length).toBe(2);
  await expect(asha.page.locator('.member.away')).toHaveCount(0);
  await asha.page.getByRole('radio', { name: 'Full game' }).check();
  await expect(ben.page.getByText('Full game, six floods')).toBeVisible();
  await expect(asha.page.locator('.member')).toHaveCount(2);
  expect([...asha.errors, ...ben.errors]).toEqual([]);
});
