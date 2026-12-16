import { test as base, expect, type Locator, type Page } from '@playwright/test';

/** Tuesday morning in the demo salon; the seed data is spread around this day. */
export const NOW = new Date('2026-12-15T09:00:00+02:00');

/**
 * Every test starts at the same moment with fresh demo data (a new browser context has empty
 * localStorage, so the demo backend seeds it on the first request).
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(NOW);
    await use(page);
  },
});

export { expect };

export type Account = 'Customer' | 'Staff' | 'Admin';

const NAMES: Record<Account, string> = {
  Customer: 'Demo Customer',
  Staff: 'Anna Novak',
  Admin: 'Demo Admin',
};

/** Signs in with one of the demo accounts offered on the sign-in page. */
export async function signInAs(page: Page, account: Account) {
  await page.goto('/login');
  await page.getByRole('button', { name: `Use ${account}` }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('banner').getByText(NAMES[account])).toBeVisible();
}

/**
 * Picks a radio. The booking wizard keeps its choices in the URL, and React Router applies
 * navigations in a transition, so the radio becomes checked a moment after the click.
 * `locator.check()` asserts right away and fails on a slow machine; this waits instead.
 */
export async function choose(radio: Locator) {
  await radio.click();
  await expect(radio).toBeChecked();
}
