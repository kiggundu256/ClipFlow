# ClipFlow mobile API contract

The Android and iOS clients use the same backend and workspace data as the web app. Mobile authentication uses the existing Session table with opaque random bearer tokens; only SHA-256 token hashes are stored in PostgreSQL.

## Authentication

- `POST /api/auth/register` — JSON body: `{ "name": "...", "email": "...", "password": "..." }`. Returns an opaque bearer token and the created workspace.
- `POST /api/auth/login` — JSON body: `{ "email": "...", "password": "..." }`. Returns an opaque bearer token and default workspace.
- `GET /api/auth/me` — requires `Authorization: Bearer <accessToken>`.
- `POST /api/auth/logout` — requires the same bearer header and revokes the session.

Tokens currently use the same 30-day session expiry as the web session. Mobile clients must store tokens only in platform secure storage, clear them on logout, and send them only over HTTPS. A later refresh-token rotation flow should be added before broad public release.

## API response conventions

- JSON requests use `Content-Type: application/json`.
- Authenticated requests send `Authorization: Bearer <accessToken>`.
- Authentication failures return HTTP 401; workspace authorization failures return HTTP 403.
- The server derives workspace access from the authenticated membership; clients must not send a trusted workspace ID for authorization.
- Payment checkout is initiated through `POST /api/billing/checkout`; the backend calculates the configured price and returns a hosted checkout URL. Mobile clients open the URL using the platform browser and refresh entitlement state from `GET /api/auth/me` or the future subscription endpoint after return.

## Mobile application release

Build one Flutter application for Android and iOS. Keep all business rules, publishing credentials, provider secrets, and subscription entitlements on the backend. The mobile client is a presentation and media-capture client, not a separate data system.
