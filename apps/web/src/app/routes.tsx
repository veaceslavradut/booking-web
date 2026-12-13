import type { RouteObject } from 'react-router';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { RegisterPage } from '../features/auth/pages/RegisterPage';
import { GuestOnly } from '../features/auth/routes/GuestOnly';
import { RequireRole } from '../features/auth/routes/RequireRole';
import { BookPage } from '../features/booking/pages/BookPage';
import { MyBookingsPage } from '../features/booking/pages/MyBookingsPage';
import { PaymentResultPage } from '../features/booking/pages/PaymentResultPage';
import { PayPage } from '../features/booking/pages/PayPage';
import { HomePage } from '../features/catalog/pages/HomePage';
import { ComingSoonPage } from '../pages/ComingSoonPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RouteErrorPage } from '../pages/RouteErrorPage';
import { AppLayout, type RouteHandle } from './AppLayout';

const title = (value: string): RouteHandle => ({ title: value });

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'book', element: <BookPage />, handle: title('Book an appointment') },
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
          { path: 'bookings', element: <MyBookingsPage />, handle: title('My bookings') },
          { path: 'bookings/:id/pay', element: <PayPage />, handle: title('Payment') },
          {
            path: 'payment/success',
            element: <PaymentResultPage outcome="success" />,
            handle: title('Payment received'),
          },
          {
            path: 'payment/cancelled',
            element: <PaymentResultPage outcome="cancelled" />,
            handle: title('Payment cancelled'),
          },
        ],
      },
      {
        element: <RequireRole roles={['STAFF']} />,
        children: [
          {
            path: 'schedule',
            element: <ComingSoonPage title="My schedule" />,
            handle: title('My schedule'),
          },
        ],
      },
      {
        element: <RequireRole roles={['ADMIN']} />,
        children: [
          {
            path: 'admin',
            element: <ComingSoonPage title="Administration" />,
            handle: title('Administration'),
          },
        ],
      },
      { path: '*', element: <NotFoundPage />, handle: title('Page not found') },
    ],
  },
];
