import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockAdmin } from '../../../test/adminHandlers';
import { admin, api, graphqlError, signInAs } from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { AdminServicesQuery, CreateStaffMutation } from '../api';

async function openForm(path = '/admin/staff/new') {
  signInAs(admin);
  const view = renderApp(path);
  await screen.findByRole('heading', { name: 'New staff member' });
  return view;
}

describe('new staff member', () => {
  it('opens from the staff list and offers only active services', async () => {
    signInAs(admin);
    const { user } = renderApp('/admin/staff');
    await user.click(await screen.findByRole('link', { name: 'New staff member' }));

    expect(await screen.findByRole('heading', { name: 'New staff member' })).toBeInTheDocument();
    const services = screen.getByRole('group', { name: 'Services provided' });
    expect(within(services).getByRole('checkbox', { name: 'Haircut' })).not.toBeChecked();
    expect(within(services).getByRole('checkbox', { name: 'Hair coloring' })).not.toBeChecked();
    expect(
      within(services).queryByRole('checkbox', { name: 'Beard trim' }),
    ).not.toBeInTheDocument();
  });

  it('says so when there are no active services to assign', async () => {
    mockAdmin.services = mockAdmin.services.map((service) => ({ ...service, active: false }));
    await openForm();

    const services = screen.getByRole('group', { name: 'Services provided' });
    expect(within(services).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(
      within(services).getByText('There are no active services to assign yet.'),
    ).toBeInTheDocument();
  });

  it('validates the form before sending it', async () => {
    let sent = false;
    server.use(
      api.mutation(CreateStaffMutation, () => {
        sent = true;
        return graphqlError('INTERNAL_SERVER_ERROR', 'unexpected');
      }),
    );
    const { user } = await openForm();

    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.type(screen.getByLabelText('Initial password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Add staff member' }));

    expect(await screen.findByText('Enter a name')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Full name')).toHaveFocus();
    expect(sent).toBe(false);
  });

  it('creates a staff member and continues to their working hours', async () => {
    signInAs(admin);
    const { user, router } = renderApp('/admin/staff');
    await user.click(await screen.findByRole('link', { name: 'New staff member' }));
    await screen.findByRole('heading', { name: 'New staff member' });

    await user.type(screen.getByLabelText('Full name'), '  Ivy Chen ');
    await user.type(screen.getByLabelText('Email'), 'ivy@booking.local');
    await user.type(screen.getByLabelText('Initial password'), 'Welcome123');
    await user.click(screen.getByRole('checkbox', { name: 'Hair coloring' }));
    await user.click(screen.getByRole('button', { name: 'Add staff member' }));

    expect(
      await screen.findByText('Ivy Chen added. Now set their working hours.'),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /^Ivy Chen/, level: 1 })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/staff/10');
    expect(screen.getByRole('checkbox', { name: 'Hair coloring' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Haircut' })).not.toBeChecked();
    // A new member has no working hours yet: every day starts as a day off.
    const hours = screen.getByRole('form', { name: 'Working hours' });
    expect(within(hours).getAllByText('Day off')).toHaveLength(7);
    expect(mockAdmin.staff.at(-1)).toMatchObject({
      id: '10',
      fullName: 'Ivy Chen',
      active: true,
      services: [{ id: '3', name: 'Hair coloring' }],
    });

    // The editor replaced the form in history: going back returns to the list.
    await router.navigate(-1);
    expect(router.state.location.pathname).toBe('/admin/staff');
  });

  it('shows a taken email next to the email field', async () => {
    const { user } = await openForm();

    await user.type(screen.getByLabelText('Full name'), 'Anna Again');
    await user.type(screen.getByLabelText('Email'), 'anna@booking.local');
    await user.type(screen.getByLabelText('Initial password'), 'Welcome123');
    await user.click(screen.getByRole('button', { name: 'Add staff member' }));

    expect(
      await screen.findByText('An account with this email already exists'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(mockAdmin.staff).toHaveLength(3);
  });

  it('shows backend validation errors inline, others above the form', async () => {
    let calls = 0;
    server.use(
      api.mutation(CreateStaffMutation, () => {
        calls += 1;
        if (calls === 1) {
          return graphqlError('BAD_USER_INPUT', 'Invalid request', {
            password: 'must not contain your name',
          });
        }
        if (calls === 2) {
          return graphqlError('BAD_USER_INPUT', 'Invalid request', {
            serviceIds: 'contains inactive services',
          });
        }
        return graphqlError('BAD_USER_INPUT', 'Inactive services cannot be assigned: 3', {
          tenantId: 'is not allowed',
        });
      }),
    );
    const { user } = await openForm();
    await user.type(screen.getByLabelText('Full name'), 'Ivy Chen');
    await user.type(screen.getByLabelText('Email'), 'ivy@booking.local');
    await user.type(screen.getByLabelText('Initial password'), 'IvyChen123');
    await user.click(screen.getByRole('button', { name: 'Add staff member' }));

    expect(await screen.findByText('must not contain your name')).toBeInTheDocument();
    expect(screen.getByLabelText('Initial password')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Initial password')).toHaveFocus();

    // A service assignment error is shown on the checklist group.
    await user.click(screen.getByRole('button', { name: 'Add staff member' }));
    const services = screen.getByRole('group', { name: 'Services provided' });
    expect(await within(services).findByText('contains inactive services')).toBeInTheDocument();
    expect(services).toHaveAccessibleDescription(/contains inactive services/);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // An error with no matching field goes above the form.
    await user.click(screen.getByRole('button', { name: 'Add staff member' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Inactive services cannot be assigned: 3',
    );
  });

  it('goes back to the list on cancel', async () => {
    const { user, router } = await openForm();

    await user.click(screen.getByRole('link', { name: 'Cancel' }));

    expect(router.state.location.pathname).toBe('/admin/staff');
  });

  it('offers a retry when the services fail to load', async () => {
    signInAs(admin);
    server.use(
      api.query(AdminServicesQuery, () => graphqlError('BACKEND_UNAVAILABLE', 'down'), {
        once: true,
      }),
    );
    const { user } = renderApp('/admin/staff/new');

    expect(
      await screen.findByRole('heading', { name: 'Could not load services' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'New staff member' })).toBeInTheDocument();
  });
});
