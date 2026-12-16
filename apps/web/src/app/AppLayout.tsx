import { useEffect, useRef } from 'react';
import { Outlet, useLocation, useMatches, useNavigation } from 'react-router';
import styles from './AppLayout.module.css';
import { Header } from './Header';

const APP_NAME = 'Booking';

/** Route `handle` used for the document title. */
export interface RouteHandle {
  title: string;
}

function isRouteHandle(handle: unknown): handle is RouteHandle {
  return (
    typeof handle === 'object' &&
    handle !== null &&
    typeof (handle as Partial<RouteHandle>).title === 'string'
  );
}

/** Sets the document title from the deepest route that has one. */
function useDocumentTitle() {
  const matches = useMatches();
  const title = matches
    .map((match) => match.handle)
    .filter(isRouteHandle)
    .at(-1)?.title;

  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
  }, [title]);
}

/** Moves focus to the main region after client-side navigation, so screen readers follow. */
function useFocusOnNavigate(target: React.RefObject<HTMLElement | null>) {
  const { pathname } = useLocation();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    target.current?.focus();
  }, [pathname, target]);
}

export function AppLayout() {
  const mainRef = useRef<HTMLElement>(null);
  useDocumentTitle();
  useFocusOnNavigate(mainRef);
  // A page's code chunk is loading (lazy routes): the current page stays until it arrives.
  const loadingPage = useNavigation().state === 'loading';

  return (
    <div className={styles.shell}>
      <a href="#main" className={styles.skipLink}>
        Skip to content
      </a>
      {loadingPage && (
        <div className={styles.progress} role="progressbar" aria-label="Loading page" />
      )}
      <Header />
      <main
        id="main"
        ref={mainRef}
        className={styles.main}
        tabIndex={-1}
        aria-busy={loadingPage || undefined}
      >
        <Outlet />
      </main>
      <footer className={styles.footer}>Demo booking app · React, GraphQL BFF, Spring Boot</footer>
    </div>
  );
}
