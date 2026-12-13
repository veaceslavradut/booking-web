export const typeDefs = /* GraphQL */ `
  """
  ISO-8601 instant in UTC, e.g. "2026-12-13T14:25:04Z".
  """
  scalar DateTime

  """
  Money amount as a string with two fraction digits, e.g. "30.00". Never a float.
  """
  scalar Decimal

  """
  Wall-clock time in 24-hour "HH:mm" format, e.g. "09:30".
  """
  scalar LocalTime

  enum Role {
    ADMIN
    STAFF
    CUSTOMER
  }

  enum DayOfWeek {
    MONDAY
    TUESDAY
    WEDNESDAY
    THURSDAY
    FRIDAY
    SATURDAY
    SUNDAY
  }

  type User {
    id: ID!
    email: String!
    fullName: String!
    role: Role!
    createdAt: DateTime!
  }

  type Service {
    id: ID!
    name: String!
    description: String
    durationMinutes: Int!
    price: Decimal!
    active: Boolean!
  }

  type ServiceSummary {
    id: ID!
    name: String!
    durationMinutes: Int!
  }

  type WorkingHours {
    dayOfWeek: DayOfWeek!
    startTime: LocalTime!
    endTime: LocalTime!
  }

  type Staff {
    id: ID!
    fullName: String!
    active: Boolean!
    services: [ServiceSummary!]!
    workingHours: [WorkingHours!]!
  }

  type PageInfo {
    "Zero-based page index."
    page: Int!
    size: Int!
    totalElements: Int!
    totalPages: Int!
  }

  type ServicePage {
    items: [Service!]!
    pageInfo: PageInfo!
  }

  type StaffPage {
    items: [Staff!]!
    pageInfo: PageInfo!
  }

  input RegisterInput {
    email: String!
    password: String!
    fullName: String!
  }

  input LoginInput {
    email: String!
    password: String!
  }

  input ServiceInput {
    name: String!
    description: String
    durationMinutes: Int!
    price: Decimal!
    active: Boolean
  }

  input CreateStaffInput {
    email: String!
    password: String!
    fullName: String!
    serviceIds: [ID!]!
  }

  input UpdateStaffInput {
    fullName: String!
    active: Boolean!
    serviceIds: [ID!]!
  }

  input WorkingHoursInput {
    dayOfWeek: DayOfWeek!
    startTime: LocalTime!
    endTime: LocalTime!
  }

  type Query {
    "The signed-in user, or null for guests and expired sessions."
    me: User
    "Bookable services. includeInactive requires ADMIN."
    services(includeInactive: Boolean! = false, page: Int! = 0, size: Int! = 20): ServicePage!
    service(id: ID!): Service
    "Staff members. includeInactive requires ADMIN."
    staff(includeInactive: Boolean! = false, page: Int! = 0, size: Int! = 20): StaffPage!
    staffMember(id: ID!): Staff
  }

  type Mutation {
    "Creates a CUSTOMER account and signs it in (sets the session cookie)."
    register(input: RegisterInput!): User!
    "Signs in and sets the httpOnly session cookie."
    login(input: LoginInput!): User!
    "Clears the session cookie. Always succeeds."
    logout: Boolean!
    createService(input: ServiceInput!): Service!
    updateService(id: ID!, input: ServiceInput!): Service!
    deactivateService(id: ID!): Boolean!
    createStaff(input: CreateStaffInput!): Staff!
    updateStaff(id: ID!, input: UpdateStaffInput!): Staff!
    deactivateStaff(id: ID!): Boolean!
    "Replaces the whole weekly schedule of a staff member."
    replaceWorkingHours(staffId: ID!, days: [WorkingHoursInput!]!): Staff!
  }
`;
