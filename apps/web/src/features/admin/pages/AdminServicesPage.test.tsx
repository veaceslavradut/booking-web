import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockAdmin } from '../../../test/adminHandlers';
import { admin, api, customer, graphqlError, signInAs, staffUser } from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { AdminServicesQuery, CreateServiceMutation } from '../api';

const serviceItem = (name: string) =>
  within(screen.getByRole('list', { name: 'Services' }))
    .getByRole('heading', { name: new RegExp(`^${name}`) })
    .closest('li') as HTMLElement;

/**
 * Waits until the list shows the item. After a mutation urql drops the cached list (it holds
 * the mutated typename), so the list page shows its loading state while it refetches, even
 * though the success toast is already on screen.
 */
const findServiceItem = (name: string) => waitFor(() => serviceItem(name));

describe('admin services', () => {
  it('opens on the services list, inactive ones included', async () => {
    signInAs(admin);
    const { router } = renderApp('/admin');

    expect(await screen.findByRole('heading', { name: /^Beard trim/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/services');
    expect(screen.getByRole('link', { name: 'Services', current: 'page' })).toBeInTheDocument();

    const haircut = serviceItem('Haircut');
    expect(within(haircut).getByText('45 min · €30.00')).toBeInTheDocument();
    expect(within(haircut).getByText('Active')).toBeInTheDocument();
    expect(within(serviceItem('Beard trim')).getByText('Inactive')).toBeInTheDocument();
    expect(
      within(serviceItem('Beard trim')).getByRole('button', { name: 'Activate Beard trim' }),
    ).toBeInTheDocument();
  });

  it('creates a service', async () => {
    signInAs(admin);
    const { user, router } = renderApp('/admin/services');
    await user.click(await screen.findByRole('link', { name: 'New service' }));

    expect(await screen.findByRole('heading', { name: 'New service' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Active' })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Name'), 'Kids haircut');
    await user.type(screen.getByLabelText(/Description/), 'Under 12.');
    await user.clear(screen.getByLabelText('Duration (minutes)'));
    await user.type(screen.getByLabelText('Duration (minutes)'), '30');
    await user.type(screen.getByLabelText('Price'), '20.5');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    expect(await screen.findByText('Kids haircut created.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/services');
    expect(
      await within(await findServiceItem('Kids haircut')).findByText('30 min · €20.50'),
    ).toBeInTheDocument();
    expect(mockAdmin.services.at(-1)).toMatchObject({
      name: 'Kids haircut',
      description: 'Under 12.',
      price: '20.50',
      active: true,
    });
  });

  it('validates the form before sending it', async () => {
    signInAs(admin);
    const { user } = renderApp('/admin/services/new');
    await screen.findByRole('heading', { name: 'New service' });

    await user.clear(screen.getByLabelText('Duration (minutes)'));
    await user.type(screen.getByLabelText('Duration (minutes)'), '3');
    await user.type(screen.getByLabelText('Price'), '12.345');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    expect(await screen.findByText('Enter a name')).toBeInTheDocument();
    expect(screen.getByText('Use at least 5 minutes')).toBeInTheDocument();
    expect(screen.getByText('Enter an amount such as 30 or 30.50')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveFocus();
  });

  it('shows a duplicate name next to the name field', async () => {
    signInAs(admin);
    const { user } = renderApp('/admin/services/new');
    await user.type(await screen.findByLabelText('Name'), 'haircut');
    await user.type(screen.getByLabelText('Price'), '10');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    expect(await screen.findByText("A service named 'haircut' already exists")).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Name')).toHaveFocus();
  });

  it('shows backend validation errors inline, others above the form', async () => {
    signInAs(admin);
    let calls = 0;
    server.use(
      api.mutation(CreateServiceMutation, () => {
        calls += 1;
        return calls === 1
          ? graphqlError('BAD_USER_INPUT', 'Invalid request', { price: 'must be at most 9999' })
          : graphqlError('BAD_USER_INPUT', 'Invalid request', { currency: 'is not supported' });
      }),
    );
    const { user } = renderApp('/admin/services/new');
    await user.type(await screen.findByLabelText('Name'), 'Massage');
    await user.type(screen.getByLabelText('Price'), '10');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    expect(await screen.findByText('must be at most 9999')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create service' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid request');
  });

  it('edits a service', async () => {
    signInAs(admin);
    const { user } = renderApp('/admin/services');
    await user.click(await screen.findByRole('link', { name: 'Edit Haircut' }));

    const price = await screen.findByLabelText('Price');
    expect(screen.getByRole('heading', { name: 'Edit Haircut' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Haircut');
    expect(screen.getByRole('checkbox', { name: 'Active' })).toBeChecked();
    await user.clear(price);
    await user.type(price, '35');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Haircut saved.')).toBeInTheDocument();
    expect(
      await within(await findServiceItem('Haircut')).findByText('45 min · €35.00'),
    ).toBeInTheDocument();
  });

  it('says so when the service does not exist', async () => {
    signInAs(admin);
    renderApp('/admin/services/99');

    expect(await screen.findByRole('heading', { name: 'Service not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← All services' })).toBeInTheDocument();
  });

  it('deactivates a service after confirmation', async () => {
    signInAs(admin);
    const { user } = renderApp('/admin/services');
    await user.click(await screen.findByRole('button', { name: 'Deactivate Haircut' }));

    const dialog = await screen.findByRole('alertdialog', { name: 'Deactivate Haircut?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(mockAdmin.services[0]?.active).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Deactivate Haircut' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }),
    );

    expect(await screen.findByText('Haircut is no longer bookable.')).toBeInTheDocument();
    expect(
      await within(await findServiceItem('Haircut')).findByRole('button', {
        name: 'Activate Haircut',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Services', level: 1 })).toHaveFocus();
  });

  it('activates an inactive service', async () => {
    signInAs(admin);
    const { user } = renderApp('/admin/services');
    await user.click(await screen.findByRole('button', { name: 'Activate Beard trim' }));

    expect(await screen.findByText('Beard trim can be booked again.')).toBeInTheDocument();
    expect(
      await within(await findServiceItem('Beard trim')).findByRole('button', {
        name: 'Deactivate Beard trim',
      }),
    ).toBeInTheDocument();
    expect(mockAdmin.services.find((service) => service.id === '4')?.active).toBe(true);
  });

  it('offers a retry when the list fails to load', async () => {
    signInAs(admin);
    server.use(
      api.query(AdminServicesQuery, () => graphqlError('BACKEND_UNAVAILABLE', 'down'), {
        once: true,
      }),
    );
    const { user } = renderApp('/admin/services');

    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: /^Haircut/ })).toBeInTheDocument();
  });

  it.each([customer, staffUser])('is only for admins ($role)', async (user) => {
    signInAs(user);
    renderApp('/admin/services');

    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});
