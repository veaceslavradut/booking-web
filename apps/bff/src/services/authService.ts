import type {
  BookingApi,
  BookingApiFactory,
  CallerContext,
  LoginDto,
  RegisterDto,
} from '../clients/bookingApi/client.js';
import { BookingApiError } from '../clients/bookingApi/errors.js';
import type { SessionStore } from '../session.js';
import { SignInRequiredError } from './errors.js';
import { toUser } from './mappers.js';
import type { UserModel } from './models.js';

export interface AuthService {
  /** Current user, or null for guests. Clears the session if booking-api rejects the token. */
  me(): Promise<UserModel | null>;
  login(credentials: LoginDto): Promise<UserModel>;
  /** Registers a CUSTOMER and signs them in. */
  register(input: RegisterDto): Promise<UserModel>;
  logout(): Promise<true>;
}

export interface AuthServiceDeps {
  /** Client bound to the current caller (cookie token, client IP). */
  api: BookingApi;
  /**
   * Client without the session token. Login and registration never send the cookie token:
   * booking-api rejects any request with a stale token, and a failed login must not end a
   * valid session.
   */
  anonymousApi: BookingApi;
  factory: BookingApiFactory;
  caller: CallerContext;
  session: SessionStore;
}

export function createAuthService({
  api,
  anonymousApi,
  factory,
  caller,
  session,
}: AuthServiceDeps): AuthService {
  async function signIn(credentials: LoginDto): Promise<UserModel> {
    const auth = await anonymousApi.login(credentials);
    // Load the profile with the new token before setting the cookie, so a failure leaves no session.
    const user = await factory
      .forCaller({ clientIp: caller.clientIp, token: auth.accessToken })
      .me();
    await session.start(auth.accessToken, auth.expiresIn);
    return toUser(user);
  }

  return {
    async me() {
      if (!caller.token) return null;
      try {
        return toUser(await api.me());
      } catch (error) {
        // The client already cleared the cookie via onUnauthorized.
        if (error instanceof BookingApiError && error.status === 401) return null;
        throw error;
      }
    },

    login: signIn,

    async register(input) {
      await anonymousApi.register(input);
      try {
        return await signIn({ email: input.email, password: input.password });
      } catch (error) {
        // The account exists now; retrying register would fail with 409.
        throw new SignInRequiredError({ cause: error });
      }
    },

    async logout() {
      // booking-api JWTs are stateless; dropping the cookie ends the session for this browser.
      await session.clear();
      return true;
    },
  };
}
