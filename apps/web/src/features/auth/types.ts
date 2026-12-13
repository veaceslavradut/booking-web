import type { Role, SessionUserFragment } from '../../gql/graphql';

export type { Role };
export type SessionUser = SessionUserFragment;

/** Where each role lands after signing in. */
export function homePathFor(role: Role): string {
  switch (role) {
    case 'ADMIN':
      return '/admin';
    case 'STAFF':
      return '/schedule';
    case 'CUSTOMER':
      return '/';
  }
}
