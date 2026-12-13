export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  /** ISO-8601 instant in UTC, e.g. "2026-12-13T14:25:04Z". */
  DateTime: { input: unknown; output: unknown; }
  /** Money amount as a string with two fraction digits, e.g. "30.00". Never a float. */
  Decimal: { input: unknown; output: unknown; }
  /** Wall-clock time in 24-hour "HH:mm" format, e.g. "09:30". */
  LocalTime: { input: unknown; output: unknown; }
};

export type CreateStaffInput = {
  email: Scalars['String']['input'];
  fullName: Scalars['String']['input'];
  password: Scalars['String']['input'];
  serviceIds: Array<Scalars['ID']['input']>;
};

export type DayOfWeek =
  | 'FRIDAY'
  | 'MONDAY'
  | 'SATURDAY'
  | 'SUNDAY'
  | 'THURSDAY'
  | 'TUESDAY'
  | 'WEDNESDAY';

/**
 * Values of extensions.code on errors returned by this API. Not used as a field type; it
 * documents the contract so clients can generate a type for it.
 */
export type ErrorCode =
  /** booking-api is unreachable or timed out. Retrying later may help. */
  | 'BACKEND_UNAVAILABLE'
  /** Invalid input. extensions.fieldErrors maps field names to messages when available. */
  | 'BAD_USER_INPUT'
  /** The operation conflicts with the current state, e.g. a slot that was just taken. */
  | 'CONFLICT'
  /** The signed-in user's role may not perform this operation. */
  | 'FORBIDDEN'
  | 'INTERNAL_SERVER_ERROR'
  | 'NOT_FOUND'
  /** register created the account, but signing in afterwards failed. Ask the user to sign in. */
  | 'SIGN_IN_REQUIRED'
  | 'TOO_MANY_REQUESTS'
  /** Wrong credentials, or the session is missing or expired. */
  | 'UNAUTHENTICATED';

export type LoginInput = {
  email: Scalars['String']['input'];
  password: Scalars['String']['input'];
};

export type Mutation = {
  __typename?: 'Mutation';
  createService: Service;
  createStaff: Staff;
  deactivateService: Scalars['Boolean']['output'];
  deactivateStaff: Scalars['Boolean']['output'];
  /** Signs in and sets the httpOnly session cookie. */
  login: User;
  /** Clears the session cookie. Always succeeds. */
  logout: Scalars['Boolean']['output'];
  /** Creates a CUSTOMER account and signs it in (sets the session cookie). */
  register: User;
  /** Replaces the whole weekly schedule of a staff member. */
  replaceWorkingHours: Staff;
  updateService: Service;
  updateStaff: Staff;
};


export type MutationCreateServiceArgs = {
  input: ServiceInput;
};


export type MutationCreateStaffArgs = {
  input: CreateStaffInput;
};


export type MutationDeactivateServiceArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeactivateStaffArgs = {
  id: Scalars['ID']['input'];
};


export type MutationLoginArgs = {
  input: LoginInput;
};


export type MutationRegisterArgs = {
  input: RegisterInput;
};


export type MutationReplaceWorkingHoursArgs = {
  days: Array<WorkingHoursInput>;
  staffId: Scalars['ID']['input'];
};


export type MutationUpdateServiceArgs = {
  id: Scalars['ID']['input'];
  input: ServiceInput;
};


export type MutationUpdateStaffArgs = {
  id: Scalars['ID']['input'];
  input: UpdateStaffInput;
};

export type PageInfo = {
  __typename?: 'PageInfo';
  /** Zero-based page index. */
  page: Scalars['Int']['output'];
  size: Scalars['Int']['output'];
  totalElements: Scalars['Int']['output'];
  totalPages: Scalars['Int']['output'];
};

export type Query = {
  __typename?: 'Query';
  /** The signed-in user, or null for guests and expired sessions. */
  me?: Maybe<User>;
  service?: Maybe<Service>;
  /** Bookable services. includeInactive requires ADMIN. */
  services: ServicePage;
  /** Staff members. includeInactive requires ADMIN. */
  staff: StaffPage;
  staffMember?: Maybe<Staff>;
};


export type QueryServiceArgs = {
  id: Scalars['ID']['input'];
};


export type QueryServicesArgs = {
  includeInactive?: Scalars['Boolean']['input'];
  page?: Scalars['Int']['input'];
  size?: Scalars['Int']['input'];
};


export type QueryStaffArgs = {
  includeInactive?: Scalars['Boolean']['input'];
  page?: Scalars['Int']['input'];
  size?: Scalars['Int']['input'];
};


export type QueryStaffMemberArgs = {
  id: Scalars['ID']['input'];
};

export type RegisterInput = {
  email: Scalars['String']['input'];
  fullName: Scalars['String']['input'];
  password: Scalars['String']['input'];
};

export type Role =
  | 'ADMIN'
  | 'CUSTOMER'
  | 'STAFF';

export type Service = {
  __typename?: 'Service';
  active: Scalars['Boolean']['output'];
  description?: Maybe<Scalars['String']['output']>;
  durationMinutes: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  price: Scalars['Decimal']['output'];
};

export type ServiceInput = {
  active?: InputMaybe<Scalars['Boolean']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  durationMinutes: Scalars['Int']['input'];
  name: Scalars['String']['input'];
  price: Scalars['Decimal']['input'];
};

export type ServicePage = {
  __typename?: 'ServicePage';
  items: Array<Service>;
  pageInfo: PageInfo;
};

export type ServiceSummary = {
  __typename?: 'ServiceSummary';
  durationMinutes: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type Staff = {
  __typename?: 'Staff';
  active: Scalars['Boolean']['output'];
  fullName: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  services: Array<ServiceSummary>;
  workingHours: Array<WorkingHours>;
};

export type StaffPage = {
  __typename?: 'StaffPage';
  items: Array<Staff>;
  pageInfo: PageInfo;
};

export type UpdateStaffInput = {
  active: Scalars['Boolean']['input'];
  fullName: Scalars['String']['input'];
  serviceIds: Array<Scalars['ID']['input']>;
};

export type User = {
  __typename?: 'User';
  createdAt: Scalars['DateTime']['output'];
  email: Scalars['String']['output'];
  fullName: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  role: Role;
};

export type WorkingHours = {
  __typename?: 'WorkingHours';
  dayOfWeek: DayOfWeek;
  endTime: Scalars['LocalTime']['output'];
  startTime: Scalars['LocalTime']['output'];
};

export type WorkingHoursInput = {
  dayOfWeek: DayOfWeek;
  endTime: Scalars['LocalTime']['input'];
  startTime: Scalars['LocalTime']['input'];
};
