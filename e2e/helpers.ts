import { Page } from '@playwright/test';

// The screen underneath stays in the page, so look only at what is visible.
export const text = (page: Page, value: string | RegExp) =>
  page.getByText(value, { exact: true }).filter({ visible: true }).first();
export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name }).filter({ visible: true }).first();
export const field = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true }).filter({ visible: true }).first();
export const email = (page: Page) => page.frameLocator('iframe[title="Message body"]').last();

export async function openDemo(page: Page) {
  await page.goto('?demo');
  await text(page, 'Launch checklist for Thursday').waitFor();
}
