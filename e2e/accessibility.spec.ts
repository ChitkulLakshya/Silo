import { AxeBuilder } from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import { button, email, field, openDemo, text } from './helpers';

/** The email itself is the sender's work, so only Silo's own screens are checked. */
async function check(page: Page, screen: string) {
  await page.waitForTimeout(500); // let transitions end, since they change contrast
  // axe compares a button's label with its visible text, but it joins neighbouring texts without a
  // space ("Fernandes9:02") and counts decoration that is already hidden from screen readers.
  await page.evaluate(() => {
    for (const decoration of document.querySelectorAll<HTMLElement>('button [aria-hidden]')) {
      decoration.style.display = 'none';
    }
    for (const element of document.querySelectorAll('button[aria-label] div')) {
      if (element.children.length === 0) element.append(' ');
    }
  });
  const { violations } = await new AxeBuilder({ page }).exclude('iframe').analyze();
  const summary = violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html.slice(0, 200)).join('\n')}`);
  expect(summary, screen).toEqual([]);
}

test('every screen passes an accessibility check', async ({ page }) => {
  await page.goto('');
  await button(page, 'Try the demo').waitFor();
  await check(page, 'sign-in');

  await openDemo(page);
  await check(page, 'inbox');

  await button(page, /Signed contract attached/).click();
  await email(page).getByText('The signed copy').waitFor();
  await check(page, 'message');

  await button(page, 'Forward').click();
  await field(page, 'To').waitFor();
  await button(page, 'Send').click();
  await text(page, 'Add at least one recipient.').waitFor();
  await check(page, 'composer');
  await field(page, 'To').fill('ann@fernhill.example');

  await openDemo(page);
  await button(page, 'Go offline').click();
  await button(page, /Launch checklist/).click();
  await button(page, 'Archive').click();
  await button(page, 'Undo').waitFor();
  await check(page, 'offline, with undo');

  await button(page, 'Search').click();
  await field(page, 'Search all mail').fill('contract');
  await text(page, /Showing matches in saved mail/).waitFor();
  await check(page, 'search');
});
