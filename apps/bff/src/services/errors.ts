/** Input the BFF rejects before calling booking-api. Mapped to BAD_USER_INPUT. */
export class InvalidInputError extends Error {
  override readonly name = 'InvalidInputError';

  constructor(
    message: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** The account was created but signing in right after failed. Mapped to SIGN_IN_REQUIRED. */
export class SignInRequiredError extends Error {
  override readonly name = 'SignInRequiredError';

  constructor(options?: ErrorOptions) {
    super('Your account was created. Please sign in.', options);
  }
}
