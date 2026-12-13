# Backend integration notes

## Live contract verification

- Docker Compose is running the backend on `http://localhost:8080` using PostgreSQL host port `15432` because local Windows PostgreSQL already occupies `5432`.
- The live `/v3/api-docs` document exposes 19 REST paths and was downloaded for contract inspection.
- Demo profile data and no Stripe key: fake payment provider behavior is available locally; no credentials are required.

## Known gaps

- Backend `docs/backend-notes.md` does not exist in this checkout; this frontend note documents integration findings only.
- Input record fields must remain aligned with live OpenAPI because GraphQL does not transform validation rules automatically.
- Stripe webhook remains backend-only and must not be proxied by the BFF.
- Assistant AI calls are optional and paid; local fallback behavior must be sufficient unless credentials are supplied by the owner.

## Contract source

The live OpenAPI document and backend controllers/DTO records were inspected. The frontend should continue to treat REST Problem Details as the source of HTTP status/detail semantics.
