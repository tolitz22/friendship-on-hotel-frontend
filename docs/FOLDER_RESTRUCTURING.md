# PMS folder restructuring roadmap

This frontend document tracks the Friendship On Hotel PMS restructuring across both repositories. Follow each repository's `AGENTS.md` and its architecture and testing documentation. Work on `main` and push one locally validated batch per module.

## Goal

Organize the React frontend by feature and Laravel backend by domain. Preserve route identifiers, API contracts, permissions, query keys, compatibility exports, and staff workflows. Keep dependencies and database schemas stable during structural changes.

## Calendar (FS-3)

| Phase | Scope | Status | Implementation and evidence |
| --- | --- | --- | --- |
| FS-3.1 | Date navigation and period utilities | Completed | Shared date helpers were already present on main. Live periods now use the Calendar module, with coverage for Sunday-first weeks, year boundaries, and leap-day month ranges. |
| FS-3.2 | Calendar toolbar and filters | Completed | Calendar owns the toolbar and filter controls. The route retains the query and pagination state. |
| FS-3.3 | Calendar legend | Completed | The overview composes the legend and keeps visibility tied to history and status filters. |
| FS-3.4 | Calendar grid and floor grouping | Completed | The day schedule, timeline grid, and floor grouping live in Calendar. Existing floor and responsive browser coverage applies. |
| FS-3.5 | Booking bars and tooltips | Completed | Calendar owns the rack bars and tooltip. Browser coverage exercises tooltip dismissal and opening the shared booking details dialog. |
| FS-3.6 | Drag-and-drop hooks | Completed | Booking movement and stay-range selection each own their drag state. Browser coverage exercises drag review, cancellation, and conflict rejection. |
| FS-3.7 | Room blocking modal | Completed | Calendar owns the block dialog and mutation. The new desktop and mobile test reproduced a pre-existing regex that rejected valid numeric IDs after successful writes. The response check now accepts numeric strings and still verifies the matching room or block and active state. |
| FS-3.8 | Booking movement modal | Completed | Calendar owns destination selection, price review and confirmation. Browser coverage exercises room-only reassignment, conflict rejection, and historical date rules. |
| FS-3.9 | Full Calendar regression testing | Completed | 549 unit tests and 167 isolated Chromium tests passed. Playwright skipped 57 cases for their existing or explicitly scoped project conditions. |

The route entry and existing reservation helper exports remain compatible. The Calendar feature owns its stylesheet. Backend Calendar endpoints, authorization, and data contracts are used unchanged. No PHP or database changes were needed for this batch.

### Validation and remaining work

The starting frontend commit was `f679148830b14996d49d88da60c54c031fad6625`. Its three push workflows passed: [Frontend validation](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47516434358), [Frontend quality gate](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47516434341), and [Frontend quality checks](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47516434335).

Node 22 lockfile install, typecheck, unit tests, and production build passed. The feature import check found no route-page dependencies or cycles. The local Playwright run used Chromium 158 because the bundled browser download was unavailable.

