# Backend integration notes

## Known gaps

- The frontend repository did not exist when this note was created, so no frontend-specific CLAUDE.md or `.claude/agents` instructions were available.
- The backend's `docs/backend-notes.md` does not exist in this checkout; this file is the frontend integration note and must not be confused with the backend repository document.
- Docker Desktop was not running when inspected, so `/v3/api-docs` could not be queried against a live compose stack.
- Stripe, Anthropic, and real email credentials are not needed for scaffold validation. Keep provider-specific behavior in environment configuration.

## Contract source

The controllers and DTO records under `booking-api/src/main/java/dev/radut/booking` were inspected directly. REST endpoint details and field shapes must be revalidated against `/v3/api-docs` when Docker is available.
