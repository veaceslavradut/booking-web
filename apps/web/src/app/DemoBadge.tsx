import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { DEMO_ACCOUNTS, DEMO_STORAGE_KEY } from '../demo/accounts';
import styles from './DemoBadge.module.css';

/** Starts the demo over: fresh seed data, signed out. */
function resetDemo() {
  try {
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Storage disabled: the data lived in memory and the reload clears it.
  }
  window.location.assign(import.meta.env.BASE_URL);
}

/** Marks a demo-mode build and explains it: mock data in this browser, the demo accounts. */
export function DemoBadge() {
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);

  // Close like a popover: Escape inside it (focus back on the badge), a click outside, or
  // tabbing away.
  useEffect(() => {
    const element = details.current;
    if (!open || !element) return;
    const outside = (target: EventTarget | null) =>
      !(target instanceof Node && element.contains(target));
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || outside(document.activeElement)) {
        return;
      }
      element.open = false;
      element.querySelector('summary')?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (outside(event.target)) element.open = false;
    };
    const onFocusOut = (event: FocusEvent) => {
      // relatedTarget is null when focus leaves the page (e.g. to the address bar): keep it open.
      if (event.relatedTarget && outside(event.relatedTarget)) element.open = false;
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('focusout', onFocusOut);
    };
  }, [open]);

  return (
    <details
      ref={details}
      className={styles.badge}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary className={styles.summary}>Demo mode</summary>
      <div className={styles.panel}>
        <p>
          This demo runs entirely in your browser with sample data. Changes stay on this device and
          payments are simulated.
        </p>
        <p className={styles.heading}>Demo accounts</p>
        <ul className={styles.accounts}>
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.email}>
              <span className={styles.role}>{account.label}</span>
              <span>
                <span className="visually-hidden">Email: </span>
                {account.email}
              </span>
              <span>
                <span className="visually-hidden">Password: </span>
                {account.password}
              </span>
            </li>
          ))}
        </ul>
        <Button variant="secondary" onClick={resetDemo}>
          Reset demo data
        </Button>
      </div>
    </details>
  );
}
