import { screen, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ServicesQuery } from '../api';
import { api, graphqlError, servicesReturn } from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';

describe('HomePage', () => {
  it('lists services with duration and price', async () => {
    renderApp('/');

    const list = await screen.findByRole('list');
    const cards = within(list).getAllByRole('article');
    expect(cards).toHaveLength(2);
    const [first, second] = cards.map((card) => within(card));
    expect(first?.getByRole('heading', { name: 'Haircut' })).toBeInTheDocument();
    expect(first?.getByText('45 min')).toBeInTheDocument();
    expect(first?.getByText('€30.00')).toBeInTheDocument();
    expect(second?.getByText('1 h 30 min')).toBeInTheDocument();
  });

  it('shows an empty state', async () => {
    server.use(servicesReturn([]));
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'No services yet' })).toBeInTheDocument();
  });

  it('shows an error with a working retry', async () => {
    let calls = 0;
    server.use(
      api.query(ServicesQuery, () => {
        calls += 1;
        return calls === 1
          ? graphqlError('BACKEND_UNAVAILABLE', 'down')
          : HttpResponse.json({
              data: {
                services: {
                  items: [
                    {
                      id: '9',
                      name: 'Beard trim',
                      description: null,
                      durationMinutes: 20,
                      price: '15.00',
                    },
                  ],
                  pageInfo: { totalElements: 1 },
                },
              },
            });
      }),
    );
    const { user } = renderApp('/');

    expect(
      await screen.findByRole('heading', { name: 'Could not load services' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Beard trim' })).toBeInTheDocument();
  });
});
