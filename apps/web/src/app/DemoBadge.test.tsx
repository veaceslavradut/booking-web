import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_ACCOUNTS, DEMO_STORAGE_KEY } from '../demo/accounts';
import { DemoBadge } from './DemoBadge';

function renderBadge() {
  const user = userEvent.setup();
  render(
    <>
      <button type="button">Before</button>
      <DemoBadge />
      <button type="button">After</button>
    </>,
  );
  const summary = screen.getByText('Demo mode');
  const details = summary.closest('details');
  if (!details) throw new Error('The badge is not a <details> element');
  return { user, summary, details };
}

async function openBadge() {
  const view = renderBadge();
  await view.user.click(view.summary);
  await waitFor(() => {
    expect(view.details).toHaveAttribute('open');
  });
  return view;
}

const resetButton = () => screen.getByRole('button', { name: 'Reset demo data' });

describe('DemoBadge', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('opens on click and lists the demo accounts with labelled credentials', async () => {
    const { user, summary, details } = renderBadge();
    expect(details).not.toHaveAttribute('open');

    await user.click(summary);
    await waitFor(() => {
      expect(details).toHaveAttribute('open');
    });

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(DEMO_ACCOUNTS.length);
    DEMO_ACCOUNTS.forEach((account, index) => {
      const row = rows[index];
      expect(row).toHaveTextContent(account.label);
      expect(row).toHaveTextContent(`Email: ${account.email}`);
      expect(row).toHaveTextContent(`Password: ${account.password}`);
    });
  });

  it('closes on Escape while focus is inside and returns focus to the badge', async () => {
    const { user, summary, details } = await openBadge();
    act(() => {
      resetButton().focus();
    });

    await user.keyboard('{Escape}');

    expect(details).not.toHaveAttribute('open');
    expect(summary).toHaveFocus();
  });

  it('ignores Escape while focus is elsewhere on the page', async () => {
    const { user, details } = renderBadge();
    const before = screen.getByRole('button', { name: 'Before' });
    act(() => {
      before.focus();
      details.open = true;
    });
    await waitFor(() => {
      expect(details).toHaveAttribute('open');
    });

    await user.keyboard('{Escape}');

    expect(details).toHaveAttribute('open');
    expect(before).toHaveFocus();
  });

  it('closes on a pointer press outside, not inside', async () => {
    const { details } = await openBadge();

    fireEvent.pointerDown(screen.getByText(/runs entirely in your browser/));
    expect(details).toHaveAttribute('open');

    fireEvent.pointerDown(document.body);
    expect(details).not.toHaveAttribute('open');
  });

  it('closes when focus moves out of it', async () => {
    const { user, details } = await openBadge();
    act(() => {
      resetButton().focus();
    });

    await user.tab();

    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    expect(details).not.toHaveAttribute('open');
  });

  it('resets the demo data and reloads the app', async () => {
    window.localStorage.setItem(DEMO_STORAGE_KEY, '{"version":1}');
    window.localStorage.setItem('other-key', 'kept');
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      assign,
    } as Partial<Location> as Location);
    const { user } = await openBadge();

    await user.click(resetButton());

    expect(window.localStorage.getItem(DEMO_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem('other-key')).toBe('kept');
    expect(assign).toHaveBeenCalledWith('/');
  });
});
