import { screen, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  api,
  customer,
  graphqlError,
  mockCalendar,
  mockSchedule,
  scheduleBooking,
  signInAs,
  staffUser,
} from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { StaffScheduleQuery } from '../api';

const day = (name: string) => screen.getByRole('listitem', { name });
const days = () =>
  within(screen.getByRole('list', { name: 'Days of the week' })).getAllByRole('heading', {
    level: 2,
  });

describe('SchedulePage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-16T08:00:00Z'));
    signInAs(staffUser);
    mockSchedule.bookings = [
      scheduleBooking({ id: '1', start: '2026-12-14T09:00:00Z', end: '2026-12-14T09:45:00Z' }),
      scheduleBooking({
        id: '2',
        status: 'PENDING_PAYMENT',
        start: '2026-12-16T15:30:00Z',
        end: '2026-12-16T17:00:00Z',
        service: { id: '3', name: 'Hair coloring' },
        customer: { id: '5', fullName: 'Olga Rusu' },
      }),
      scheduleBooking({ id: '3', start: '2026-12-22T10:00:00Z', end: '2026-12-22T10:45:00Z' }),
    ];
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows this week's bookings by day and marks today", async () => {
    renderApp('/schedule');

    expect(await screen.findByText('2 bookings this week.')).toBeInTheDocument();
    expect(screen.getByText('Week of 14 – 20 Dec 2026')).toBeInTheDocument();
    expect(days()).toHaveLength(7);

    const monday = day('Mon 14 Dec');
    expect(within(monday).getByText('09:00')).toBeInTheDocument();
    expect(within(monday).getByText('Demo Customer')).toBeInTheDocument();
    expect(within(monday).getByText('Confirmed')).toBeInTheDocument();

    const wednesday = day('Wed 16 Dec Today');
    expect(within(wednesday).getByRole('heading')).toHaveAttribute('aria-current', 'date');
    expect(within(wednesday).getByText('Hair coloring')).toBeInTheDocument();
    expect(within(wednesday).getByText('Olga Rusu')).toBeInTheDocument();
    expect(within(wednesday).getByText('Awaiting payment')).toBeInTheDocument();
    expect(within(day('Tue 15 Dec')).getByText('No bookings')).toBeInTheDocument();
  });

  it('moves between weeks and back to the current one', async () => {
    const { user, router } = renderApp('/schedule');
    await screen.findByText('2 bookings this week.');
    expect(screen.getByRole('button', { name: 'This week' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Next week/ }));
    expect(await screen.findByText('Week of 21 – 27 Dec 2026')).toBeInTheDocument();
    expect(await screen.findByText('1 booking this week.')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?week=2026-12-21');

    await user.click(screen.getByRole('button', { name: /Previous week/ }));
    await user.click(screen.getByRole('button', { name: /Previous week/ }));
    expect(await screen.findByText('Week of 7 – 13 Dec 2026')).toBeInTheDocument();
    expect(await screen.findByText('No bookings this week.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(await screen.findByText('Week of 14 – 20 Dec 2026')).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it("shows times in the salon's time zone", async () => {
    mockCalendar.timeZone = 'Europe/Chisinau';
    mockCalendar.today = '2026-12-16';
    renderApp('/schedule?week=2026-12-14');

    expect(await screen.findByText(/salon's time zone \(Europe\/Chisinau\)/)).toBeInTheDocument();
    // 09:00 UTC is 11:00 in Chisinau.
    expect(within(day('Mon 14 Dec')).getByText('11:00')).toBeInTheDocument();
  });

  it("groups bookings by the salon's day, not the UTC day", async () => {
    mockCalendar.timeZone = 'Europe/Chisinau';
    mockCalendar.today = '2026-12-16';
    mockSchedule.bookings = [
      scheduleBooking({ id: '9', start: '2026-12-13T22:30:00Z', end: '2026-12-13T23:15:00Z' }),
    ];
    renderApp('/schedule?week=2026-12-14');

    expect(await screen.findByText('1 booking this week.')).toBeInTheDocument();
    expect(within(day('Mon 14 Dec')).getByText('00:30')).toBeInTheDocument();
  });

  it('labels a week that spans two years', async () => {
    renderApp('/schedule?week=2026-12-31');

    expect(await screen.findByText('Week of 28 Dec 2026 – 3 Jan 2027')).toBeInTheDocument();
  });

  it.each(['2026-02-30', 'soon', '9999-12-31'])(
    'falls back to the current week for ?week=%s',
    async (week) => {
      renderApp(`/schedule?week=${week}`);

      expect(await screen.findByText('2 bookings this week.')).toBeInTheDocument();
      expect(screen.getByText('Week of 14 – 20 Dec 2026')).toBeInTheDocument();
    },
  );

  it("does not show the previous week's bookings while the next week loads", async () => {
    let release: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      api.query(StaffScheduleQuery, async ({ variables }) => {
        if (variables.from === '2026-12-21') await pending;
        return undefined;
      }),
    );
    const { user } = renderApp('/schedule');
    await screen.findByText('2 bookings this week.');

    await user.click(screen.getByRole('button', { name: /Next week/ }));

    expect(await screen.findByText('Loading your schedule…')).toBeInTheDocument();
    expect(screen.queryByText('2 bookings this week.')).not.toBeInTheDocument();
    release();
    expect(await screen.findByText('1 booking this week.')).toBeInTheDocument();
  });

  it('explains an account without a staff profile', async () => {
    mockSchedule.linked = false;
    renderApp('/schedule');

    expect(await screen.findByRole('heading', { name: 'No staff profile' })).toBeInTheDocument();
  });

  it('retries after a failure', async () => {
    let calls = 0;
    server.use(
      api.query(StaffScheduleQuery, () => {
        calls += 1;
        return calls === 1
          ? graphqlError('BACKEND_UNAVAILABLE', 'down')
          : HttpResponse.json({ data: { myStaffSchedule: [] } });
      }),
    );
    const { user } = renderApp('/schedule');

    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(await screen.findByText('No bookings this week.')).toBeInTheDocument();
  });

  it('is only for staff', async () => {
    signInAs(customer);
    renderApp('/schedule');

    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});
