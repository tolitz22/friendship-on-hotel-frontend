# Friendship On Hotel PMS — frontend agent instructions

## Scope and sources of truth
- Repository: tolitz22/friendship-on-hotel-frontend; Laravel backend: tolitz22/friendship-on-hotel-backend.
- React 19, Vite 7, strict TypeScript 5.9, TanStack Router/Query/Table, Tailwind CSS 4, React Hook Form, Zod and Lucide. Do not replace this stack with Next.js or introduce an unnecessary state/UI framework.
- Use main only, per project owner direction. Inspect current head and working tree before editing; preserve unrelated changes.
- Read this file and the relevant current docs: DESIGN_SYSTEM, ARCHITECTURE, BUSINESS_RULES, API_CONTRACT, PERMISSIONS and TESTING.
- Latest explicit owner requirements define intended behavior; current code and backend routes/DTOs/tests establish implemented behavior. Report and resolve discrepancies deliberately; never invent business or security policy.
- Historical PHASE_* and archived docs are reference only. Older screen-specific docs may describe prototypes; do not treat superseded instructions as current requirements.
- Coordinate backend contract changes explicitly. Do not claim a feature works, is deployed or is production-ready without evidence.

## Non-negotiable safety
- Never use real guest data, production credentials, real payment records or sensitive logs in code, fixtures, screenshots, recordings or CI artifacts.
- Local automated browser tests must use fictional mock data or intercepted API fixtures; verify interception before performing mutations.
- Never run destructive tests, database resets or test scripts against any Railway/deployed/shared database, even development.
- Remote write acceptance requires explicitly authorized, isolated disposable backend database, exact allowlisted frontend/API origins, and verified designated Client Demo hotel identity and fixtures. Never assume a numeric hotel ID is safe. Do not bypass existing staging test guards.
- Read-only staging smoke uses a dedicated least-privilege account; disable screenshots/traces/videos for remote real-data-capable sessions.
- Never commit .env, tokens, passwords, private keys or secrets. VITE_* variables are browser-visible, not secret storage.

## Architecture and TypeScript
- Follow the incremental feature-first migration in docs/ARCHITECTURE.md. Keep existing route entries, API contracts, test paths and legacy imports compatible; move one cohesive slice at a time and do not remove compatibility exports until all consumers are verified.
- Inspect actual route and page in src/main.tsx, src/pages, src/components and src/features. Respect existing live/mock boundaries.
- Keep pages focused on composition, extract coherent feature components/hooks and reuse shared dialogs, forms, status tags, buttons, feedback and formatters.
- Put API requests, runtime validation and DTO mapping in src/api and appropriate domain adapters. Use shared http.ts transport/session helpers, not scattered raw fetch calls.
- src/api/index.ts and queries.ts retain legacy mock-oriented adapters; live routes often use dedicated live components/hooks. Do not assume every generic hotelApi method is live merely because VITE_DATA_SOURCE=api.
- Preserve strict types, nullability and opaque ID strings; avoid any, unsafe casts, @ts-ignore and disabling TypeScript checks. Narrow unknown errors and validate external data with existing Zod patterns.
- Keep derived data derived, use stable keys, avoid unnecessary effects/state duplication and clean up subscriptions/timers/listeners.
- Use existing React Hook Form/Zod patterns where appropriate; keep server validation authoritative.
- Use the committed package-lock.json and npm ci. Review dependency changes and avoid broad upgrades without a concrete reason.

## Authentication, RBAC and tenant isolation
- Intended deployed mode: VITE_DATA_SOURCE=api and VITE_AUTH_MODE=cookie, with correctly configured Sanctum stateful origins, CSRF and secure cookies. Verify actual deployment separately.
- Cookie requests include credentials and CSRF; bearer requests intentionally omit cookies. Existing bearer mode may use tab-scoped sessionStorage, with memory-only opt-out; prefer HttpOnly cookie auth, never add localStorage token persistence.
- Preserve session initialization, expiry, logout and hotel switching. Do not flash login or restricted content while auth is unresolved.
- Use backend effective hotel permissions for routes, navigation, buttons, forms, exports and mutations; role labels alone are insufficient. UI permission checks never replace server authorization.
- Initial hotel account is Owner (isOwner), distinct from configurable Manager and platform admin. Protect owner access and hide prohibited edits; platform admin does not require a hotel membership.
- Restricted routes redirect to an authorized home once access is resolved. Avoid redirect loops and expose actionable 401/403 errors.
- Maintain real/effective actor distinction during impersonation; preserve visibility and stop controls.
- Scope every live query/cache key, deep link, mutation and selected record to the active hotel. Cancel or ignore stale requests after hotel switch, clear sensitive state on logout and recheck origin before writes.

## API state and mutation reliability
- Live data is authoritative. Never silently replace API errors with mock fixtures, fabricated zero totals or success messages. Explicit demo previews must be clearly labeled.
- Keep camelCase fields, exact ID types, nullable values, response envelopes, pagination, enums and error details compatible with Laravel.
- Use TanStack Query for server state. Include hotel, filters, pagination and date basis in keys; invalidate all affected exact and aggregate queries after success.
- Show loading, empty, partial coverage, unavailable and error states distinctly; preserve safe last-known data with clear stale labels where appropriate.
- Use server counts and filtered totals, not counts of the loaded page. Exact deep-linked records must be fetched by ID, not inferred from paginated lists.
- Disable duplicate submissions while pending. For idempotent writes preserve the original key and frozen payload across ambiguous retries; reconcile before new attempts. Never auto-retry risky non-idempotent writes.
- Handle 409 conflicts with refresh/revision reconciliation and preserve unsaved edits on background refetch. Do not display stale mutation success after switching hotels.
- If offline, state that writes were not confirmed; do not claim offline persistence or sync without an implemented tested protocol.

