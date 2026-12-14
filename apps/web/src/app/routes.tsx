import { Navigate, type RouteObject } from 'react-router';
import { AdminLayout } from '../features/admin/components/AdminLayout';
import { AdminServicesPage } from '../features/admin/pages/AdminServicesPage';
import { AdminStaffPage } from '../features/admin/pages/AdminStaffPage';
import { NewStaffPage } from '../features/admin/pages/NewStaffPage';
import { ServiceEditorPage } from '../features/admin/pages/ServiceEditorPage';
import { StaffEditorPage } from '../features/admin/pages/StaffEditorPage';
import { AssistantPage } from '../features/assistant/pages/AssistantPage';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { RegisterPage } from '../features/auth/pages/RegisterPage';
import { GuestOnly } from '../features/auth/routes/GuestOnly';
import { RequireRole } from '../features/auth/routes/RequireRole';
import { BookPage } from '../features/booking/pages/BookPage';
import { MyBookingsPage } from '../features/booking/pages/MyBookingsPage';
import { PaymentResultPage } from '../features/booking/pages/PaymentResultPage';
import { PayPage } from '../features/booking/pages/PayPage';
import { HomePage } from '../features/catalog/pages/HomePage';
import { SchedulePage } from '../features/schedule/pages/SchedulePage';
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
          { path: 'assistant', element: <AssistantPage />, handle: title('Smart assistant') },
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
        children: [{ path: 'schedule', element: <SchedulePage />, handle: title('My schedule') }],
      },
      {
        element: <RequireRole roles={['ADMIN']} />,
        children: [
          {
            path: 'admin',
            element: <AdminLayout />,
            children: [
              { index: true, element: <Navigate to="services" replace /> },
              { path: 'services', element: <AdminServicesPage />, handle: title('Services') },
              {
                path: 'services/new',
                element: <ServiceEditorPage />,
                handle: title('New service'),
              },
              {
                path: 'services/:id',
                element: <ServiceEditorPage />,
                handle: title('Edit service'),
              },
              { path: 'staff', element: <AdminStaffPage />, handle: title('Staff') },
              {
                path: 'staff/new',
                element: <NewStaffPage />,
                handle: title('New staff member'),
              },
              {
                path: 'staff/:id',
                element: <StaffEditorPage />,
                handle: title('Edit staff member'),
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage />, handle: title('Page not found') },
    ],
  },
];
