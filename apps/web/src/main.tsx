import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AppProviders } from './app/AppProviders';
import { routes } from './app/routes';
import { reloadForNewVersion } from './lib/chunkErrors';
import './styles/global.css';

async function bootstrap() {
  // Statically replaced at build time, so other builds leave out the demo backend and MSW.
  if (import.meta.env.VITE_DEMO_MODE === 'true') {
    try {
      const { startDemo } = await import('./demo/browser');
      await startDemo();
    } catch (error) {
      // Render anyway: requests then fail and every page shows its error state.
      console.error('Could not start the demo backend', error);
    }
  }

  const container = document.getElementById('root');
  if (!container) throw new Error('Root element #root was not found');

  // A page chunk from an older deploy is gone: load the new version once. Without
  // preventDefault the import still rejects, so a second failure shows RouteErrorPage.
  window.addEventListener('vite:preloadError', () => {
    reloadForNewVersion();
  });

  const router = createBrowserRouter(routes);

  createRoot(container).render(
    <StrictMode>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </StrictMode>,
  );
}

void bootstrap();
