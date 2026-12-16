import { choose, expect, signInAs, test } from './fixtures';

test('a customer books a haircut, pays and finds it in My bookings', async ({ page }) => {
  await signInAs(page, 'Customer');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Book', exact: true })
    .click();

  await choose(page.getByRole('radio', { name: /^Haircut/ }));
  await choose(page.getByRole('radio', { name: 'Any specialist' }));
  await choose(page.getByRole('radio', { name: 'Wed 16 Dec' }));
  await choose(page.getByRole('region', { name: 'Time' }).getByRole('radio').first());

  const summary = page.getByRole('complementary', { name: 'Your booking' });
  await expect(summary.getByText(/^Wed 16 Dec 2026, \d\d:\d\d–\d\d:\d\d$/)).toBeVisible();
  const when = await summary.getByText(/^Wed 16 Dec 2026/).innerText();
  await summary.getByRole('button', { name: 'Confirm and pay' }).click();

  await expect(page.getByRole('heading', { name: 'Pay for your booking' })).toBeVisible();
  await page.getByRole('button', { name: 'Pay €30.00' }).click();
  await page
    .getByRole('region', { name: 'Demo checkout' })
    .getByRole('button', { name: 'Pay €30.00' })
    .click();
  await expect(page.getByRole('heading', { name: "You're booked!" })).toBeVisible();

  await page.getByRole('link', { name: 'My bookings' }).first().click();
  const upcoming = page.getByRole('region', { name: 'Upcoming' });
  const booking = upcoming.getByRole('article').filter({ hasText: 'Haircut' });
  await expect(booking).toContainText(when);
  await expect(booking).toContainText('Confirmed');
});

test('the smart assistant suggests times and books one in a click', async ({ page }) => {
  await signInAs(page, 'Customer');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Assistant' })
    .click();

  await page.getByRole('button', { name: 'Haircut on Friday after 6pm with Anna' }).click();
  await expect(page.getByRole('heading', { name: 'Suggestions' })).toBeVisible();
  await expect(
    page.getByText('Here are the first free slots that match your request.'),
  ).toBeVisible();

  const slot = page.getByRole('button', {
    name: /^18:\d\d–\d\d:\d\d, Anna Novak, book Haircut on Friday/,
  });
  await slot.first().click();

  await expect(page.getByRole('heading', { name: 'Pay for your booking' })).toBeVisible();
  await expect(page.getByText('Fri 18 Dec 2026, 18:00–18:45')).toBeVisible();
});

test('an admin adds a service that shows up in the public catalog', async ({ page }) => {
  await signInAs(page, 'Admin');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Admin' }).click();
  await page.getByRole('link', { name: 'New service' }).click();

  await page.getByLabel('Name').fill('Scalp massage');
  await page.getByLabel('Duration (minutes)').fill('25');
  await page.getByLabel('Price').fill('19');
  await page.getByRole('button', { name: 'Create service' }).click();

  await expect(page.getByText('Scalp massage created.')).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Scalp massage/ })).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Services' })
    .click();
  await expect(page.getByRole('heading', { name: 'Scalp massage' })).toBeVisible();
});
