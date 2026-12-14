import { screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { mockAdmin } from '../../../test/adminHandlers';
import { admin, api, customer, graphqlError, signInAs, staffUser } from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { AdminStaffListQuery, DeactivateStaffMutation, UpdateStaffMutation } from '../api';

const staffItem = (name: string) =>
  within(screen.getByRole('list', { name: 'Staff' }))
    .getByRole('heading', { name: new RegExp(`^${name}`) })
    .closest('li') as HTMLElement;

/** The list can still be (re)loading right after a mutation; wait for the item to show. */
const findStaffItem = (name: string) => waitFor(() => staffItem(name));

describe('admin staff list', () => {
  it('lists every staff member with services and working hours, inactive ones included', async () => {
    signInAs(admin);
    renderApp('/admin/staff');

    const anna = await findStaffItem('Anna Novak');
    expect(screen.getByRole('link', { name: 'Staff', current: 'page' })).toBeInTheDocument();
    expect(within(anna).getByText('Active')).toBeInTheDocument();
    expect(within(anna).getByText('Haircut, Hair coloring')).toBeInTheDocument();
    expect(within(anna).getByText('Mon–Fri 09:00–17:00, Sat 10:00–14:00')).toBeInTheDocument();
    expect(within(anna).getByRole('link', { name: 'Edit Anna Novak' })).toHaveAttribute(
      'href',
      '/admin/staff/1',
    );
    expect(within(anna).getByRole('button', { name: 'Deactivate Anna Novak' })).toBeInTheDocument();

    const olga = staffItem('Olga Rusu');
    expect(within(olga).getByText('Inactive')).toBeInTheDocument();
    expect(within(olga).getByText('No services assigned')).toBeInTheDocument();
    expect(within(olga).getByText('No working hours set')).toBeInTheDocument();
    expect(within(olga).queryByRole('button', { name: /Deactivate/ })).not.toBeInTheDocument();
  });

  it('shows a loading state until the list arrives', async () => {
    signInAs(admin);
    let respond: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => {
      respond = resolve;
    });
    server.use(
      api.query(
        AdminStaffListQuery,
        async () => {
          await answered;
          return HttpResponse.json({
            data: {
              staff: {
                items: mockAdmin.staff,
                pageInfo: { totalElements: mockAdmin.staff.length },
              },
            },
          });
        },
        { once: true },
      ),
    );
    renderApp('/admin/staff');

    expect(await screen.findByText('Loading staff…')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Staff' })).not.toBeInTheDocument();

    respond();

    expect(await findStaffItem('Mark Ellis')).toBeInTheDocument();
    expect(screen.queryByText('Loading staff…')).not.toBeInTheDocument();
  });

  it('invites to add the first staff member when there are none', async () => {
    signInAs(admin);
    mockAdmin.staff = [];
    renderApp('/admin/staff');

    expect(await screen.findByRole('heading', { name: 'No staff yet' })).toBeInTheDocument();
    expect(screen.getByText('Add the people customers can book.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Staff' })).not.toBeInTheDocument();
    // One link in the header, one in the empty state.
    const links = screen.getAllByRole('link', { name: 'New staff member' });
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/admin/staff/new',
      '/admin/staff/new',
    ]);
  });

  it('says when only the first page is shown', async () => {
    signInAs(admin);
    server.use(
      api.query(AdminStaffListQuery, () =>
        HttpResponse.json({
          data: { staff: { items: mockAdmin.staff, pageInfo: { totalElements: 130 } } },
        }),
      ),
    );
    renderApp('/admin/staff');

    expect(
      await screen.findByText('Showing the first 100 of 130 staff members.'),
    ).toBeInTheDocument();
  });

  it('offers a retry when the list fails to load', async () => {
    signInAs(admin);
    server.use(
      api.query(AdminStaffListQuery, () => graphqlError('BACKEND_UNAVAILABLE', 'down'), {
        once: true,
      }),
    );
    const { user } = renderApp('/admin/staff');

    const alert = await screen.findByRole('alert');
    expect(
      within(alert).getByRole('heading', { name: 'Could not load staff' }),
    ).toBeInTheDocument();
    expect(alert).toHaveTextContent('The booking service is temporarily unavailable.');

    await user.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await findStaffItem('Anna Novak')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Could not load staff' })).not.toBeInTheDocument();
  });

  it('deactivates a staff member after confirmation', async () => {
    signInAs(admin);
    const { user } = renderApp('/admin/staff');
    await user.click(await screen.findByRole('button', { name: 'Deactivate Anna Novak' }));

    const dialog = await screen.findByRole('alertdialog', { name: 'Deactivate Anna Novak?' });
    expect(dialog).toHaveTextContent('Existing bookings are kept');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(mockAdmin.staff[0]?.active).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Deactivate Anna Novak' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }),
    );

    expect(await screen.findByText('Anna Novak is hidden from customers.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(staffItem('Anna Novak')).getByText('Inactive')).toBeInTheDocument();
    });
    expect(
      within(staffItem('Anna Novak')).queryByRole('button', { name: 'Deactivate Anna Novak' }),
    ).not.toBeInTheDocument();
    expect(mockAdmin.staff[0]?.active).toBe(false);
    expect(screen.getByRole('heading', { name: 'Staff', level: 1 })).toHaveFocus();
  });

  it('reports a failed deactivation and keeps the member active', async () => {
    signInAs(admin);
    server.use(
      api.mutation(DeactivateStaffMutation, () =>
        graphqlError('CONFLICT', 'Anna Novak has upcoming bookings'),
      ),
    );
    const { user } = renderApp('/admin/staff');
    await user.click(await screen.findByRole('button', { name: 'Deactivate Anna Novak' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Anna Novak has upcoming bookings');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(within(staffItem('Anna Novak')).getByText('Active')).toBeInTheDocument();
    expect(screen.queryByText(/is hidden from customers/)).not.toBeInTheDocument();
  });

  it('activates an inactive staff member from the list', async () => {
    signInAs(admin);
    const { user } = renderApp('/admin/staff');
    await user.click(await screen.findByRole('button', { name: 'Activate Olga Rusu' }));

    expect(await screen.findByText('Olga Rusu can be booked again.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(staffItem('Olga Rusu')).getByText('Active')).toBeInTheDocument();
    });
    expect(
      within(staffItem('Olga Rusu')).getByRole('button', { name: 'Deactivate Olga Rusu' }),
    ).toBeInTheDocument();
    expect(mockAdmin.staff[2]?.active).toBe(true);
    expect(screen.getByRole('heading', { name: 'Staff', level: 1 })).toHaveFocus();
  });

  it('reports a failed activation and keeps the member inactive', async () => {
    signInAs(admin);
    server.use(
      api.mutation(UpdateStaffMutation, () => graphqlError('BACKEND_UNAVAILABLE', 'down')),
    );
    const { user } = renderApp('/admin/staff');
    await user.click(await screen.findByRole('button', { name: 'Activate Olga Rusu' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(within(staffItem('Olga Rusu')).getByText('Inactive')).toBeInTheDocument();
    expect(mockAdmin.staff[2]?.active).toBe(false);
  });

  it.each([customer, staffUser])('is only for admins ($role)', async (user) => {
    signInAs(user);
    renderApp('/admin/staff');

    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});
