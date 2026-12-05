# Current frontend API contract

Implemented source of truth: backend routes/api.php and routes/api/ domain files; frontend src/api domain adapters, Zod schemas, tests and actual callers. Historical draft routes are archived, not current contracts.

- API base includes /api/v1. Staff endpoints scoped under /hotels/{hotel}; platform and public guest endpoints separate.
- Sanctum SPA uses /sanctum/csrf-cookie and /auth/spa-login; bearer uses /auth/login. /auth/me returns session/property identity. Preserve shared http.ts credential/CSRF and expiry handling.
- IDs are opaque strings at frontend boundaries; nullable room/guest relationships are valid. Hotel-local date-only strings use YYYY-MM-DD; stay ranges are checkout-exclusive. Amounts use backend minor units and currency; do not invent totals.
- Preserve actual response envelopes, camelCase keys, enum semantics, nullable fields, meta and pagination. Validate with existing Zod patterns; do not force hypothetical legacy shape.
- Live routes have dedicated adapters in many domains. Legacy src/api/index.ts generic adapter still mixes mock methods; verify actual route wiring and don't use it as authority for live operations.
- Booking routes include create, additional rooms, assign, check-in/out and cancel-direct. Consolidated billing uses consolidated-bill, consolidated-payment-preview and consolidated-payments. Consult backend exact methods, payloads and permissions before changing.
- Handle validation field errors, denied access, 409 conflicts, throttling and network/server failures distinctly; preserve request IDs, don't expose raw internals.
- Every live query/mutation scopes hotel and relevant ID, date/filter, page and permission. Exact detail links fetch by ID. Invalidate affected detail and summary caches after confirmed mutations.
- Idempotent retry must reuse frozen input/key on uncertain result. Reconcile non-idempotent uncertain results before retry. Never replace errors with mock data or inferred success.
- Verify frontend/backward compatibility and test both sides for changed API shape. A staff payment record is not independent bank verification.

See [backend API contracts](https://github.com/tolitz22/friendship-on-hotel-backend/blob/main/docs/API_CONTRACTS.md).

## Room type catalog pricing

Add/Edit Room Type shares `src/features/rooms/RoomTypeFields.tsx`. The catalog API accepts `roomKind`, `baseOccupancy`, `maxOccupancy`, and `baseNightlyMinor` in minor units. Existing rate edits include `baseRateId` and `expectedNightlyMinor` for conflict protection. Pricing remains in existing rate plans; room kind is descriptive, not shared-bed inventory. No bathroom type, virtual inventory or occupancy-based pricing is introduced. The backend additive metadata migration must be deployed first. Local verification unavailable; post-commit CI authorized by owner. Browser and booking regression coverage added; results pending.