## Design and UX
- Follow docs/DESIGN_SYSTEM.md and existing theme tokens, light/dark modes and components. Keep the charcoal/orange/white PMS identity; do not perform unrelated redesigns.
- Minimal, staff-first, action-oriented UI. Show urgent tasks first, reduce repeated headers/descriptions/cards and preserve useful filters and context.
- Use one obvious primary action per page or modal; avoid duplicate New booking buttons. Align title, actions and filters; center booking status tabs with server counts, wrap responsively without horizontal filter scrolling.
- Desktop sidebar and top navbar should remain compact; respect workspace-specific navigation and settings layout. Avoid redundant sidebars/hamburger controls. Housekeeping mobile retains its appropriate compact navigation and task-first bottom nav.
- Design mobile-first for housekeeping and responsive for front desk/admin. Test 320, 390, 430, 768 and 1440 CSS px as applicable; no body overflow, clipped actions, tiny touch targets or nested scroll traps.
- Calendar is full width with one intended scroll region, compact cells, collapsible floors, status filter, and concise legend. Horizontal scrolling only where schedule/table content actually requires it.
- Use centered booking detail, payment and check-in modals with shared components across Bookings and Calendar. Fit common desktop booking steps without unnecessary page scroll; on small screens allow one safe modal scroll and keep actions reachable.
- Use semantic headings, labels, status text (not color alone), accessible contrast, visible unobtrusive focus, keyboard navigation, focus trap/restore and Escape for dismissible dialogs. Aim for comfortable 44px touch targets.
- Keep error messages actionable and field-specific. Prevent alert spam; preserve user dismissal semantics and provide non-audio notification cues.
- Use existing styles.css and scoped styles; avoid global CSS overrides that regress unrelated pages. Check dark/light and mobile/desktop visually.

## Current PMS workflows
- User-facing names: Bookings, Calendar (not Room Rack), Rooms & Readiness, Housekeeping, Accounts/Transactions, Reports, Settings and Audit History as appropriate. Keep internal route compatibility unless explicitly changing it.
- Booking creation: guest details, stay details, room assignment (can defer where allowed), advance payment (optional) and security deposit per policy.
- Multi-room booking: one user-facing booking status, linked rooms in detail and one consolidated bill/checkout. Include every linked room in totals and price breakdown. Separate group booking/billing UI remains hidden; preserve backend compatibility.
- Routine authorized cancellation and payment recording do not require manager confirmation. Keep sensitive refund/void/discount permissions and separate external payment verification intact.
- Cashier shifts default off; hide drawer, cash tender/change and shift-dependent controls when disabled. Support audited shift-free collection. Do not reintroduce removed enablement flags for consolidated collection or complimentary stays.
- After settling an eligible checkout balance, return to the completion workflow; do not imply payment alone completes checkout. Preserve unpaid/deposit/incidentals guards and server transitions.
- Early arrival/departure and extensions follow backend rules. Past rate-calendar dates are read-only. Keep inventory, occupancy, maintenance and housekeeping states separate.
- Housekeeping: prioritize urgent tasks; support authorized teamwork and multiple assignees where API permits, start cleaning before checklist updates, autosave only with correct revisions and feedback. Do not reintroduce routine independent manager inspection approval. Notes optional where policy permits.
- Keep keycard/CCTV and mandatory night-audit UI deferred; preserve relevant backend business-date, financial close and audit data.
- Reports use backend definitions, filtered totals and actual policy outcomes (including cancellation losses); never equate gross payments with recognized revenue or invent missing coverage. Audit history displays incomplete coverage explicitly.

## Performance, privacy and observability
- Use server pagination/filtering for large tables, stable row keys and debounced search where appropriate. Avoid excessive polling, request waterfalls, unbounded render lists or heavy dependencies.
- Lazy-load expensive routes when consistent with existing router design; do not break navigation or focus.
- Preserve push/realtime permissions and cleanup, deduplicate notifications and maintain staff messaging accessibility; do not expose private guest data to unauthorized roles.
- Use sanitized frontend telemetry and request IDs; never report tokens, raw guest/payment payloads, sensitive URLs or internal stack details to users.
- Validate upload type/size and preview safely; backend enforces storage and authorization.

## Verification and Git
- Use Node 22 (current CI), npm ci, npm run typecheck, npm run test, npm run build, and npm run test:e2e for affected browser flows; see docs/TESTING.md.
- Test roles/permissions and hotel switches, empty/error/loading states, API contracts, uncertain mutation retries, responsive layout, keyboard interactions, and affected financial/booking flows.
- Browser tests under e2e/mock use .pw.ts and intercepted/local fictional data. Do not change test assertions merely to hide a regression. If a policy changes, update outdated tests with explicit evidence and retain negative cases.
- Inspect actual GitHub Actions results for the resulting commit. Typecheck/build/unit pass is not browser acceptance; frontend green is not backend or end-to-end green.
- Commit only scoped changes to main, with clear messages; never force push or overwrite concurrent work. Verify committed paths and resulting head.
- Update relevant current docs and tests with approved changes. Report changed files, actual verification results, remaining blockers and deployment/config implications. A commit is not a deployment.

## References
- [Design system](docs/DESIGN_SYSTEM.md) · [Architecture](docs/ARCHITECTURE.md)
- [Business rules](docs/BUSINESS_RULES.md) · [API contract](docs/API_CONTRACT.md) · [Permissions](docs/PERMISSIONS.md)
- [Security](SECURITY.md) · [Testing](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md) · [Go-live checklist](docs/GO_LIVE_CHECKLIST.md)
- [Backend current instructions](https://github.com/tolitz22/friendship-on-hotel-backend/blob/main/AGENTS.md)
