# Proposed GraphQL schema and REST mapping

## Initial schema

```graphql
scalar Date
scalar DateTime
scalar Long

interface Node {
  id: ID!
}

type Service implements Node {
  id: ID!
  name: String!
  description: String
  durationMinutes: Int!
  price: Decimal!
  active: Boolean!
}

type Staff implements Node {
  id: ID!
  fullName: String!
  active: Boolean!
  services: [ServiceSummary!]!
  workingHours: [WorkingHours!]!
}

type WorkingHours {
  dayOfWeek: String!
  startTime: String!
  endTime: String!
}

type Availability {
  serviceId: ID!
  staffId: ID!
  date: Date!
  timeZone: String!
  slots: [Slot!]!
}

type Slot {
  startAt: DateTime!
  endAt: DateTime!
}

type Booking implements Node {
  id: ID!
  status: String!
  service: ServiceSummary!
  staff: StaffSummary!
  customer: CustomerSummary!
  startAt: DateTime!
  endAt: DateTime!
  price: Decimal!
  currency: String!
  paymentDeadline: DateTime
  createdAt: DateTime!
}

type PageInfo {
  page: Int!
  size: Int!
  totalElements: Long!
  totalPages: Int!
}

type ServicePage { items: [Service!]!; pageInfo: PageInfo! }
type StaffPage { items: [Staff!]!; pageInfo: PageInfo! }
type BookingPage { items: [Booking!]!; pageInfo: PageInfo! }

type AuthPayload { token: String! }
type Checkout { sessionId: String!; url: String; status: String! }

type Query {
  me: User
  services(includeInactive: Boolean = false, page: Int = 0, size: Int = 20): ServicePage!
  service(id: ID!): Service
  staff(includeInactive: Boolean = false, page: Int = 0, size: Int = 20): StaffPage!
  staffMember(id: ID!): Staff
  availability(serviceId: ID!, staffId: ID!, date: Date!, timeZone: String): Availability!
  booking(id: ID!): Booking
  myBookings(page: Int = 0, size: Int = 20): BookingPage!
  myStaffSchedule(from: Date!, to: Date!): [Booking!]!
}

type Mutation {
  register(input: RegisterInput!): User!
  login(input: LoginInput!): AuthPayload!
  createService(input: ServiceInput!): Service!
  updateService(id: ID!, input: ServiceInput!): Service!
  deactivateService(id: ID!): Boolean!
  createStaff(input: CreateStaffInput!): Staff!
  updateStaff(id: ID!, input: UpdateStaffInput!): Staff!
  deactivateStaff(id: ID!): Boolean!
  replaceWorkingHours(staffId: ID!, input: WeeklyScheduleInput!): Staff!
  createBooking(input: CreateBookingInput!): Booking!
  cancelBooking(id: ID!): Booking!
  startCheckout(bookingId: ID!): Checkout!
  completeFakeCheckout(sessionId: String!): Checkout!
  askAssistant(message: String!): AssistantResult!
}
```

## REST mapping

| GraphQL field/mutation                                                 | REST endpoint                                                                    |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `register`                                                             | `POST /api/auth/register`                                                        |
| `login`                                                                | `POST /api/auth/login`                                                           |
| `me`                                                                   | `GET /api/users/me`                                                              |
| `services`, `service`                                                  | `GET /api/services`, `GET /api/services/{id}`                                    |
| `createService`, `updateService`, `deactivateService`                  | `POST /api/services`, `PUT /api/services/{id}`, `DELETE /api/services/{id}`      |
| `staff`, `staffMember`                                                 | `GET /api/staff`, `GET /api/staff/{id}`                                          |
| `createStaff`, `updateStaff`, `deactivateStaff`, `replaceWorkingHours` | matching `POST`, `PUT`, `DELETE`, and `/working-hours` routes under `/api/staff` |
| `availability`                                                         | `GET /api/availability`                                                          |
| `myBookings`, `booking`                                                | `GET /api/bookings/me`, `GET /api/bookings/{id}`                                 |
| `createBooking`, `cancelBooking`                                       | `POST /api/bookings`, `POST /api/bookings/{id}/cancel`                           |
| `myStaffSchedule`                                                      | `GET /api/staff/me/bookings`                                                     |
| `startCheckout`                                                        | `POST /api/bookings/{id}/payment`                                                |
| `completeFakeCheckout`                                                 | `POST /api/payments/fake/{sessionId}/complete`                                   |
| `askAssistant`                                                         | `POST /api/assistant/book`                                                       |

## Live OpenAPI verification

The backend compose stack is running and `/v3/api-docs` exposes 19 paths. Verified response and input details include:

- `AvailabilityResponse`: fields are `serviceId`, `staffId`, `date`, `businessTimeZone`, `timeZone`, `durationMinutes`, and `slots`; each slot uses `start` and `end`.
- `BookingResponse`: REST fields are `start` and `end`, with payment deadline and creation timestamps.
- `CheckoutResponse`: use `paymentId`, `bookingId`, `provider`, `status`, `amount`, `currency`, `checkoutUrl`, and `expiresAt`.
- `WorkingHoursResponse/Request`: weekdays are enum values `MONDAY` through `SUNDAY`; schedule replacement sends `{ days: [...] }`.
- `ServiceOfferingRequest`: `name`, `durationMinutes`, and `price` are required; `description` and `active` are optional.
- `CreateStaffRequest`: requires `email`, `password`, `fullName`, and `serviceIds`; `UpdateStaffRequest` requires `fullName`, `active`, and `serviceIds`.
- `AssistantRequest`: requires `message` and optionally `timeZone`; the response contains provider, interpretation, message, and suggestions.
- Pagination returns `content`, `page`, `size`, `totalElements`, and `totalPages`.

## Backend/document gaps

- `docs/backend-notes.md` is absent from the backend checkout.
- Live OpenAPI verification is complete, but future backend DTO changes must keep the GraphQL plan and BFF adapter synchronized.
- The proposed GraphQL schema should preserve REST RFC 7807 errors and pass the backend JWT through the BFF rather than accepting credentials in GraphQL cookies.
- Stripe webhook calls remain backend-only; the BFF should not expose or proxy the webhook. The fake checkout endpoint is demo-only.
