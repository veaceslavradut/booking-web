import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AppProviders } from './app/AppProviders';
import { routes } from './app/routes';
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
