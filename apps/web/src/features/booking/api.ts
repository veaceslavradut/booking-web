import { graphql } from '../../gql';

export const BookingStaffQuery = graphql(`
  query BookingStaff {
    staff(size: 100) {
      items {
        id
        fullName
        services {
          id
        }
      }
    }
  }
`);

export const BookingCalendarQuery = graphql(`
  query BookingCalendar {
    bookingCalendar {
      timeZone
      today
    }
  }
`);

export const AvailabilityQuery = graphql(`
  query Availability($serviceId: ID!, $staffId: ID, $date: LocalDate!, $timeZone: String) {
    availability(serviceId: $serviceId, staffId: $staffId, date: $date, timeZone: $timeZone) {
      date
      timeZone
      businessTimeZone
      durationMinutes
      slots {
        start
        end
        staff {
          id
          fullName
        }
      }
    }
  }
`);

export const BookingFieldsFragment = graphql(`
  fragment BookingFields on Booking {
    id
    status
    start
    end
    price
    currency
    paymentDeadline
    service {
      id
      name
    }
    staff {
      id
      fullName
    }
  }
`);

export const BookingQuery = graphql(`
  query Booking($id: ID!) {
    booking(id: $id) {
      ...BookingFields
    }
  }
`);

export const CreateBookingMutation = graphql(`
  mutation CreateBooking($input: CreateBookingInput!) {
    createBooking(input: $input) {
      ...BookingFields
    }
  }
`);

export const StartCheckoutMutation = graphql(`
  mutation StartCheckout($bookingId: ID!) {
    startCheckout(bookingId: $bookingId) {
      bookingId
      provider
      status
      amount
      currency
      checkoutUrl
      expiresAt
    }
  }
`);

export const CompleteFakePaymentMutation = graphql(`
  mutation CompleteFakePayment($bookingId: ID!) {
    completeFakePayment(bookingId: $bookingId) {
      ...BookingFields
    }
  }
`);

export const MyBookingsQuery = graphql(`
  query MyBookings($size: Int! = 100) {
    myBookings(size: $size) {
      items {
        ...BookingFields
      }
      pageInfo {
        totalElements
      }
    }
  }
`);

export const CancelBookingMutation = graphql(`
  mutation CancelBooking($id: ID!) {
    cancelBooking(id: $id) {
      ...BookingFields
    }
  }
`);
