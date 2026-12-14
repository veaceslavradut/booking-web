/* eslint-disable */
import * as types from './graphql';
import type { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';

/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "\n  fragment AdminServiceFields on Service {\n    id\n    name\n    description\n    durationMinutes\n    price\n    active\n  }\n": typeof types.AdminServiceFieldsFragmentDoc,
    "\n  query AdminServices($size: Int!) {\n    services(includeInactive: true, size: $size) {\n      items {\n        ...AdminServiceFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n": typeof types.AdminServicesDocument,
    "\n  query AdminService($id: ID!) {\n    service(id: $id) {\n      ...AdminServiceFields\n    }\n  }\n": typeof types.AdminServiceDocument,
    "\n  mutation CreateService($input: ServiceInput!) {\n    createService(input: $input) {\n      ...AdminServiceFields\n    }\n  }\n": typeof types.CreateServiceDocument,
    "\n  mutation UpdateService($id: ID!, $input: ServiceInput!) {\n    updateService(id: $id, input: $input) {\n      ...AdminServiceFields\n    }\n  }\n": typeof types.UpdateServiceDocument,
    "\n  mutation DeactivateService($id: ID!) {\n    deactivateService(id: $id)\n  }\n": typeof types.DeactivateServiceDocument,
    "\n  fragment AdminStaffFields on Staff {\n    id\n    fullName\n    active\n    services {\n      id\n      name\n    }\n    workingHours {\n      dayOfWeek\n      startTime\n      endTime\n    }\n  }\n": typeof types.AdminStaffFieldsFragmentDoc,
    "\n  query AdminStaffList($size: Int!) {\n    staff(includeInactive: true, size: $size) {\n      items {\n        ...AdminStaffFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n": typeof types.AdminStaffListDocument,
    "\n  query AdminStaffMember($id: ID!) {\n    staffMember(id: $id) {\n      ...AdminStaffFields\n    }\n  }\n": typeof types.AdminStaffMemberDocument,
    "\n  mutation CreateStaff($input: CreateStaffInput!) {\n    createStaff(input: $input) {\n      ...AdminStaffFields\n    }\n  }\n": typeof types.CreateStaffDocument,
    "\n  mutation UpdateStaff($id: ID!, $input: UpdateStaffInput!) {\n    updateStaff(id: $id, input: $input) {\n      ...AdminStaffFields\n    }\n  }\n": typeof types.UpdateStaffDocument,
    "\n  mutation DeactivateStaff($id: ID!) {\n    deactivateStaff(id: $id)\n  }\n": typeof types.DeactivateStaffDocument,
    "\n  mutation ReplaceWorkingHours($staffId: ID!, $days: [WorkingHoursInput!]!) {\n    replaceWorkingHours(staffId: $staffId, days: $days) {\n      ...AdminStaffFields\n    }\n  }\n": typeof types.ReplaceWorkingHoursDocument,
    "\n  mutation AskAssistant($message: String!, $timeZone: String) {\n    askAssistant(message: $message, timeZone: $timeZone) {\n      interpretedBy\n      interpretation {\n        service {\n          id\n          name\n        }\n        staff {\n          id\n          fullName\n        }\n        date\n        earliest\n        latest\n      }\n      message\n      suggestions {\n        serviceId\n        staff {\n          id\n          fullName\n        }\n        start\n        end\n      }\n    }\n  }\n": typeof types.AskAssistantDocument,
    "\n  fragment SessionUser on User {\n    id\n    email\n    fullName\n    role\n  }\n": typeof types.SessionUserFragmentDoc,
    "\n  query Me {\n    me {\n      ...SessionUser\n    }\n  }\n": typeof types.MeDocument,
    "\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      ...SessionUser\n    }\n  }\n": typeof types.LoginDocument,
    "\n  mutation Register($input: RegisterInput!) {\n    register(input: $input) {\n      ...SessionUser\n    }\n  }\n": typeof types.RegisterDocument,
    "\n  mutation Logout {\n    logout\n  }\n": typeof types.LogoutDocument,
    "\n  query BookingStaff {\n    staff(size: 100) {\n      items {\n        id\n        fullName\n        services {\n          id\n        }\n      }\n    }\n  }\n": typeof types.BookingStaffDocument,
    "\n  query BookingCalendar {\n    bookingCalendar {\n      timeZone\n      today\n    }\n  }\n": typeof types.BookingCalendarDocument,
    "\n  query Availability($serviceId: ID!, $staffId: ID, $date: LocalDate!, $timeZone: String) {\n    availability(serviceId: $serviceId, staffId: $staffId, date: $date, timeZone: $timeZone) {\n      date\n      timeZone\n      businessTimeZone\n      durationMinutes\n      slots {\n        start\n        end\n        staff {\n          id\n          fullName\n        }\n      }\n    }\n  }\n": typeof types.AvailabilityDocument,
    "\n  fragment BookingFields on Booking {\n    id\n    status\n    start\n    end\n    price\n    currency\n    paymentDeadline\n    service {\n      id\n      name\n    }\n    staff {\n      id\n      fullName\n    }\n  }\n": typeof types.BookingFieldsFragmentDoc,
    "\n  query Booking($id: ID!) {\n    booking(id: $id) {\n      ...BookingFields\n    }\n  }\n": typeof types.BookingDocument,
    "\n  mutation CreateBooking($input: CreateBookingInput!) {\n    createBooking(input: $input) {\n      ...BookingFields\n    }\n  }\n": typeof types.CreateBookingDocument,
    "\n  mutation StartCheckout($bookingId: ID!) {\n    startCheckout(bookingId: $bookingId) {\n      bookingId\n      provider\n      status\n      amount\n      currency\n      checkoutUrl\n      expiresAt\n    }\n  }\n": typeof types.StartCheckoutDocument,
    "\n  mutation CompleteFakePayment($bookingId: ID!) {\n    completeFakePayment(bookingId: $bookingId) {\n      ...BookingFields\n    }\n  }\n": typeof types.CompleteFakePaymentDocument,
    "\n  query MyBookings($size: Int! = 100) {\n    myBookings(size: $size) {\n      items {\n        ...BookingFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n": typeof types.MyBookingsDocument,
    "\n  mutation CancelBooking($id: ID!) {\n    cancelBooking(id: $id) {\n      ...BookingFields\n    }\n  }\n": typeof types.CancelBookingDocument,
    "\n  query Services($page: Int! = 0, $size: Int! = 50) {\n    services(page: $page, size: $size) {\n      items {\n        id\n        name\n        description\n        durationMinutes\n        price\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n": typeof types.ServicesDocument,
    "\n  query StaffSchedule($from: LocalDate!, $to: LocalDate!) {\n    myStaffSchedule(from: $from, to: $to) {\n      id\n      status\n      start\n      end\n      service {\n        id\n        name\n      }\n      customer {\n        id\n        fullName\n      }\n    }\n  }\n": typeof types.StaffScheduleDocument,
};
const documents: Documents = {
    "\n  fragment AdminServiceFields on Service {\n    id\n    name\n    description\n    durationMinutes\n    price\n    active\n  }\n": types.AdminServiceFieldsFragmentDoc,
    "\n  query AdminServices($size: Int!) {\n    services(includeInactive: true, size: $size) {\n      items {\n        ...AdminServiceFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n": types.AdminServicesDocument,
    "\n  query AdminService($id: ID!) {\n    service(id: $id) {\n      ...AdminServiceFields\n    }\n  }\n": types.AdminServiceDocument,
    "\n  mutation CreateService($input: ServiceInput!) {\n    createService(input: $input) {\n      ...AdminServiceFields\n    }\n  }\n": types.CreateServiceDocument,
    "\n  mutation UpdateService($id: ID!, $input: ServiceInput!) {\n    updateService(id: $id, input: $input) {\n      ...AdminServiceFields\n    }\n  }\n": types.UpdateServiceDocument,
    "\n  mutation DeactivateService($id: ID!) {\n    deactivateService(id: $id)\n  }\n": types.DeactivateServiceDocument,
    "\n  fragment AdminStaffFields on Staff {\n    id\n    fullName\n    active\n    services {\n      id\n      name\n    }\n    workingHours {\n      dayOfWeek\n      startTime\n      endTime\n    }\n  }\n": types.AdminStaffFieldsFragmentDoc,
    "\n  query AdminStaffList($size: Int!) {\n    staff(includeInactive: true, size: $size) {\n      items {\n        ...AdminStaffFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n": types.AdminStaffListDocument,
    "\n  query AdminStaffMember($id: ID!) {\n    staffMember(id: $id) {\n      ...AdminStaffFields\n    }\n  }\n": types.AdminStaffMemberDocument,
    "\n  mutation CreateStaff($input: CreateStaffInput!) {\n    createStaff(input: $input) {\n      ...AdminStaffFields\n    }\n  }\n": types.CreateStaffDocument,
    "\n  mutation UpdateStaff($id: ID!, $input: UpdateStaffInput!) {\n    updateStaff(id: $id, input: $input) {\n      ...AdminStaffFields\n    }\n  }\n": types.UpdateStaffDocument,
    "\n  mutation DeactivateStaff($id: ID!) {\n    deactivateStaff(id: $id)\n  }\n": types.DeactivateStaffDocument,
    "\n  mutation ReplaceWorkingHours($staffId: ID!, $days: [WorkingHoursInput!]!) {\n    replaceWorkingHours(staffId: $staffId, days: $days) {\n      ...AdminStaffFields\n    }\n  }\n": types.ReplaceWorkingHoursDocument,
    "\n  mutation AskAssistant($message: String!, $timeZone: String) {\n    askAssistant(message: $message, timeZone: $timeZone) {\n      interpretedBy\n      interpretation {\n        service {\n          id\n          name\n        }\n        staff {\n          id\n          fullName\n        }\n        date\n        earliest\n        latest\n      }\n      message\n      suggestions {\n        serviceId\n        staff {\n          id\n          fullName\n        }\n        start\n        end\n      }\n    }\n  }\n": types.AskAssistantDocument,
    "\n  fragment SessionUser on User {\n    id\n    email\n    fullName\n    role\n  }\n": types.SessionUserFragmentDoc,
    "\n  query Me {\n    me {\n      ...SessionUser\n    }\n  }\n": types.MeDocument,
    "\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      ...SessionUser\n    }\n  }\n": types.LoginDocument,
    "\n  mutation Register($input: RegisterInput!) {\n    register(input: $input) {\n      ...SessionUser\n    }\n  }\n": types.RegisterDocument,
    "\n  mutation Logout {\n    logout\n  }\n": types.LogoutDocument,
    "\n  query BookingStaff {\n    staff(size: 100) {\n      items {\n        id\n        fullName\n        services {\n          id\n        }\n      }\n    }\n  }\n": types.BookingStaffDocument,
    "\n  query BookingCalendar {\n    bookingCalendar {\n      timeZone\n      today\n    }\n  }\n": types.BookingCalendarDocument,
    "\n  query Availability($serviceId: ID!, $staffId: ID, $date: LocalDate!, $timeZone: String) {\n    availability(serviceId: $serviceId, staffId: $staffId, date: $date, timeZone: $timeZone) {\n      date\n      timeZone\n      businessTimeZone\n      durationMinutes\n      slots {\n        start\n        end\n        staff {\n          id\n          fullName\n        }\n      }\n    }\n  }\n": types.AvailabilityDocument,
    "\n  fragment BookingFields on Booking {\n    id\n    status\n    start\n    end\n    price\n    currency\n    paymentDeadline\n    service {\n      id\n      name\n    }\n    staff {\n      id\n      fullName\n    }\n  }\n": types.BookingFieldsFragmentDoc,
    "\n  query Booking($id: ID!) {\n    booking(id: $id) {\n      ...BookingFields\n    }\n  }\n": types.BookingDocument,
    "\n  mutation CreateBooking($input: CreateBookingInput!) {\n    createBooking(input: $input) {\n      ...BookingFields\n    }\n  }\n": types.CreateBookingDocument,
    "\n  mutation StartCheckout($bookingId: ID!) {\n    startCheckout(bookingId: $bookingId) {\n      bookingId\n      provider\n      status\n      amount\n      currency\n      checkoutUrl\n      expiresAt\n    }\n  }\n": types.StartCheckoutDocument,
    "\n  mutation CompleteFakePayment($bookingId: ID!) {\n    completeFakePayment(bookingId: $bookingId) {\n      ...BookingFields\n    }\n  }\n": types.CompleteFakePaymentDocument,
    "\n  query MyBookings($size: Int! = 100) {\n    myBookings(size: $size) {\n      items {\n        ...BookingFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n": types.MyBookingsDocument,
    "\n  mutation CancelBooking($id: ID!) {\n    cancelBooking(id: $id) {\n      ...BookingFields\n    }\n  }\n": types.CancelBookingDocument,
    "\n  query Services($page: Int! = 0, $size: Int! = 50) {\n    services(page: $page, size: $size) {\n      items {\n        id\n        name\n        description\n        durationMinutes\n        price\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n": types.ServicesDocument,
    "\n  query StaffSchedule($from: LocalDate!, $to: LocalDate!) {\n    myStaffSchedule(from: $from, to: $to) {\n      id\n      status\n      start\n      end\n      service {\n        id\n        name\n      }\n      customer {\n        id\n        fullName\n      }\n    }\n  }\n": types.StaffScheduleDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 *
 *
 * @example
 * ```ts
 * const query = graphql(`query GetUser($id: ID!) { user(id: $id) { name } }`);
 * ```
 *
 * The query argument is unknown!
 * Please regenerate the types.
 */
export function graphql(source: string): unknown;

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment AdminServiceFields on Service {\n    id\n    name\n    description\n    durationMinutes\n    price\n    active\n  }\n"): (typeof documents)["\n  fragment AdminServiceFields on Service {\n    id\n    name\n    description\n    durationMinutes\n    price\n    active\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminServices($size: Int!) {\n    services(includeInactive: true, size: $size) {\n      items {\n        ...AdminServiceFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n"): (typeof documents)["\n  query AdminServices($size: Int!) {\n    services(includeInactive: true, size: $size) {\n      items {\n        ...AdminServiceFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminService($id: ID!) {\n    service(id: $id) {\n      ...AdminServiceFields\n    }\n  }\n"): (typeof documents)["\n  query AdminService($id: ID!) {\n    service(id: $id) {\n      ...AdminServiceFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateService($input: ServiceInput!) {\n    createService(input: $input) {\n      ...AdminServiceFields\n    }\n  }\n"): (typeof documents)["\n  mutation CreateService($input: ServiceInput!) {\n    createService(input: $input) {\n      ...AdminServiceFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UpdateService($id: ID!, $input: ServiceInput!) {\n    updateService(id: $id, input: $input) {\n      ...AdminServiceFields\n    }\n  }\n"): (typeof documents)["\n  mutation UpdateService($id: ID!, $input: ServiceInput!) {\n    updateService(id: $id, input: $input) {\n      ...AdminServiceFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation DeactivateService($id: ID!) {\n    deactivateService(id: $id)\n  }\n"): (typeof documents)["\n  mutation DeactivateService($id: ID!) {\n    deactivateService(id: $id)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment AdminStaffFields on Staff {\n    id\n    fullName\n    active\n    services {\n      id\n      name\n    }\n    workingHours {\n      dayOfWeek\n      startTime\n      endTime\n    }\n  }\n"): (typeof documents)["\n  fragment AdminStaffFields on Staff {\n    id\n    fullName\n    active\n    services {\n      id\n      name\n    }\n    workingHours {\n      dayOfWeek\n      startTime\n      endTime\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminStaffList($size: Int!) {\n    staff(includeInactive: true, size: $size) {\n      items {\n        ...AdminStaffFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n"): (typeof documents)["\n  query AdminStaffList($size: Int!) {\n    staff(includeInactive: true, size: $size) {\n      items {\n        ...AdminStaffFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminStaffMember($id: ID!) {\n    staffMember(id: $id) {\n      ...AdminStaffFields\n    }\n  }\n"): (typeof documents)["\n  query AdminStaffMember($id: ID!) {\n    staffMember(id: $id) {\n      ...AdminStaffFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateStaff($input: CreateStaffInput!) {\n    createStaff(input: $input) {\n      ...AdminStaffFields\n    }\n  }\n"): (typeof documents)["\n  mutation CreateStaff($input: CreateStaffInput!) {\n    createStaff(input: $input) {\n      ...AdminStaffFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UpdateStaff($id: ID!, $input: UpdateStaffInput!) {\n    updateStaff(id: $id, input: $input) {\n      ...AdminStaffFields\n    }\n  }\n"): (typeof documents)["\n  mutation UpdateStaff($id: ID!, $input: UpdateStaffInput!) {\n    updateStaff(id: $id, input: $input) {\n      ...AdminStaffFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation DeactivateStaff($id: ID!) {\n    deactivateStaff(id: $id)\n  }\n"): (typeof documents)["\n  mutation DeactivateStaff($id: ID!) {\n    deactivateStaff(id: $id)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ReplaceWorkingHours($staffId: ID!, $days: [WorkingHoursInput!]!) {\n    replaceWorkingHours(staffId: $staffId, days: $days) {\n      ...AdminStaffFields\n    }\n  }\n"): (typeof documents)["\n  mutation ReplaceWorkingHours($staffId: ID!, $days: [WorkingHoursInput!]!) {\n    replaceWorkingHours(staffId: $staffId, days: $days) {\n      ...AdminStaffFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation AskAssistant($message: String!, $timeZone: String) {\n    askAssistant(message: $message, timeZone: $timeZone) {\n      interpretedBy\n      interpretation {\n        service {\n          id\n          name\n        }\n        staff {\n          id\n          fullName\n        }\n        date\n        earliest\n        latest\n      }\n      message\n      suggestions {\n        serviceId\n        staff {\n          id\n          fullName\n        }\n        start\n        end\n      }\n    }\n  }\n"): (typeof documents)["\n  mutation AskAssistant($message: String!, $timeZone: String) {\n    askAssistant(message: $message, timeZone: $timeZone) {\n      interpretedBy\n      interpretation {\n        service {\n          id\n          name\n        }\n        staff {\n          id\n          fullName\n        }\n        date\n        earliest\n        latest\n      }\n      message\n      suggestions {\n        serviceId\n        staff {\n          id\n          fullName\n        }\n        start\n        end\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment SessionUser on User {\n    id\n    email\n    fullName\n    role\n  }\n"): (typeof documents)["\n  fragment SessionUser on User {\n    id\n    email\n    fullName\n    role\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Me {\n    me {\n      ...SessionUser\n    }\n  }\n"): (typeof documents)["\n  query Me {\n    me {\n      ...SessionUser\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      ...SessionUser\n    }\n  }\n"): (typeof documents)["\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      ...SessionUser\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation Register($input: RegisterInput!) {\n    register(input: $input) {\n      ...SessionUser\n    }\n  }\n"): (typeof documents)["\n  mutation Register($input: RegisterInput!) {\n    register(input: $input) {\n      ...SessionUser\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation Logout {\n    logout\n  }\n"): (typeof documents)["\n  mutation Logout {\n    logout\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query BookingStaff {\n    staff(size: 100) {\n      items {\n        id\n        fullName\n        services {\n          id\n        }\n      }\n    }\n  }\n"): (typeof documents)["\n  query BookingStaff {\n    staff(size: 100) {\n      items {\n        id\n        fullName\n        services {\n          id\n        }\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query BookingCalendar {\n    bookingCalendar {\n      timeZone\n      today\n    }\n  }\n"): (typeof documents)["\n  query BookingCalendar {\n    bookingCalendar {\n      timeZone\n      today\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Availability($serviceId: ID!, $staffId: ID, $date: LocalDate!, $timeZone: String) {\n    availability(serviceId: $serviceId, staffId: $staffId, date: $date, timeZone: $timeZone) {\n      date\n      timeZone\n      businessTimeZone\n      durationMinutes\n      slots {\n        start\n        end\n        staff {\n          id\n          fullName\n        }\n      }\n    }\n  }\n"): (typeof documents)["\n  query Availability($serviceId: ID!, $staffId: ID, $date: LocalDate!, $timeZone: String) {\n    availability(serviceId: $serviceId, staffId: $staffId, date: $date, timeZone: $timeZone) {\n      date\n      timeZone\n      businessTimeZone\n      durationMinutes\n      slots {\n        start\n        end\n        staff {\n          id\n          fullName\n        }\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment BookingFields on Booking {\n    id\n    status\n    start\n    end\n    price\n    currency\n    paymentDeadline\n    service {\n      id\n      name\n    }\n    staff {\n      id\n      fullName\n    }\n  }\n"): (typeof documents)["\n  fragment BookingFields on Booking {\n    id\n    status\n    start\n    end\n    price\n    currency\n    paymentDeadline\n    service {\n      id\n      name\n    }\n    staff {\n      id\n      fullName\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Booking($id: ID!) {\n    booking(id: $id) {\n      ...BookingFields\n    }\n  }\n"): (typeof documents)["\n  query Booking($id: ID!) {\n    booking(id: $id) {\n      ...BookingFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateBooking($input: CreateBookingInput!) {\n    createBooking(input: $input) {\n      ...BookingFields\n    }\n  }\n"): (typeof documents)["\n  mutation CreateBooking($input: CreateBookingInput!) {\n    createBooking(input: $input) {\n      ...BookingFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation StartCheckout($bookingId: ID!) {\n    startCheckout(bookingId: $bookingId) {\n      bookingId\n      provider\n      status\n      amount\n      currency\n      checkoutUrl\n      expiresAt\n    }\n  }\n"): (typeof documents)["\n  mutation StartCheckout($bookingId: ID!) {\n    startCheckout(bookingId: $bookingId) {\n      bookingId\n      provider\n      status\n      amount\n      currency\n      checkoutUrl\n      expiresAt\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CompleteFakePayment($bookingId: ID!) {\n    completeFakePayment(bookingId: $bookingId) {\n      ...BookingFields\n    }\n  }\n"): (typeof documents)["\n  mutation CompleteFakePayment($bookingId: ID!) {\n    completeFakePayment(bookingId: $bookingId) {\n      ...BookingFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query MyBookings($size: Int! = 100) {\n    myBookings(size: $size) {\n      items {\n        ...BookingFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n"): (typeof documents)["\n  query MyBookings($size: Int! = 100) {\n    myBookings(size: $size) {\n      items {\n        ...BookingFields\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CancelBooking($id: ID!) {\n    cancelBooking(id: $id) {\n      ...BookingFields\n    }\n  }\n"): (typeof documents)["\n  mutation CancelBooking($id: ID!) {\n    cancelBooking(id: $id) {\n      ...BookingFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Services($page: Int! = 0, $size: Int! = 50) {\n    services(page: $page, size: $size) {\n      items {\n        id\n        name\n        description\n        durationMinutes\n        price\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n"): (typeof documents)["\n  query Services($page: Int! = 0, $size: Int! = 50) {\n    services(page: $page, size: $size) {\n      items {\n        id\n        name\n        description\n        durationMinutes\n        price\n      }\n      pageInfo {\n        totalElements\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query StaffSchedule($from: LocalDate!, $to: LocalDate!) {\n    myStaffSchedule(from: $from, to: $to) {\n      id\n      status\n      start\n      end\n      service {\n        id\n        name\n      }\n      customer {\n        id\n        fullName\n      }\n    }\n  }\n"): (typeof documents)["\n  query StaffSchedule($from: LocalDate!, $to: LocalDate!) {\n    myStaffSchedule(from: $from, to: $to) {\n      id\n      status\n      start\n      end\n      service {\n        id\n        name\n      }\n      customer {\n        id\n        fullName\n      }\n    }\n  }\n"];

export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}

export type DocumentType<TDocumentNode extends DocumentNode<any, any>> = TDocumentNode extends DocumentNode<  infer TType,  any>  ? TType  : never;