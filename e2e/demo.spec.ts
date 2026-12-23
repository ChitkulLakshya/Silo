import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { button, email, field, openDemo, text } from './helpers';

test('works offline and catches up afterwards', async ({ page }) => {
  await openDemo(page);
  await button(page, /Signed contract attached/).click();
  await email(page).getByText('The signed copy is attached').waitFor();
  await button(page, 'Back').click();

  await button(page, 'Go offline').click();
  await expect(text(page, /You’re offline/)).toBeVisible();
  await button(page, /Signed contract attached/).click();
  await button(page, 'Reply').click();
  await field(page, 'Message').fill('Great news!');
  await button(page, 'Send').click();
  await button(page, 'Archive').click();
  await expect(text(page, 'Signed contract attached')).toBeHidden();
  await button(page, 'Outbox').click();
  await expect(text(page, 'Waiting to send')).toBeVisible();

  await button(page, 'Go online').click();
  await expect(button(page, 'Outbox')).toBeHidden();
  await button(page, 'Sent').click();
  await expect(text(page, 'Re: Signed contract attached')).toHaveCount(1);
});

test('takes back an archived and a deleted email', async ({ page }) => {
  await openDemo(page);
  for (const action of ['Archive', 'Move to trash']) {
    await button(page, /Launch checklist/).click();
    await button(page, action).click();
    await expect(text(page, 'Launch checklist for Thursday')).toBeHidden();
    await button(page, 'Undo').click();
    await expect(text(page, 'Launch checklist for Thursday')).toBeVisible();
  }
});

test('makes a phishing email harmless', async ({ page }) => {
  const outside: string[] = [];
  // Sees only what would reach the network. Request events also include what the browser itself blocked.
  await page.route(/^https?:\/\/(?!localhost)/, (route) => {
    outside.push(route.request().url());
    return route.abort();
  });
  await openDemo(page);
  await button(page, /URGENT/).click();
  await expect(email(page).getByText('Verify your password now')).toBeVisible();
  await expect(text(page, 'helpdesk@fernhill-login.example')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(email(page).getByText('This script ran.')).toHaveCount(0);
  expect(outside).toEqual([]);
});

test('opens an attachment and shows an embedded picture', async ({ page }) => {
  await openDemo(page);
  await button(page, /Signed contract attached/).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, /Open Brightwater contract/).click(),
  ]);
  expect(download.suggestedFilename()).toBe('Brightwater contract.pdf');
  expect((await readFile(await download.path())).toString()).toMatch(/^%PDF-1\.4[\s\S]*%%EOF$/);
  await button(page, 'Back').click();

  await button(page, /Design review/).click();
  const chart = email(page).getByAltText(/Bar chart/);
  // The email is drawn again once the picture has downloaded, which can interrupt a check.
  await expect(async () => {
    expect(await chart.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  }).toPass({ timeout: 8000 });
});

test('scrolls through the whole inbox', async ({ page }) => {
  await openDemo(page);
  const list = text(page, 'Launch checklist for Thursday');
  const box = (await list.boundingBox())!;
  await page.mouse.move(box.x, box.y + 200);
  await expect(async () => {
    await page.mouse.wheel(0, 1500);
    await expect(text(page, 'main #447 passed')).toBeVisible({ timeout: 200 });
  }).toPass({ timeout: 20_000 });
});

test('survives a reload on a message, and leaves for good', async ({ page }) => {
  await openDemo(page);
  await button(page, /Launch checklist/).click();
  await email(page).getByText('Rollback plan', { exact: true }).waitFor();
  await page.reload();
  await expect(email(page).getByText('Rollback plan', { exact: true })).toBeVisible();
  await button(page, 'Back').click();
  await button(page, /Leave demo/).click();
  await expect(button(page, 'Try the demo')).toBeVisible();
  await page.goto('');
  await expect(button(page, 'Try the demo')).toBeVisible();
});

test('receives new mail by itself, and searches', async ({ page }) => {
  await openDemo(page);
  await expect(text(page, 'This one just arrived')).toBeVisible({ timeout: 20_000 });
  await button(page, 'Search').click();
  await field(page, 'Search all mail').fill('invoice');
  await expect(text(page, /Invoice for Friday/)).toBeVisible();
  await expect(text(page, 'This one just arrived')).toBeHidden();
});