FS-3.1 through FS-3.9 landed together in [`296f83ce0e353b4dff6d3b832efb72c119cd037d`](https://github.com/tolitz22/friendship-on-hotel-frontend/commit/296f83ce0e353b4dff6d3b832efb72c119cd037d) on `main`. All four push workflows passed for that exact commit.

| Workflow | Result |
| --- | --- |
| [Frontend validation](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47518963009) | Passed |
| [Frontend quality gate](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47518963016) | Passed |
| [Frontend quality checks](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47518963068) | Passed, including desktop and mobile mock browser tests |
| [Tax financial regression](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47518962993) | Passed |

Both frontend and backend Tax financial regression workflows are manual-only (`workflow_dispatch`). Normal pushes to `main` do not trigger these dedicated workflows. Standard CI remains enabled.

## Batch workflow

1. Read current repository guidance, review latest `main` and its exact-commit CI, and check for overlapping work or active automation.
2. Resolve relevant baseline failures before advancing. Implement the remaining parts of one module together, keeping public boundaries and tests compatible.
3. Review the diff and run applicable local checks. For frontend work use Node 22, the lockfile, typecheck, unit tests, build and mock browser checks. For backend work use isolated test databases and run the applicable PHP, PostgreSQL and MySQL checks.
4. Update this roadmap with scope, validation and remaining work. Synchronize with remote `main`, revalidate if it changed, and push the validated batch without rewriting history.
5. Check GitHub Actions for the exact pushed SHA. Diagnose required check failures before taking another module. Record observed evidence before marking a phase complete.

## Status definitions

- Pending means work has yet to start.
- Prepared means the candidate changes or approach still need implementation confirmation.
- In progress means the phase is being implemented or validated.
- Implemented means the changes exist and validation is still pending.
- Locally validated means applicable local checks passed for the batch.
- CI verified means required GitHub Actions checks passed for the exact commit on `main`.
- Blocked means a failing requirement or missing capability prevents further progress.
- Completed means the phase meets its acceptance criteria and all applicable local and remote checks passed.

## Calendar regression scope

Verify period navigation, filters, legend, floor grouping and collapse, bars and tooltips, shared booking details, drag-and-drop, room reassignment, conflict handling, owner/admin-only historical moves, room blocking and release, query feedback, tenant scoping, and keyboard and responsive behavior. Keep mutation tests on fictional local API fixtures.

## Bookings

### Arrival housekeeping dialog

- `src/features/reservations/components/ArrivalHousekeepingDialog.tsx` owns the dialog, its readiness and task queries, and refresh controls.
- `LiveReservationOperations.tsx` retains the existing trigger, hotel and assigned-room inputs, and reset behavior shared by Bookings and Calendar.
- The native dialog handles Escape locally so the surrounding booking details stay open and focus returns to the room task button.
- Browser coverage exercises both entry points, loading and retry, rejection of tasks for a different room, property switching with overlapping fixture IDs, and the front-desk view.

Local validation on Node 22 passed typecheck, production build, 549 unit tests, and 172 mock browser tests. Playwright reported 58 project-specific skips. All four push workflows passed on [`d2a5840`](https://github.com/tolitz22/friendship-on-hotel-frontend/commit/d2a58405b14bcc391b0da3a8d062a6daa8d1447a), including the [desktop and mobile browser job](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47521058444).

### Room assignment and occupied-room transfer

- `src/features/reservations/components/BookingRoomPicker.tsx` owns the dialog, room availability queries, pagination, suggested room selection, and the transfer reason and acknowledgement.
- `LiveReservationOperations.tsx` retains the existing permission checks, duplicate-write guard, mutation endpoints, and refresh of affected booking, inventory, and housekeeping records.
- Escape closes the idle picker and restores focus to its trigger. A pending assignment or transfer keeps the picker open.
- Desktop and mobile mock browser coverage exercises the suggested-room shortcut, 409 conflict recovery, unavailable rooms, transfer confirmation, and denied transfer permission.

Local validation on Node 22 passed typecheck, production build, 549 unit tests, and 180 mock browser tests with 58 project-specific skips. All four push workflows passed on [`88917d5`](https://github.com/tolitz22/friendship-on-hotel-frontend/commit/88917d51ad31e5f45349d358d7f5b649b831aadb), including the [desktop and mobile browser job](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47522816504).

### Stay-date changes and extensions

- `src/features/reservations/components/StayAmendmentDialog.tsx` owns the draft dates, preview, and price comparison. The shared booking operations page retains the manager permission, operation lock, mutation paths, and record refresh.
- `src/features/reservations/components/StayExtensionModal.tsx` provides the existing extension workflow to Front Desk and shared booking details. The previous shared component import remains a compatibility entry point.
- Escape stays within the active dialog. The extension stays open while its confirmation and billing refresh are pending.
- Mock browser coverage checks review fingerprint invalidation when dates change, closed-period blocking, the unpriced save path, and the guest bill refresh after an extension.

Local validation on Node 22 passed typecheck, production build, 549 unit tests, and 186 mock browser tests with 58 project-specific skips. All four push workflows passed on [`bd74ba3`](https://github.com/tolitz22/friendship-on-hotel-frontend/commit/bd74ba3b6b3824ffa935dbf9ce7aeccf3969a066), including the [desktop and mobile browser job](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47524304085).

### Arrival and check-in

- `src/features/reservations/components/BookingCheckInDialog.tsx` owns the arrival details, room and payment summary, identity acknowledgement control, and dialog focus.
- `LiveReservationOperations.tsx` retains the permission and readiness checks, lifecycle mutation, repeat-submission guard, billing visibility, and query refresh.
- Escape closes the active idle check-in or payment dialog and returns focus to its trigger. A pending check-in or payment stays open.
- Desktop and mobile mock browser coverage exercises the arrival shortcut, assignment and readiness blockers, guest identity confirmation, denied check-in permission, and returning from the payment dialog.

Local validation on Node 22 passed typecheck, production build, 549 unit tests, and 194 mock browser tests with 58 project-specific skips. Exact-commit GitHub Actions results are attached to the [check-in dialog change history](https://github.com/tolitz22/friendship-on-hotel-frontend/commits/main/src/features/reservations/components/BookingCheckInDialog.tsx).

### Next Bookings slice

Assess the checkout action section. Map the existing departure checklist, early checkout, consolidated settlement, and housekeeping handoff before extracting its presentation.

### Checkout presentation (CI verified)

- `BookingCheckoutBill.tsx` owns the existing single-room, consolidated, and complimentary bill presentation.
- `BookingDepartureControls.tsx` owns departure confirmation, early departure entry, and housekeeping handoff feedback. Existing page retains authorization, settlement checks, lifecycle writes and query invalidation.
- Checkout commit `50fd4fb37db0ea6c67ed065202bbc38b3008c735` passed all four push workflows. Local verification was not available; the owner explicitly authorized the push before CI. No new local or remote test results are claimed.

### Cancellation and no-show (candidate; validation pending)

- Extract the existing cancellation and no-show dialogs and shared release mutation hook into the Reservations feature. Preserve the shared write lock, server-controlled policy and refresh behavior.
- Maintain existing routes, permission checks, linked-room handling and financial messaging. The backend release orchestration candidate preserves its transaction and per-room guards.
- Candidate verification pending: local typecheck, unit tests, build, isolated desktop/mobile browser tests, backend PHP checks, real-engine tests and exact-commit CI. Do not mark completed or advance main until verified.

### Billing and payment — structural candidate (verification pending)

- Billing feature owns the account directory, consolidated bill and collection forms, guest payment form, settlement presentation, and billing action controls; existing component paths re-export the same implementations.
- Settlement statement DTO, query and checkout-block selector are separated from the settlement presentation. The existing query key, API validation, and financial decisions are retained.
- The room-account guidance now directs multi-room payment collection to the consolidated bill instead of incorrectly claiming collection is disabled. No financial calculation, approval, permissions, payment or refund policy is changed in this candidate.
- Remaining: break down large settlement/payment components further where warranted, review legacy routine review wording and permissions against protected exception workflows, verify all payment modes and isolated browser/engine suites. Do not mark completed or advance main until validation succeeds. Prior cancellation/no-show CI was still running when reviewed.

- Booking Billing tab now composes `BookingBillingPanel`. Confirmed collections use one hotel-scoped invalidation helper; consolidated submit/preview has a synchronous in-flight guard. Added focused refresh regression tests; execution pending.

### Billing and payment follow-up — validation pending

- Itemized guest statement extracted into `SettlementAccountHistory`; the guest payment and consolidated payment forms now own separate state/mutation hooks. Default shift-free bank transfers use the same consolidated preview and collection endpoints as cash, while the enabled-drawer and duplicate-override paths retain their existing safeguards.
- The pending consolidated attempt is frozen against form edits and can retry its original receipt instead of selecting a different payment path after a refresh. This is an in-dialog safeguard; durable recovery after closing the dialog still requires further verification.
- Read, collect and incidental permissions use a shared effective-grant helper. The API remains authoritative, including explicit review policy and external verification, signed statements, refunds and no-show exceptions.
- Tests authored: permission helper and delegated reception bank transfer/partial balance/replay/revocation coverage. Local and candidate CI execution pending; no completion claim.

## Room type catalog pricing

Add/Edit Room Type shares `src/features/rooms/RoomTypeFields.tsx`. The catalog API accepts `roomKind`, `baseOccupancy`, `maxOccupancy`, and `baseNightlyMinor` in minor units. Existing rate edits include `baseRateId` and `expectedNightlyMinor` for conflict protection. Pricing remains in existing rate plans; room kind is descriptive, not shared-bed inventory. No bathroom type, virtual inventory or occupancy-based pricing is introduced. The backend additive metadata migration must be deployed first. Local verification unavailable; post-commit CI authorized by owner. Browser and booking regression coverage added; results pending.

### Booking history and audit trail — candidate; verification pending

- Reservation history owns a feature-scoped API parser and presentation components. Explicit linked-booking IDs permit multi-room activity while rejecting unrelated rows; current room labels are not historic snapshots. Pagination, permission checks, staff attribution, status transitions and stale-property response checks are retained or strengthened.
- The business audit timeline is feature-owned; its old import remains compatible. The backend extracts read-only reservation and business audit services, preserving source ranks, cursor ordering, missing-source warnings and access controls. No new audit writes or migrations.
- Tests authored for linked-room scopes, wrong member IDs, pagination/retry and revoked history access. Existing source-specific financial and special-request records remain separate; this is not exhaustive audit coverage. Full local and exact-commit CI verification pending. Guest module remains a separate candidate; reconcile overlapping page and roadmap changes before integrating both.
