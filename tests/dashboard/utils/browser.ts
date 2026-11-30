import type { Page } from 'playwright-core';

export async function waitText(page: Page, selector: string, expected: string): Promise<void> {
  await page.locator(selector).filter({ hasText: expected }).first().waitFor({ state: 'visible' });
}

export async function selectTab(page: Page, tab: string): Promise<void> {
  await page.locator('a[data-tab="' + tab + '"]').click();
  await page.locator('#view-' + tab).waitFor({ state: 'visible' });
}
