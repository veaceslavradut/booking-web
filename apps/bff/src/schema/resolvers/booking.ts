import type { MutationResolvers, QueryResolvers } from '../generated/resolvers-types.js';

export const bookingQueries: QueryResolvers = {
  bookingCalendar: (_parent, _args, { bookings }) => bookings.calendar(),
  availability: (_parent, args, { bookings }) => bookings.availability(args),
  booking: (_parent, { id }, { bookings }) => bookings.getBooking(id),
  myBookings: (_parent, args, { bookings }) => bookings.myBookings(args),
  myStaffSchedule: (_parent, args, { bookings }) => bookings.staffSchedule(args),
};

export const bookingMutations: MutationResolvers = {
  createBooking: (_parent, { input }, { bookings }) => bookings.createBooking(input),
  cancelBooking: (_parent, { id }, { bookings }) => bookings.cancelBooking(id),
  startCheckout: (_parent, { bookingId }, { bookings }) => bookings.startCheckout(bookingId),
  completeFakePayment: (_parent, { bookingId }, { bookings }) =>
    bookings.completeFakePayment(bookingId),
};
