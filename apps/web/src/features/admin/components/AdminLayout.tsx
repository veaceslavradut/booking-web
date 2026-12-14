import { NavLink, Outlet } from 'react-router';
import styles from './AdminLayout.module.css';

const SECTIONS = [
  { to: '/admin/services', label: 'Services' },
  { to: '/admin/staff', label: 'Staff' },
] as const;

/** Shared frame of the admin screens: the section tabs above the current screen. */
export function AdminLayout() {
  return (
    <div className={styles.layout}>
      <nav aria-label="Administration" className={styles.tabs}>
        {SECTIONS.map((section) => (
          <NavLink
            key={section.to}
            to={section.to}
            className={({ isActive }) => (isActive ? `${styles.tab} ${styles.active}` : styles.tab)}
          >
            {section.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
