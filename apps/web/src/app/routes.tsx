import type { ComponentType } from 'react';
import { Navigate, type RouteObject } from 'react-router';
import { LoadingState } from '../components/PageState';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { RegisterPage } from '../features/auth/pages/RegisterPage';
import { GuestOnly } from '../features/auth/routes/GuestOnly';
import { RequireRole } from '../features/auth/routes/RequireRole';
import { HomePage } from '../features/catalog/pages/HomePage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RouteErrorPage } from '../pages/RouteErrorPage';
import { AppLayout, type RouteHandle } from './AppLayout';

/*
 * Code splitting: the landing page and sign-in/registration are in the main bundle; every page
 * behind a role is its own chunk, loaded on first visit (the router keeps the current page and
 * AppLayout shows a progress bar meanwhile). The role guards are components, so they run once
 * the chunk is there: someone without the role downloads the chunk (all of it is public code
 * anyway) and is then redirected.
 */
export const lazyPages = {
  book: () => import('../features/booking/pages/BookPage').then((m) => m.BookPage),
  assistant: () => import('../features/assistant/pages/AssistantPage').then((m) => m.AssistantPage),
  myBookings: () =>
    import('../features/booking/pages/MyBookingsPage').then((m) => m.MyBookingsPage),
  pay: () => import('../features/booking/pages/PayPage').then((m) => m.PayPage),
  paymentSuccess: () =>
    import('../features/booking/pages/PaymentResultPage').then((m) => m.PaymentSuccessPage),
  paymentCancelled: () =>
    import('../features/booking/pages/PaymentResultPage').then((m) => m.PaymentCancelledPage),
  schedule: () => import('../features/schedule/pages/SchedulePage').then((m) => m.SchedulePage),
  adminLayout: () => import('../features/admin/components/AdminLayout').then((m) => m.AdminLayout),
  adminServices: () =>
    import('../features/admin/pages/AdminServicesPage').then((m) => m.AdminServicesPage),
  serviceEditor: () =>
    import('../features/admin/pages/ServiceEditorPage').then((m) => m.ServiceEditorPage),
  adminStaff: () => import('../features/admin/pages/AdminStaffPage').then((m) => m.AdminStaffPage),
  newStaff: () => import('../features/admin/pages/NewStaffPage').then((m) => m.NewStaffPage),
  staffEditor: () =>
    import('../features/admin/pages/StaffEditorPage').then((m) => m.StaffEditorPage),
} satisfies Record<string, () => Promise<ComponentType>>;

const lazyPage = (load: () => Promise<ComponentType>) => async () => ({
  Component: await load(),
});

const title = (value: string): RouteHandle => ({ title: value });

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    // Last resort, when AppLayout itself fails.
    errorElement: <RouteErrorPage />,
    children: [
      {
        // Page errors (including a chunk that fails to load) and the deep-link loading state
        // render inside AppLayout's <main>, with the header still there.
        errorElement: <RouteErrorPage />,
        hydrateFallbackElement: <LoadingState />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'book', lazy: lazyPage(lazyPages.book), handle: title('Book an appointment') },
          {
            element: <GuestOnly />,
            children: [
              { path: 'login', element: <LoginPage />, handle: title('Sign in') },
              { path: 'register', element: <RegisterPage />, handle: title('Create account') },
            ],
          },
          {
            element: <RequireRole roles={['CUSTOMER']} />,
            children: [
              {
                path: 'assistant',
                lazy: lazyPage(lazyPages.assistant),
                handle: title('Smart assistant'),
              },
              {
                path: 'bookings',
                lazy: lazyPage(lazyPages.myBookings),
                handle: title('My bookings'),
              },
              {
                path: 'bookings/:id/pay',
                lazy: lazyPage(lazyPages.pay),
                handle: title('Payment'),
              },
              {
                path: 'payment/success',
                lazy: lazyPage(lazyPages.paymentSuccess),
                handle: title('Payment received'),
              },
              {
                path: 'payment/cancelled',
                lazy: lazyPage(lazyPages.paymentCancelled),
                handle: title('Payment cancelled'),
              },
            ],
          },
          {
            element: <RequireRole roles={['STAFF']} />,
            children: [
              {
                path: 'schedule',
                lazy: lazyPage(lazyPages.schedule),
                handle: title('My schedule'),
              },
            ],
          },
          {
            element: <RequireRole roles={['ADMIN']} />,
            children: [
              {
                path: 'admin',
                lazy: lazyPage(lazyPages.adminLayout),
                children: [
                  { index: true, element: <Navigate to="services" replace /> },
                  {
                    path: 'services',
                    lazy: lazyPage(lazyPages.adminServices),
                    handle: title('Services'),
                  },
                  {
                    path: 'services/new',
                    lazy: lazyPage(lazyPages.serviceEditor),
                    handle: title('New service'),
                  },
                  {
                    path: 'services/:id',
                    lazy: lazyPage(lazyPages.serviceEditor),
                    handle: title('Edit service'),
                  },
                  {
                    path: 'staff',
                    lazy: lazyPage(lazyPages.adminStaff),
                    handle: title('Staff'),
                  },
                  {
                    path: 'staff/new',
                    lazy: lazyPage(lazyPages.newStaff),
                    handle: title('New staff member'),
                  },
                  {
                    path: 'staff/:id',
                    lazy: lazyPage(lazyPages.staffEditor),
                    handle: title('Edit staff member'),
                  },
                ],
              },
            ],
          },
          { path: '*', element: <NotFoundPage />, handle: title('Page not found') },
        ],
      },
    ],
  },
];
