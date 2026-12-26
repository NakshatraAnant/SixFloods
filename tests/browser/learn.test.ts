import { RULES } from '@game/data';
import { expect, type Page, test } from '@playwright/test';
import { expectSound } from './check.ts';
import { chooseSpeed, watchForErrors } from './table.ts';

const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).click();
const tap = (page: Page, district: string) => page.locator(`[data-district][aria-label^="${district}"]`).click();
const works = (page: Page, action: string) => page.locator('.action', { hasText: action }).click();
const confirm = (page: Page) => page.locator('.confirm-bar .button.main').click();
const card = (page: Page, strength: number) => page.getByRole('button', { name: `Card of strength ${strength}` }).click();
const teacher = (page: Page) => page.locator('.teacher');

/** Takes every lesson as a careful visitor would, with a few mistakes on the way. */
async function takeTheLessons(page: Page, at: (step: string) => Promise<void> = async () => {}): Promise<void> {
  await at('start');
  await press(page, 'Let the river run');
  await expect(teacher(page)).toContainText('Tap your steading that is beside it.');
  await tap(page, 'Upper Weir');
  await expect(teacher(page)).toContainText('The river runs right through Upper Weir');
  await tap(page, 'Hollow Kiln');
  await expect(teacher(page)).toContainText(`Hollow Kiln took ${RULES.besideGrain} grain`);
  await press(page, 'Next');
  await expect(teacher(page)).toContainText('Tap your steading that is under it.');
  await tap(page, 'Upper Weir');
  await expect(teacher(page)).toContainText('The flood took that steading');
  await press(page, 'Put everything back');

  await press(page, 'Begin the first flood');
  await at('settle');
  await works(page, 'Settle');
  await tap(page, 'Heron Stair');
  await at('confirm');
  await confirm(page);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Commit one card');
  await card(page, 2);
  await page.locator('.push.east').first().click();
  await expect(page.locator('.hand-bar .prompt')).toContainText('For this lesson, take your 4');
  await card(page, 4);
  await page.locator('.push.east').first().click();
  await at('commit');
  await press(page, 'Lock 1 card');

  await press(page, 'Turn over tier I');
  await expect(teacher(page)).toContainText('East is stronger, so the river runs beside Upper Weir, not over it.');
  await at('river');
  await press(page, 'Turn over tier II');
  await press(page, 'Let it run to the sea');
  await press(page, 'It comes back');
  await expect(teacher(page)).toContainText('Winners pay');
  await press(page, 'Bring in the Harvest');
  await press(page, 'Begin the second flood');

  await works(page, 'Raise');
  await tap(page, 'Upper Weir');
  await confirm(page);
  await card(page, 3);
  await page.locator('.push.west').first().click();
  await press(page, 'Lock 1 card');
  await press(page, 'Turn over tier I');
  await expect(teacher(page)).toContainText(`Your 3 beats the old bed's ${RULES.oldBedStrength}`);
  await press(page, 'Let it run to the sea');
  await expect(teacher(page)).toContainText(`Your stilthouse scored ${RULES.stilthousePoints} points`);
  await press(page, 'Begin the third flood');

  await press(page, 'Next');
  await works(page, 'Embank');
  await tap(page, 'Hollow Kiln');
  await confirm(page);
  await press(page, 'Lock no cards');
  await press(page, 'Turn over the cards');
  await expect(teacher(page)).toContainText('Hollow Kiln stays dry');
  await press(page, 'Let it run to the sea');
  await at('harvest');
  await press(page, 'Finish');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Now you can play');
  await at('finished');
}

test('a visitor completes the tutorial', async ({ page }) => {
  const errors = watchForErrors(page);
  await chooseSpeed(page, 'instant');
  await page.goto('/');
  await page.getByRole('link', { name: 'Learn', exact: true }).click();
  await takeTheLessons(page);
  await press(page, 'Play First Flood');
  await expect(page.getByRole('heading', { name: 'New game' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the lessons can be left, taken up again and skipped', async ({ page }) => {
  await chooseSpeed(page, 'instant');
  await page.goto('/learn');
  for (let i = 0; i < 3; i++) await press(page, 'Skip this lesson');
  await expect(page.locator('.flood-count')).toHaveText('Lesson 4 of 9');
  await card(page, 4);
  await page.locator('.push.east').first().click();
  await expect(teacher(page)).toContainText('Lock it in');

  // A refresh returns to the same step, with the card still in its place.
  await page.reload();
  await expect(teacher(page)).toContainText('Lock it in');
  await expect(page.locator('.slot-card')).toHaveCount(1);

  await press(page, 'Menu');
  await press(page, 'Leave the lessons');
  await page.goto('/play');
  await expect(page.locator('.new-game')).toContainText('You stopped in lesson 4.');
  await page.getByRole('link', { name: 'Carry on with the lessons' }).click();
  await expect(teacher(page)).toContainText('Lock it in');

  // Any lesson can be chosen, and starts as if the ones before it had been done.
  await press(page, 'Menu');
  await page.getByRole('button', { name: /The old bed/ }).click();
  await expect(teacher(page)).toContainText('water likes its old bed');
  await press(page, 'Skip this lesson');
  await press(page, 'Skip this lesson');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Now you can play');
  await page.goto('/play');
  await expect(page.locator('.new-game')).toContainText('New here?');
});

for (const width of [360, 820, 1440]) {
  test(`the lessons are sound at ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 500 ? 740 : 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await chooseSpeed(page, 'instant');
    await page.goto('/learn');
    await takeTheLessons(page, (step) => expectSound(page, step));
  });
}
