import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { config } from '../config';
import { useToast } from '../components/toast/toastContext';
import { useAuth } from '../features/auth/authContext';
import type { Role } from '../features/auth/types';
import { DemoBadge } from './DemoBadge';
import styles from './Header.module.css';

/** 'guest' means signed out. */
type Audience = Role | 'guest';

const NAV_ITEMS: readonly { to: string; label: string; roles: readonly Audience[] | 'all' }[] = [
  { to: '/', label: 'Services', roles: 'all' },
  { to: '/book', label: 'Book', roles: ['guest', 'CUSTOMER'] },
  { to: '/assistant', label: 'Assistant', roles: ['CUSTOMER'] },
  { to: '/bookings', label: 'My bookings', roles: ['CUSTOMER'] },
  { to: '/schedule', label: 'Schedule', roles: ['STAFF'] },
  { to: '/admin', label: 'Admin', roles: ['ADMIN'] },
];

const ROLE_LABELS: Record<Role, string> = { ADMIN: 'Admin', STAFF: 'Staff', CUSTOMER: 'Customer' };

export function Header() {
  const auth = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = auth;
  const [signingOut, setSigningOut] = useState(false);

  const audience: Audience = user?.role ?? 'guest';
  const items = NAV_ITEMS.filter((item) => item.roles === 'all' || item.roles.includes(audience));

  async function signOut() {
    setSigningOut(true);
    const error = await auth.signOut();
    setSigningOut(false);
    if (error) {
      toast.show({ tone: 'error', message: error.message });
      return;
    }
    toast.show({ tone: 'success', message: 'You have been signed out.' });
    void navigate('/');
  }

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <Link to="/" className={styles.home}>
            Booking
          </Link>
          {config.demoMode && <DemoBadge />}
        </div>
        <nav aria-label="Main" className={styles.nav}>
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                isActive ? `${styles.link} ${styles.active}` : styles.link
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.account}>
          {user ? (
            <>
              <span className={styles.user}>
                <span className={styles.name}>{user.fullName}</span>
                <span className={styles.role}>{ROLE_LABELS[user.role]}</span>
              </span>
              <Button
                variant="ghost"
                loading={signingOut}
                onClick={() => {
                  void signOut();
                }}
              >
                Sign out
              </Button>
            </>
          ) : (
            auth.status !== 'loading' && (
              <>
                <Link to="/login" className={styles.link}>
                  Sign in
                </Link>
                <Link to="/register" className={styles.cta}>
                  Register
                </Link>
              </>
            )
          )}
        </div>
      </div>
    </header>
  );
}
