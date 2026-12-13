import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpResponse } from 'msw';
import {
  api,
  bookingFixture,
  customer,
  graphqlError,
  seedBooking,
  signInAs,
} from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { CancelBookingMutation, MyBookingsQuery } from '../api';

const section = (name: string) => screen.getByRole('region', { name });

function seedHistory() {
  seedBooking({ id: '7', status: 'PENDING_PAYMENT' });
  seedBooking({
    id: '8',
    status: 'CONFIRMED',
    start: '2026-12-16T12:00:00Z',
    end: '2026-12-16T12:45:00Z',
    paymentDeadline: null,
    staff: { id: '2', fullName: 'Mark Ellis' },
  });
  seedBooking({
    id: '5',
    status: 'COMPLETED',
    start: '2026-12-01T09:00:00Z',
    end: '2026-12-01T09:45:00Z',
    paymentDeadline: null,
  });
}

describe('MyBookingsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-13T08:00:00Z'));
    signInAs(customer);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lists upcoming and past bookings with their status and actions', async () => {
    seedHistory();
    renderApp('/bookings');

    await screen.findByRole('heading', { name: 'Upcoming' });
    const upcoming = within(section('Upcoming')).getAllByRole('article');
    expect(upcoming.map((card) => within(card).getByRole('heading').textContent)).toEqual([
      'Haircut',
      'Haircut',
    ]);
    expect(within(upcoming[0] ?? document.body).getByText('Awaiting payment')).toBeInTheDocument();
    expect(
      within(upcoming[0] ?? document.body).getByRole('link', { name: 'Pay now' }),
    ).toHaveAttribute('href', '/bookings/7/pay');
    expect(within(upcoming[1] ?? document.body).getByText('Confirmed')).toBeInTheDocument();
    expect(
      within(upcoming[1] ?? document.body).getByText(/with Mark Ellis · €30\.00/),
    ).toBeInTheDocument();

    const past = within(section('Past and cancelled')).getByRole('article');
    expect(within(past).getByText('Completed')).toBeInTheDocument();
    expect(within(past).queryByRole('button')).not.toBeInTheDocument();
  });

  it('cancels a paid booking after confirmation and promises a refund', async () => {
    seedHistory();
    const { user } = renderApp('/bookings');

    await user.click(
      await screen.findByRole('button', { name: 'Cancel Haircut on Wed 16 Dec 2026, 12:00' }),
    );
    const dialog = await screen.findByRole('alertdialog', { name: 'Cancel this booking?' });
    expect(dialog).toHaveTextContent('Haircut with Mark Ellis on Wed 16 Dec 2026, 12:00.');
    expect(dialog).toHaveTextContent('You will get a full refund of €30.00.');

    await user.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));

    expect(
      await screen.findByText('Booking cancelled. €30.00 will be refunded.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(within(section('Past and cancelled')).getByText('Cancelled')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { level: 1, name: 'My bookings' })).toHaveFocus();
    expect(within(section('Upcoming')).getAllByRole('article')).toHaveLength(1);
  });

  it('keeps the booking when the customer changes their mind', async () => {
    seedHistory();
    const { user } = renderApp('/bookings');
    const trigger = await screen.findByRole('button', {
      name: 'Cancel Haircut on Mon 14 Dec 2026, 09:00',
    });

    await user.click(trigger);
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'The time will be released for other customers.',
    );
    await user.click(screen.getByRole('button', { name: 'Keep booking' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    await screen.findByRole('alertdialog');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(within(section('Upcoming')).getAllByRole('article')).toHaveLength(2);
  });

  it('shows the reason when booking-api refuses to cancel', async () => {
    seedHistory();
    const { user } = renderApp('/bookings');
    await user.click(
      await screen.findByRole('button', { name: 'Cancel Haircut on Mon 14 Dec 2026, 09:00' }),
    );
    // The appointment started while the dialog was open.
    vi.setSystemTime(new Date('2026-12-14T09:05:00Z'));

    await user.click(screen.getByRole('button', { name: 'Cancel booking' }));

    expect(
      await screen.findByText('The booking has already started and cannot be cancelled'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'My bookings' })).toHaveFocus();
  });

  it('cannot be dismissed while the cancellation is in flight', async () => {
    seedHistory();
    let release: () => void = () => undefined;
    server.use(
      api.mutation(CancelBookingMutation, async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return HttpResponse.json({
          data: {
            cancelBooking: bookingFixture({ status: 'CANCELLED', paymentDeadline: null }),
          },
        });
      }),
    );
    const { user } = renderApp('/bookings');
    await user.click(
      await screen.findByRole('button', { name: 'Cancel Haircut on Mon 14 Dec 2026, 09:00' }),
    );

    await user.click(await screen.findByRole('button', { name: 'Cancel booking' }));
    expect(screen.getByRole('button', { name: 'Cancel booking' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Keep booking' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    release();
    expect(
      await screen.findByText('Booking cancelled. Any payment made will be refunded.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(within(section('Past and cancelled')).getByText('Cancelled')).toBeInTheDocument();
  });

  it('hides "Pay now" once the hold has expired', async () => {
    seedBooking({ paymentDeadline: '2026-12-13T07:59:00Z' });
    renderApp('/bookings');

    expect(await screen.findByText('Awaiting payment')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pay now' })).not.toBeInTheDocument();
  });

  it('mentions when only the latest bookings are shown', async () => {
    server.use(
      api.query(MyBookingsQuery, () =>
        HttpResponse.json({
          data: { myBookings: { items: [bookingFixture()], pageInfo: { totalElements: 150 } } },
        }),
      ),
    );
    renderApp('/bookings');

    expect(await screen.findByText('Showing your latest 100 bookings.')).toBeInTheDocument();
  });

  it('invites customers without bookings to book', async () => {
    renderApp('/bookings');

    expect(await screen.findByRole('heading', { name: 'No bookings yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Book your first appointment' })).toHaveAttribute(
      'href',
      '/book',
    );
  });

  it('shows an error with a working retry', async () => {
    let calls = 0;
    server.use(
      api.query(MyBookingsQuery, () => {
        calls += 1;
        return calls === 1
          ? graphqlError('BACKEND_UNAVAILABLE', 'down')
          : graphqlError('BACKEND_UNAVAILABLE', 'still down');
      }),
    );
    const { user } = renderApp('/bookings');

    expect(
      await screen.findByRole('heading', { name: 'Could not load your bookings' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(calls).toBe(2);
    });
  });
});
