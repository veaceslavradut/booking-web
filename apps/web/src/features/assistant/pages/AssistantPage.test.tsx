import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpResponse } from 'msw';
import { answerRequest, mockAssistant } from '../../../test/assistantHandlers';
import {
  api,
  customer,
  graphqlError,
  mockBookings,
  mockCalendar,
  signInAs,
  staffUser,
} from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { CreateBookingMutation } from '../../booking/api';
import { AskAssistantMutation } from '../api';

const requestField = () => screen.getByLabelText('What would you like to book?');
const results = () => screen.getByRole('region', { name: 'Suggestions' });

async function openAssistant() {
  signInAs(customer);
  const view = renderApp('/assistant');
  await screen.findByRole('heading', { name: 'Smart assistant', level: 1 });
  return view;
}

describe('smart assistant', () => {
  beforeEach(() => {
    // Sunday 13 December 2026. Only Date is faked, so MSW and user-event keep real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-13T08:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('suggests matching times and books one in a click', async () => {
    const { user, router } = await openAssistant();
    expect(screen.getByRole('link', { name: 'Assistant', current: 'page' })).toBeInTheDocument();

    await user.type(requestField(), 'Haircut on Friday after 6pm with Anna');
    await user.click(screen.getByRole('button', { name: 'Find free times' }));

    const heading = await screen.findByRole('heading', { name: 'Suggestions', level: 2 });
    expect(heading).toHaveFocus();
    expect(mockAssistant.requests).toEqual([
      { message: 'Haircut on Friday after 6pm with Anna', timeZone: 'UTC' },
    ]);
    const answer = results();
    expect(
      within(answer).getByText('Here are the first free slots that match your request.'),
    ).toBeInTheDocument();
    expect(within(answer).getByText('by keyword matching')).toBeInTheDocument();
    expect(
      within(answer)
        .getAllByRole('definition')
        .map((fact) => fact.textContent),
    ).toEqual(['Haircut', 'Anna Novak', 'Friday, 18 December 2026', 'after 18:00']);
    expect(
      within(answer).getByRole('heading', { name: 'Friday, 18 December 2026', level: 3 }),
    ).toBeInTheDocument();

    await user.click(
      within(answer).getByRole('button', {
        name: '18:00–18:45, Anna Novak, book Haircut on Friday, 18 December 2026',
      }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Pay for your booking' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/bookings/7/pay');
    expect(mockBookings.byId.get('7')).toMatchObject({
      start: '2026-12-18T18:00:00Z',
      staff: { fullName: 'Anna Novak' },
      service: { name: 'Haircut' },
    });
  });

  it('groups suggestions by day when no day is given', async () => {
    const { user } = await openAssistant();

    await user.type(requestField(), 'Haircut please');
    await user.click(screen.getByRole('button', { name: 'Find free times' }));

    const days = within(await screen.findByRole('region', { name: 'Suggestions' })).getAllByRole(
      'heading',
      { level: 3 },
    );
    expect(days.map((day) => day.textContent)).toEqual([
      'Understood by keyword matching',
      'Sunday, 13 December 2026',
      'Monday, 14 December 2026',
      'Tuesday, 15 December 2026',
    ]);
    const monday = screen.getByRole('region', { name: 'Monday, 14 December 2026' });
    expect(
      within(monday)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual([
      '09:00–09:45, Anna Novak, book Haircut on Monday, 14 December 2026',
      '12:00–12:45, Mark Ellis, book Haircut on Monday, 14 December 2026',
      '18:00–18:45, Anna Novak, book Haircut on Monday, 14 December 2026',
    ]);
  });

  it('asks with an example in one click, and Enter sends a typed request', async () => {
    const { user } = await openAssistant();

    await user.click(screen.getByRole('button', { name: 'Haircut on Friday after 6pm with Anna' }));
    expect(requestField()).toHaveValue('Haircut on Friday after 6pm with Anna');
    expect(await screen.findByRole('heading', { name: 'Suggestions' })).toBeInTheDocument();

    await user.clear(requestField());
    await user.type(requestField(), 'Hair coloring tomorrow{Enter}');
    await waitFor(() => {
      expect(mockAssistant.requests.map((request) => request.message)).toEqual([
        'Haircut on Friday after 6pm with Anna',
        'Hair coloring tomorrow',
      ]);
    });
    expect(await within(results()).findByText('Hair coloring')).toBeInTheDocument();
  });

  it('explains what is missing and offers the step-by-step booking', async () => {
    const { user } = await openAssistant();

    await user.type(requestField(), 'Something nice on Friday');
    await user.click(screen.getByRole('button', { name: 'Find free times' }));

    const answer = await screen.findByRole('region', { name: 'Suggestions' });
    expect(
      within(answer).getByText('Which service would you like? We offer: Haircut, Hair coloring'),
    ).toBeInTheDocument();
    expect(within(answer).queryByRole('button', { name: /^Book/ })).not.toBeInTheDocument();
    expect(
      within(answer).getByRole('link', { name: 'Choose a service, specialist and time' }),
    ).toHaveAttribute('href', '/book');
  });

  it('leaves out the understood block when nothing was understood', async () => {
    const { user } = await openAssistant();

    await user.type(requestField(), 'Something nice');
    await user.click(screen.getByRole('button', { name: 'Find free times' }));

    const answer = await screen.findByRole('region', { name: 'Suggestions' });
    expect(within(answer).queryByRole('heading', { name: /Understood/ })).not.toBeInTheDocument();
    // The heading that gets focus reads out the reply too.
    expect(screen.getByRole('heading', { name: 'Suggestions' })).toHaveAccessibleDescription(
      /Which service would you like\?/,
    );
  });

  it('sends one request at a time and Shift+Enter adds a line', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      api.mutation(AskAssistantMutation, async ({ variables }) => {
        mockAssistant.requests.push({ message: variables.message, timeZone: null });
        await gate;
        return HttpResponse.json({
          data: { askAssistant: answerRequest(variables.message, '2026-12-13') },
        });
      }),
    );
    const { user } = await openAssistant();

    await user.type(requestField(), 'Haircut{Shift>}{Enter}{/Shift}tomorrow');
    expect(requestField()).toHaveValue('Haircut\ntomorrow');
    expect(mockAssistant.requests).toEqual([]);

    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(mockAssistant.requests).toHaveLength(1);
    });
    expect(requestField()).toHaveAttribute('readonly');
    await user.keyboard('{Enter}');

    release?.();
    expect(await screen.findByRole('heading', { name: 'Suggestions' })).toBeInTheDocument();
    expect(mockAssistant.requests).toHaveLength(1);
    expect(requestField()).not.toHaveAttribute('readonly');
  });

  it('clears the previous suggestions when asking again fails', async () => {
    const { user } = await openAssistant();
    await user.type(requestField(), 'Haircut tomorrow');
    await user.click(screen.getByRole('button', { name: 'Find free times' }));
    expect(await screen.findByRole('region', { name: 'Suggestions' })).toBeInTheDocument();

    server.use(
      api.mutation(AskAssistantMutation, () => graphqlError('BACKEND_UNAVAILABLE', 'down')),
    );
    await user.click(screen.getByRole('button', { name: 'Find free times' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Suggestions' })).not.toBeInTheDocument();
  });

  it('reports other booking errors and keeps the suggestion', async () => {
    server.use(
      api.mutation(CreateBookingMutation, () => graphqlError('BACKEND_UNAVAILABLE', 'down')),
    );
    const { user, router } = await openAssistant();
    await user.type(requestField(), 'Haircut tomorrow');
    await user.click(screen.getByRole('button', { name: 'Find free times' }));

    const answer = await screen.findByRole('region', { name: 'Suggestions' });
    await user.click(within(answer).getByRole('button', { name: /^12:00–12:45, Mark Ellis,/ }));

    expect(
      await screen.findByText(
        'The booking service is temporarily unavailable. Please try again shortly.',
      ),
    ).toBeInTheDocument();
    expect(within(answer).getAllByRole('button', { name: /book Haircut/ })).toHaveLength(3);
    expect(within(answer).queryByRole('alert')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/assistant');
  });

  it('validates the request before asking', async () => {
    const { user } = await openAssistant();

    await user.click(screen.getByRole('button', { name: 'Find free times' }));

    expect(await screen.findByText('Describe what you would like to book')).toBeInTheDocument();
    expect(requestField()).toHaveAttribute('aria-invalid', 'true');
    expect(requestField()).toHaveFocus();
    expect(mockAssistant.requests).toEqual([]);
  });

  it('shows backend validation errors on the field and others above the form', async () => {
    let calls = 0;
    server.use(
      api.mutation(AskAssistantMutation, () => {
        calls += 1;
        return calls === 1
          ? graphqlError('BAD_USER_INPUT', 'Invalid request', { message: 'must not be blank' })
          : graphqlError('TOO_MANY_REQUESTS', 'Too many assistant requests');
      }),
    );
    const { user } = await openAssistant();
    await user.type(requestField(), 'Haircut');

    await user.click(screen.getByRole('button', { name: 'Find free times' }));
    expect(await screen.findByText('must not be blank')).toBeInTheDocument();
    expect(requestField()).toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('button', { name: 'Find free times' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Please wait a minute and try again.',
    );
    expect(screen.queryByRole('region', { name: 'Suggestions' })).not.toBeInTheDocument();
  });

  it('drops a time someone else just booked and keeps the others', async () => {
    mockBookings.taken.add('2026-12-14T12:00:00Z');
    const { user, router } = await openAssistant();
    await user.type(requestField(), 'Haircut tomorrow');
    await user.click(screen.getByRole('button', { name: 'Find free times' }));

    const answer = await screen.findByRole('region', { name: 'Suggestions' });
    await user.click(within(answer).getByRole('button', { name: /^12:00–12:45, Mark Ellis,/ }));

    expect(await within(answer).findByRole('alert')).toHaveTextContent(
      'This slot has just been booked by someone else. Pick another time or ask again.',
    );
    expect(
      within(answer).queryByRole('button', { name: /^12:00–12:45, Mark Ellis,/ }),
    ).not.toBeInTheDocument();
    expect(within(answer).getAllByRole('button', { name: /book Haircut/ })).toHaveLength(2);
    expect(router.state.location.pathname).toBe('/assistant');
  });

  it('notes the salon time zone when it differs from the browser', async () => {
    mockCalendar.timeZone = 'Europe/Chisinau';
    const { user } = await openAssistant();

    expect(
      await screen.findByText(/read in the salon's time zone \(Europe\/Chisinau\)/),
    ).toBeInTheDocument();
    await user.type(requestField(), 'Haircut on Friday after 6pm');
    await user.click(screen.getByRole('button', { name: 'Find free times' }));
    expect(
      await screen.findByRole('heading', {
        name: 'Understood by keyword matching, in salon time (Europe/Chisinau)',
      }),
    ).toBeInTheDocument();
  });

  it('sends guests to sign in and is only for customers', async () => {
    const guest = renderApp('/assistant');
    await waitFor(() => {
      expect(guest.router.state.location.pathname).toBe('/login');
    });
    guest.unmount();

    signInAs(staffUser);
    renderApp('/assistant');
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});
