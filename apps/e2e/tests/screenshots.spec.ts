import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { choose, expect, signInAs, test, type Account } from './fixtures';

// Captures the README screenshots: `npm run screenshots -w @booking-web/e2e`.

const OUT = fileURLToPath(new URL('../../../docs/screenshots/', import.meta.url));

interface Shot {
  name: string;
  account: Account | null;
  path: string;
  /** Brings the page into the state worth showing, with all its data loaded. */
  prepare: (page: Page) => Promise<void>;
  fullPage?: boolean;
}

const SHOTS: Shot[] = [
  {
    name: 'home',
    account: null,
    path: '/',
    prepare: (page) => expect(page.getByRole('heading', { name: 'Manicure' })).toBeVisible(),
  },
  {
    name: 'book',
    account: 'Customer',
    path: '/book?service=1&date=2026-12-16',
    prepare: async (page) => {
      await choose(page.getByRole('region', { name: 'Time' }).getByRole('radio').nth(2));
      await expect(page.getByRole('button', { name: 'Confirm and pay' })).toBeVisible();
    },
    fullPage: true,
  },
  {
    name: 'assistant',
    account: 'Customer',
    path: '/assistant',
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Haircut on Friday after 6pm with Anna' }).click();
      await expect(page.getByRole('heading', { name: 'Friday, 18 December 2026' })).toBeVisible();
    },
    fullPage: true,
  },
  {
    name: 'my-bookings',
    account: 'Customer',
    path: '/bookings',
    prepare: (page) => expect(page.getByRole('heading', { name: 'Upcoming' })).toBeVisible(),
  },
  {
    name: 'schedule',
    account: 'Staff',
    path: '/schedule',
    prepare: (page) => expect(page.getByText(/\d+ bookings this week/)).toBeVisible(),
  },
  {
    name: 'admin-staff',
    account: 'Admin',
    path: '/admin/staff',
    prepare: (page) => expect(page.getByRole('heading', { name: /^Olga Rusu/ })).toBeVisible(),
  },
];

for (const shot of SHOTS) {
  test(shot.name, async ({ page }) => {
    if (shot.account) await signInAs(page, shot.account);
    await page.goto(shot.path);
    await shot.prepare(page);
    await page.mouse.move(0, 0);
    // Full-page shots stitch from the top; a scrolled page would leave the sticky header mid-way.
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await page.screenshot({ path: `${OUT}${shot.name}.png`, fullPage: shot.fullPage ?? false });
  });
}
