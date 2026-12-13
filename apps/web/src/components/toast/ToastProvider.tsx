import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ToastContext, type ToastApi, type ToastInput, type ToastTone } from './toastContext';
import styles from './Toast.module.css';

interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
}

const AUTO_DISMISS_MS = 5000;
const MAX_VISIBLE = 3;

/**
 * Shows short notifications. Errors stay until dismissed; others close after a few seconds,
 * but never while the pointer or keyboard focus is on the notifications (WCAG 2.2.1).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [paused, setPaused] = useState(false);
  const nextId = useRef(1);
  const regionRef = useRef<HTMLDivElement>(null);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(({ tone = 'info', message }: ToastInput) => {
    const id = nextId.current++;
    setToasts((current) => [...current.slice(1 - MAX_VISIBLE), { id, tone, message }]);
  }, []);

  // One timer for the oldest auto-dismissing toast; it restarts whenever the list or pause changes.
  const nextToExpire = paused ? undefined : toasts.find((toast) => toast.tone !== 'error');
  useEffect(() => {
    if (!nextToExpire) return;
    const timer = window.setTimeout(() => {
      dismiss(nextToExpire.id);
    }, AUTO_DISMISS_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [nextToExpire, dismiss]);

  // Pause while the pointer or keyboard focus is inside the region.
  useEffect(() => {
    const region = regionRef.current;
    if (!region) return;
    const pause = () => {
      setPaused(true);
    };
    const resume = (event: Event) => {
      const next = event instanceof FocusEvent ? event.relatedTarget : null;
      if (event.type === 'focusout' && next instanceof Node && region.contains(next)) return;
      if (event.type === 'mouseleave' && region.contains(document.activeElement)) return;
      setPaused(false);
    };
    region.addEventListener('mouseenter', pause);
    region.addEventListener('focusin', pause);
    region.addEventListener('mouseleave', resume);
    region.addEventListener('focusout', resume);
    return () => {
      region.removeEventListener('mouseenter', pause);
      region.removeEventListener('focusin', pause);
      region.removeEventListener('mouseleave', resume);
      region.removeEventListener('focusout', resume);
    };
  }, []);

  const api = useMemo<ToastApi>(() => ({ show }), [show]);

  return (
    <ToastContext value={api}>
      {children}
      <div ref={regionRef} role="region" aria-label="Notifications" className={styles.region}>
        {toasts.map((toast) => (
          <div key={toast.id} className={`${styles.toast} ${styles[toast.tone]}`}>
            <p role={toast.tone === 'error' ? 'alert' : 'status'}>{toast.message}</p>
            <button
              type="button"
              className={styles.close}
              aria-label="Dismiss notification"
              onClick={() => {
                dismiss(toast.id);
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
