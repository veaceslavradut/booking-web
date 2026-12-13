import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from './ToastProvider';
import { useToast, type ToastInput } from './toastContext';

function Trigger({ toast }: { toast: ToastInput }) {
  const { show } = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        show(toast);
      }}
    >
      Notify
    </button>
  );
}

function renderWith(toast: ToastInput) {
  render(
    <ToastProvider>
      <Trigger toast={toast} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
}

describe('ToastProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('announces a status message and closes it after a few seconds', () => {
    renderWith({ tone: 'success', message: 'Saved' });
    expect(screen.getByRole('status')).toHaveTextContent('Saved');

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('keeps errors until they are dismissed', () => {
    renderWith({ tone: 'error', message: 'Failed' });
    expect(screen.getByRole('alert')).toHaveTextContent('Failed');

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Failed')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Failed')).not.toBeInTheDocument();
  });

  it('does not close while the pointer is over the notifications', () => {
    renderWith({ message: 'Hello' });
    const region = screen.getByRole('region', { name: 'Notifications' });

    fireEvent.mouseEnter(region);
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByText('Hello')).toBeInTheDocument();

    fireEvent.mouseLeave(region);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByText('Hello')).not.toBeInTheDocument();
  });
});
