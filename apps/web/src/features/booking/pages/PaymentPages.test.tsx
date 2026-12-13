import { act, screen } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import {
  api,
  bookingFixture,
  customer,
  mockBookings,
  seedBooking,
  signInAs,
} from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { BookingQuery } from '../api';

const redirectTo = vi.hoisted(() => vi.fn(() => true));
vi.mock('../../../lib/navigation', () => ({ redirectTo }));

describe('payment pages', () => {
  it('waits on the success page until the payment is confirmed', async () => {
    signInAs(customer);
    let calls = 0;
    server.use(
      api.query(BookingQuery, () => {
        calls += 1;
        const booking =
          calls === 1
            ? bookingFixture()
            : bookingFixture({ status: 'CONFIRMED', paymentDeadline: null });
        return HttpResponse.json({ data: { booking } });
      }),
    );
    renderApp('/payment/success?booking=7');

    expect(
      await screen.findByRole('heading', { name: 'Confirming your payment…' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: "You're booked!" }, { timeout: 4000 }),
    ).toBeInTheDocument();
  });

  it('offers to pay again after a cancelled checkout', async () => {
    signInAs(customer);
    seedBooking();
    renderApp('/payment/cancelled?booking=7');

    expect(await screen.findByRole('heading', { name: 'Payment cancelled' })).toBeInTheDocument();
    expect(
      screen.getByText(/No money was taken\. Your time is held until 08:15\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pay now' })).toHaveAttribute(
      'href',
      '/bookings/7/pay',
    );
  });

  it('explains a booking that was cancelled before it was paid', async () => {
    signInAs(customer);
    seedBooking({ status: 'CANCELLED', paymentDeadline: null });
    renderApp('/bookings/7/pay');

    expect(
      await screen.findByRole('heading', { name: 'This booking was cancelled' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Book again' })).toHaveAttribute(
      'href',
      '/book?service=1',
    );
  });

  it('sends a paid booking from the payment page to the success page', async () => {
    signInAs(customer);
    seedBooking({ status: 'CONFIRMED', paymentDeadline: null });
    const { router } = renderApp('/bookings/7/pay');

    expect(await screen.findByRole('heading', { name: "You're booked!" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/payment/success');
  });

  it('shows the error when the hold expired before paying', async () => {
    signInAs(customer);
    seedBooking();
    const { user } = renderApp('/bookings/7/pay');
    await screen.findByRole('heading', { name: 'Pay for your booking' });
    mockBookings.byId.set('7', bookingFixture({ status: 'CANCELLED', paymentDeadline: null }));

    await user.click(screen.getByRole('button', { name: 'Pay €30.00' }));

    expect(
      await screen.findByRole('heading', { name: 'This booking was cancelled' }),
    ).toBeInTheDocument();
  });

  it('handles unknown bookings and a missing booking id', async () => {
    signInAs(customer);
    renderApp('/bookings/99/pay');
    expect(await screen.findByRole('heading', { name: 'Booking not found' })).toBeInTheDocument();
  });

  it('asks for a booking when the result page has no id', async () => {
    signInAs(customer);
    renderApp('/payment/success');
    expect(await screen.findByRole('heading', { name: 'No booking selected' })).toBeInTheDocument();
  });

  it('requires a customer session', async () => {
    const { router } = renderApp('/bookings/7/pay');
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('re-enables the pay button when the browser restores the page from its cache', async () => {
    signInAs(customer);
    seedBooking();
    mockBookings.provider = 'STRIPE';
    const { user } = renderApp('/bookings/7/pay');

    await user.click(await screen.findByRole('button', { name: 'Pay €30.00' }));
    expect(await screen.findByRole('button', { name: 'Opening the payment page…' })).toBeDisabled();
    expect(redirectTo).toHaveBeenCalledWith('https://checkout.stripe.test/c/pay/cs_1');

    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });

    expect(screen.getByRole('button', { name: 'Pay €30.00' })).toBeEnabled();
  });
});
