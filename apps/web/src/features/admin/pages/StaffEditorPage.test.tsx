import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockAdmin } from '../../../test/adminHandlers';
import { admin, api, graphqlError, signInAs } from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { AdminStaffMemberQuery, ReplaceWorkingHoursMutation, UpdateStaffMutation } from '../api';

/** Opens the editor of a seeded staff member: 1 Anna Novak, 2 Mark Ellis, 3 Olga Rusu. */
async function openEditor(id: string, name: string) {
  signInAs(admin);
  const view = renderApp(`/admin/staff/${id}`);
  await screen.findByRole('heading', { name: new RegExp(`^${name}`), level: 1 });
  return view;
}

const detailsForm = () => screen.getByRole('form', { name: 'Details' });
const hoursForm = () => screen.getByRole('form', { name: 'Working hours' });
const saveHoursButton = () =>
  within(hoursForm()).getByRole('button', { name: 'Save working hours' });

describe('staff editor', () => {
  it('opens from the list with the member’s details, services and working hours', async () => {
    signInAs(admin);
    const { user, router } = renderApp('/admin/staff');
    await user.click(await screen.findByRole('link', { name: 'Edit Anna Novak' }));

    const heading = await screen.findByRole('heading', { name: /^Anna Novak/, level: 1 });
    expect(router.state.location.pathname).toBe('/admin/staff/1');
    expect(heading).toHaveTextContent('Active');

    const details = detailsForm();
    expect(within(details).getByLabelText('Full name')).toHaveValue('Anna Novak');
    expect(within(details).getByRole('checkbox', { name: 'Active' })).toBeChecked();
    expect(within(details).getByRole('checkbox', { name: 'Haircut' })).toBeChecked();
    expect(within(details).getByRole('checkbox', { name: 'Hair coloring' })).toBeChecked();
    expect(within(details).queryByRole('checkbox', { name: 'Beard trim' })).not.toBeInTheDocument();

    const hours = hoursForm();
    expect(within(hours).getByRole('checkbox', { name: 'Monday' })).toBeChecked();
    expect(within(hours).getByLabelText('Monday start')).toHaveValue('09:00');
    expect(within(hours).getByLabelText('Monday end')).toHaveValue('17:00');
    expect(within(hours).getByLabelText('Saturday start')).toHaveValue('10:00');
    expect(within(hours).getByLabelText('Saturday end')).toHaveValue('14:00');
    expect(within(hours).getByRole('checkbox', { name: 'Sunday' })).not.toBeChecked();
    expect(within(hours).queryByLabelText('Sunday start')).not.toBeInTheDocument();
    expect(within(hours).getByText('Day off')).toBeInTheDocument();
    expect(
      await within(hours).findByText(/Customers can book within these hours \(salon time, UTC\)/),
    ).toBeInTheDocument();
    // Nothing to save until something changes.
    expect(saveHoursButton()).toBeDisabled();
  });

  it('saves name, active flag and services', async () => {
    const { user } = await openEditor('1', 'Anna Novak');
    const details = detailsForm();

    const name = within(details).getByLabelText('Full name');
    await user.clear(name);
    await user.type(name, 'Anna Novak-Ellis');
    await user.click(within(details).getByRole('checkbox', { name: 'Active' }));
    await user.click(within(details).getByRole('checkbox', { name: 'Hair coloring' }));
    await user.click(within(details).getByRole('button', { name: 'Save details' }));

    expect(await screen.findByText('Anna Novak-Ellis saved.')).toBeInTheDocument();
    const heading = screen.getByRole('heading', { name: /^Anna Novak-Ellis/, level: 1 });
    expect(heading).toHaveTextContent('Inactive');
    expect(mockAdmin.staff[0]).toMatchObject({
      fullName: 'Anna Novak-Ellis',
      active: false,
      services: [{ id: '1', name: 'Haircut' }],
    });
    // Working hours are untouched by a details save.
    expect(mockAdmin.staff[0]?.workingHours).toHaveLength(6);
  });

  it('activates an inactive member', async () => {
    const { user } = await openEditor('3', 'Olga Rusu');
    const details = detailsForm();
    expect(within(details).getByRole('checkbox', { name: 'Active' })).not.toBeChecked();

    await user.click(within(details).getByRole('checkbox', { name: 'Active' }));
    await user.click(within(details).getByRole('checkbox', { name: 'Haircut' }));
    await user.click(within(details).getByRole('button', { name: 'Save details' }));

    expect(await screen.findByText('Olga Rusu saved.')).toBeInTheDocument();
    expect(mockAdmin.staff[2]).toMatchObject({
      active: true,
      services: [{ id: '1', name: 'Haircut' }],
    });
  });

  it('warns about services no longer offered and drops them on save', async () => {
    const { user } = await openEditor('2', 'Mark Ellis');
    const details = detailsForm();

    expect(
      within(details).getByText('No longer offered, removed when you save: Beard trim.'),
    ).toBeInTheDocument();
    expect(within(details).getByRole('checkbox', { name: 'Haircut' })).toBeChecked();

    await user.click(within(details).getByRole('button', { name: 'Save details' }));

    expect(await screen.findByText('Mark Ellis saved.')).toBeInTheDocument();
    expect(mockAdmin.staff[1]?.services).toEqual([{ id: '1', name: 'Haircut' }]);
    expect(screen.queryByText(/No longer offered/)).not.toBeInTheDocument();
  });

  it('validates the name before saving', async () => {
    const { user } = await openEditor('1', 'Anna Novak');
    const name = within(detailsForm()).getByLabelText('Full name');

    await user.clear(name);
    await user.click(within(detailsForm()).getByRole('button', { name: 'Save details' }));

    expect(await screen.findByText('Enter a name')).toBeInTheDocument();
    expect(name).toHaveFocus();
    expect(mockAdmin.staff[0]?.fullName).toBe('Anna Novak');
  });

  it('shows backend validation errors inline, others above the details', async () => {
    let calls = 0;
    server.use(
      api.mutation(UpdateStaffMutation, () => {
        calls += 1;
        return calls === 1
          ? graphqlError('BAD_USER_INPUT', 'Invalid request', { fullName: 'must not be blank' })
          : graphqlError('BAD_USER_INPUT', 'Inactive services cannot be assigned: 1');
      }),
    );
    const { user } = await openEditor('1', 'Anna Novak');

    await user.click(within(detailsForm()).getByRole('button', { name: 'Save details' }));
    expect(await within(detailsForm()).findByText('must not be blank')).toBeInTheDocument();
    expect(within(detailsForm()).getByLabelText('Full name')).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    await user.click(within(detailsForm()).getByRole('button', { name: 'Save details' }));
    expect(await within(detailsForm()).findByRole('alert')).toHaveTextContent(
      'Inactive services cannot be assigned: 1',
    );
  });

  it('saves working hours: days switched on and off, and changed times', async () => {
    const { user } = await openEditor('1', 'Anna Novak');
    const hours = hoursForm();

    await user.click(within(hours).getByRole('checkbox', { name: 'Saturday' }));
    expect(within(hours).queryByLabelText('Saturday start')).not.toBeInTheDocument();
    await user.click(within(hours).getByRole('checkbox', { name: 'Sunday' }));
    // A day switched on starts with suggested hours.
    expect(within(hours).getByLabelText('Sunday start')).toHaveValue('09:00');
    expect(within(hours).getByLabelText('Sunday end')).toHaveValue('17:00');
    await user.clear(within(hours).getByLabelText('Sunday start'));
    await user.type(within(hours).getByLabelText('Sunday start'), '11:00');
    await user.clear(within(hours).getByLabelText('Monday end'));
    await user.type(within(hours).getByLabelText('Monday end'), '18:30');
    expect(saveHoursButton()).toBeEnabled();
    await user.click(saveHoursButton());

    expect(await screen.findByText('Working hours saved.')).toBeInTheDocument();
    expect(mockAdmin.staff[0]?.workingHours).toEqual([
      { dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '18:30' },
      { dayOfWeek: 'TUESDAY', startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 'WEDNESDAY', startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 'THURSDAY', startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 'FRIDAY', startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 'SUNDAY', startTime: '11:00', endTime: '17:00' },
    ]);
    // The saved schedule is the new baseline.
    await waitFor(() => {
      expect(saveHoursButton()).toBeDisabled();
    });
    expect(within(hoursForm()).getByLabelText('Monday end')).toHaveValue('18:30');
  });

  it('can clear the whole schedule', async () => {
    const { user } = await openEditor('2', 'Mark Ellis');
    const hours = hoursForm();

    for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']) {
      await user.click(within(hours).getByRole('checkbox', { name: day }));
    }
    await user.click(saveHoursButton());

    expect(await screen.findByText('Working hours saved.')).toBeInTheDocument();
    expect(mockAdmin.staff[1]?.workingHours).toEqual([]);
    expect(within(hoursForm()).getAllByText('Day off')).toHaveLength(7);
  });

  it('rejects days that end before they start or miss a time', async () => {
    const { user } = await openEditor('1', 'Anna Novak');
    const hours = hoursForm();
    const mondayEnd = within(hours).getByLabelText('Monday end');

    await user.clear(mondayEnd);
    await user.type(mondayEnd, '09:00');
    await user.clear(within(hours).getByLabelText('Tuesday start'));
    await user.click(saveHoursButton());

    expect(await within(hours).findByText('End after the start time')).toBeInTheDocument();
    expect(mondayEnd).toHaveAttribute('aria-invalid', 'true');
    expect(mondayEnd).toHaveAccessibleDescription('End after the start time');
    expect(within(hours).getByLabelText('Monday start')).not.toHaveAttribute('aria-invalid');
    expect(within(hours).getByText('Enter a start time')).toBeInTheDocument();
    expect(within(hours).getByLabelText('Tuesday start')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText('Working hours saved.')).not.toBeInTheDocument();
    expect(mockAdmin.staff[0]?.workingHours[0]).toEqual({
      dayOfWeek: 'MONDAY',
      startTime: '09:00',
      endTime: '17:00',
    });

    // Fixing Monday clears its error; switching Tuesday off makes its time irrelevant.
    await user.clear(mondayEnd);
    await user.type(mondayEnd, '16:00');
    expect(within(hours).queryByText('End after the start time')).not.toBeInTheDocument();
    await user.click(within(hours).getByRole('checkbox', { name: 'Tuesday' }));
    expect(within(hours).queryByText('Enter a start time')).not.toBeInTheDocument();
    await user.click(saveHoursButton());

    expect(await screen.findByText('Working hours saved.')).toBeInTheDocument();
    expect(mockAdmin.staff[0]?.workingHours.map((entry) => entry.dayOfWeek)).toEqual([
      'MONDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
    ]);
    expect(mockAdmin.staff[0]?.workingHours[0]?.endTime).toBe('16:00');
  });

  it('shows a failed working hours save above the schedule and keeps the edits', async () => {
    server.use(
      api.mutation(ReplaceWorkingHoursMutation, () =>
        graphqlError('BAD_USER_INPUT', 'Working hours overlap existing bookings'),
      ),
    );
    const { user } = await openEditor('1', 'Anna Novak');

    await user.click(within(hoursForm()).getByRole('checkbox', { name: 'Saturday' }));
    await user.click(saveHoursButton());

    expect(await within(hoursForm()).findByRole('alert')).toHaveTextContent(
      'Working hours overlap existing bookings',
    );
    expect(within(hoursForm()).getByRole('checkbox', { name: 'Saturday' })).not.toBeChecked();
    expect(saveHoursButton()).toBeEnabled();
    expect(mockAdmin.staff[0]?.workingHours).toHaveLength(6);
  });

  it('says so when the staff member does not exist', async () => {
    signInAs(admin);
    renderApp('/admin/staff/99');

    expect(
      await screen.findByRole('heading', { name: 'Staff member not found' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← All staff' })).toHaveAttribute(
      'href',
      '/admin/staff',
    );
  });

  it('treats a NOT_FOUND error as a missing staff member', async () => {
    signInAs(admin);
    server.use(
      api.query(AdminStaffMemberQuery, () => graphqlError('NOT_FOUND', 'Staff member 7 not found')),
    );
    renderApp('/admin/staff/7');

    expect(
      await screen.findByRole('heading', { name: 'Staff member not found' }),
    ).toBeInTheDocument();
  });

  it('offers a retry when the staff member fails to load', async () => {
    signInAs(admin);
    server.use(
      api.query(AdminStaffMemberQuery, () => graphqlError('BACKEND_UNAVAILABLE', 'down'), {
        once: true,
      }),
    );
    const { user } = renderApp('/admin/staff/1');

    expect(
      await screen.findByRole('heading', { name: 'Could not load the staff member' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { name: /^Anna Novak/, level: 1 }),
    ).toBeInTheDocument();
  });
});
