import type { AvailabilityQuery, BookingFieldsFragment } from '../../gql/graphql';

export type Booking = BookingFieldsFragment;
export type Slot = AvailabilityQuery['availability']['slots'][number];
/** Value of the staff choice: a staff id or any staff member. */
export const ANY_STAFF = 'any';
