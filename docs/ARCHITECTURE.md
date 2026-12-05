# Frontend architecture

- React/Vite SPA with TanStack Router (route composition in src/main.tsx), TanStack Query for server state, TanStack Table where appropriate, Tailwind 4 and existing src/styles.css.
- src/pages composes workflows; src/features holds domain logic/components; src/components contains shared UI and providers. Reuse before creating parallel components.
- src/api/http.ts and session.ts provide transport, authentication and selected hotel helpers. Domain-specific API modules implement live data; use typed validation/mapping and query hooks.
- src/api/index.ts, httpDataSource.ts, types.ts and queries.ts include older prototype contracts. Some generic hotelApi methods still use mockDataSource even in API mode; inspect actual live page wiring and never expose a sample as live data. LiveReservations, LiveHousekeeping and other dedicated components are explicit integration boundaries.
- AuthProvider, workspace navigation, router guards and backend effective permissions determine user-facing access. Keep cache keys and mutation scope hotel-specific, clear on logout and handle hotel switching.
- UI state (dialog, filter, input drafts) is separate from server state. Avoid duplicate derived state and preserve unsaved changes on refetch.
- Keep money, availability, operational status and authorization backend-authoritative. Coordinate API changes with Laravel. See [API contract](API_CONTRACT.md).
- Keep mock and intercepted test data isolated; do not introduce implicit fallback. Report coverage gaps and uncertain responses honestly.

## Incremental feature-first organization
- Target: `src/features/<domain>/` owns feature-specific components, hooks, pure logic, types and API adapters; `src/shared/` is reserved for genuinely cross-feature code and `src/app/` for composition. Introduce folders only when used. Existing `src/pages`, `src/components` and `src/api` remain valid during migration.
- First slice: canonical calendar date, range and rack layout helpers live in `src/features/calendar/`. The original reservation helper modules re-export the identical public API. Existing tests remain at their original paths and exercise the same canonical implementation through compatibility exports.
- The live Calendar feature owns the toolbar, overview, grid, booking bars, tooltip, room schedule, and dialogs. Feature hooks coordinate booking movement, stay-range drag selection, and room blocks. The route entry composes these parts and retains query state, permissions, and the shared booking detail integration.
- The Reservations feature owns the arrival housekeeping, room picker, stay amendment, stay extension, and check-in dialogs. The shared booking operations entry composes these dialogs and coordinates assignment, transfer, date amendments, and stay transitions. Front Desk and booking details share the same extension component and billing refresh.
- Prefer direct feature imports for new calendar code. Do not duplicate implementation, add circular dependencies or move shared transports/auth casually. Preserve TanStack route identifiers, CSS loading, query keys, permissions, and API payloads.
- Use one validated commit per module batch. Pure moves require no database or configuration changes. Require typecheck, unit tests, build and relevant isolated browser tests before advancing. Verify CI at the exact commit; do not claim production deployment from a commit. Stop on new failures and fix or revert the slice with a normal commit.

### Shared foundation
- Canonical generic UI primitives (`Heading`, `Panel`, `Status`, `Stat`) and query feedback live in `src/shared/components/`; common formatting helpers live in `src/shared/utils/`. Existing `src/components/ui.tsx`, `src/components/QueryFeedback.tsx` and `src/lib/format.ts` remain compatibility entry points. The legacy `DemoNotice` stays with the old UI entry point because it depends on prototype data mode.
- New shared code must not import business features or pages. Existing shared API transport and types under `src/api/` remain supported dependencies during migration. Keep styles, component identity, error messages and formatting behavior stable; compatibility tests verify exports point to the canonical implementation.
