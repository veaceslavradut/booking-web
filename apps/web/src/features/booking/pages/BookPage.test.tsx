import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { admin, customer, mockBookings, mockCalendar, signInAs } from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';

const redirectTo = vi.hoisted(() => vi.fn(() => true));
vi.mock('../../../lib/navigation', () => ({ redirectTo }));

const summary = () => screen.getByRole('complementary', { name: 'Your booking' });

async function pickSlot(user: ReturnType<typeof renderApp>['user'], day: string, time: string) {
  await user.click(await screen.findByRole('radio', { name: day }));
  await user.click(await screen.findByRole('radio', { name: time }));
}

describe('booking flow', () => {
  beforeEach(() => {
    // Only Date is faked, so MSW and user-event keep their real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-13T08:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    redirectTo.mockClear();
  });

  it('books a slot and pays with the demo provider', async () => {
    signInAs(customer);
    const { user, router } = renderApp('/book?service=1');

    expect(await screen.findByRole('radio', { name: /Haircut/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Any specialist' })).toBeChecked();
    await pickSlot(user, 'Mon 14 Dec', '12:00');

    expect(within(summary()).getByText('Mark Ellis')).toBeInTheDocument();
    expect(within(summary()).getByText('Mon 14 Dec 2026, 12:00–12:45')).toBeInTheDocument();
    expect(within(summary()).getByText('€30.00')).toBeInTheDocument();
    await user.click(within(summary()).getByRole('button', { name: 'Confirm and pay' }));

    expect(
      await screen.findByRole('heading', { name: 'Pay for your booking' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/bookings/7/pay');
    expect(screen.getByText('We hold this time for you until 08:15.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pay €30.00' }));

    const checkout = await screen.findByRole('region', { name: 'Demo checkout' });
    await user.click(within(checkout).getByRole('button', { name: 'Pay €30.00' }));

    expect(await screen.findByRole('heading', { name: "You're booked!" })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?booking=7');
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
  });

  it('keeps the choices in the URL and offers only staff who provide the service', async () => {
    const { user, router } = renderApp('/book');

    expect(await screen.findByText('Start by choosing a service.')).toBeInTheDocument();
    await user.click(await screen.findByRole('radio', { name: /Hair coloring/ }));

    const specialists = await screen.findByRole('group', { name: '2. Specialist' });
    expect(
      within(specialists)
        .getAllByRole('radio')
        .map((radio) => radio.closest('label')?.textContent),
    ).toEqual(['Any specialist', 'Anna Novak']);
    await user.click(within(specialists).getByRole('radio', { name: 'Anna Novak' }));
    await user.click(screen.getByRole('radio', { name: 'Tue 15 Dec' }));

    expect(router.state.location.search).toBe('?service=3&staff=1&date=2026-12-15');
    expect(await screen.findByRole('radio', { name: '18:00' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: '12:00' })).not.toBeInTheDocument();
  });

  it('refreshes the free times when the slot was just taken', async () => {
    signInAs(customer);
    const { user } = renderApp('/book?service=1&date=2026-12-14');
    await user.click(await screen.findByRole('radio', { name: '09:00' }));
    mockBookings.taken.add('2026-12-14T09:00:00Z');

    await user.click(screen.getByRole('button', { name: 'Confirm and pay' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This slot has just been booked by someone else. The list of free times has been refreshed.',
    );
    await waitFor(() => {
      expect(screen.queryByRole('radio', { name: '09:00' })).not.toBeInTheDocument();
    });
    expect(screen.getByText('Pick a free time to see the summary.')).toBeInTheDocument();
  });

  it('asks guests to sign in and brings them back to their choices', async () => {
    const { user, router } = renderApp('/book?service=1&date=2026-12-14');
    await user.click(await screen.findByRole('radio', { name: '18:00' }));

    await user.click(within(summary()).getByRole('link', { name: 'Sign in to book' }));
    await user.type(await screen.findByLabelText('Email'), 'customer@booking.local');
    await user.type(screen.getByLabelText('Password'), 'Customer123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/book');
    });
    expect(router.state.location.search).toBe('?service=1&date=2026-12-14');
  });

  it('tells staff and admins that only customers can book', async () => {
    signInAs(admin);
    const { user } = renderApp('/book?service=1&date=2026-12-14');
    await user.click(await screen.findByRole('radio', { name: '09:00' }));

    expect(
      within(summary()).getByText('Bookings are made from customer accounts.'),
    ).toBeInTheDocument();
    expect(within(summary()).queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows an empty state for a day without free times', async () => {
    mockBookings.taken.add('2026-12-14T09:00:00Z');
    mockBookings.taken.add('2026-12-14T12:00:00Z');
    mockBookings.taken.add('2026-12-14T18:00:00Z');
    renderApp('/book?service=1&date=2026-12-14');

    expect(
      await screen.findByRole('heading', { name: 'No free times on this day' }),
    ).toBeInTheDocument();
  });

  it('ignores a date in the past and falls back to today', async () => {
    const { user } = renderApp('/book?service=1&date=2026-01-01');

    expect(await screen.findByRole('radio', { name: 'Sun 13 Dec' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Mon 14 Dec' }));
    expect(screen.getByRole('radio', { name: 'Mon 14 Dec' })).toBeChecked();
  });

  it("starts the date picker at the salon's today, not the browser's", async () => {
    // 08:00 UTC on 13 Dec is already 14 Dec in a zone far east of UTC.
    mockCalendar.timeZone = 'Pacific/Kiritimati';
    mockCalendar.today = '2026-12-14';
    renderApp('/book?service=1&date=2026-12-13');

    expect(await screen.findByRole('radio', { name: 'Mon 14 Dec' })).toBeChecked();
    expect(screen.queryByRole('radio', { name: 'Sun 13 Dec' })).not.toBeInTheDocument();
    expect(
      screen.getByText(/Days follow the salon's calendar \(Pacific\/Kiritimati\)/),
    ).toBeInTheDocument();
  });

  it('ignores a specialist who does not provide the service', async () => {
    const { user } = renderApp('/book?service=3&staff=2&date=2026-12-14');

    expect(await screen.findByRole('radio', { name: 'Any specialist' })).toBeChecked();
    expect(await screen.findByRole('radio', { name: '09:00' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Anna Novak' }));
    expect(screen.getByRole('radio', { name: 'Anna Novak' })).toBeChecked();
  });

  it('clears the conflict message when the customer changes a choice', async () => {
    signInAs(customer);
    const { user } = renderApp('/book?service=1&date=2026-12-14');
    await user.click(await screen.findByRole('radio', { name: '09:00' }));
    mockBookings.taken.add('2026-12-14T09:00:00Z');
    await user.click(screen.getByRole('button', { name: 'Confirm and pay' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your booking' })).toHaveFocus();

    await user.click(screen.getByRole('radio', { name: 'Tue 15 Dec' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sends the customer to Stripe Checkout when Stripe is configured', async () => {
    mockBookings.provider = 'STRIPE';
    signInAs(customer);
    const { user } = renderApp('/book?service=1&date=2026-12-14');
    await user.click(await screen.findByRole('radio', { name: '09:00' }));
    await user.click(screen.getByRole('button', { name: 'Confirm and pay' }));

    await user.click(await screen.findByRole('button', { name: 'Pay €30.00' }));

    await waitFor(() => {
      expect(redirectTo).toHaveBeenCalledWith('https://checkout.stripe.test/c/pay/cs_1');
    });
    expect(screen.getByRole('button', { name: 'Opening the payment page…' })).toBeDisabled();
  });
});
