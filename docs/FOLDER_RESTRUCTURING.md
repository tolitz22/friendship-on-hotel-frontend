# PMS folder restructuring roadmap

This frontend document tracks the Friendship On Hotel PMS restructuring across both repositories. Follow each repository's `AGENTS.md` and its architecture and testing documentation. Work on `main` and push one locally validated batch per module.

## Goal

Organize the React frontend by feature and Laravel backend by domain. Preserve route identifiers, API contracts, permissions, query keys, compatibility exports, and staff workflows. Keep dependencies and database schemas stable during structural changes.

## Calendar (FS-3)

| Phase | Scope | Status | Implementation and evidence |
| --- | --- | --- | --- |
| FS-3.1 | Date navigation and period utilities | Locally validated | Shared date helpers were already present on main. Live periods now use the Calendar module, with coverage for Sunday-first weeks, year boundaries, and leap-day month ranges. |
| FS-3.2 | Calendar toolbar and filters | Locally validated | Calendar owns the toolbar and filter controls. The route retains the query and pagination state. |
| FS-3.3 | Calendar legend | Locally validated | The overview composes the legend and keeps visibility tied to history and status filters. |
| FS-3.4 | Calendar grid and floor grouping | Locally validated | The day schedule, timeline grid, and floor grouping live in Calendar. Existing floor and responsive browser coverage applies. |
| FS-3.5 | Booking bars and tooltips | Locally validated | Calendar owns the rack bars and tooltip. Browser coverage exercises tooltip dismissal and opening the shared booking details dialog. |
| FS-3.6 | Drag-and-drop hooks | Locally validated | Booking movement and stay-range selection each own their drag state. Browser coverage exercises drag review, cancellation, and conflict rejection. |
| FS-3.7 | Room blocking modal | Locally validated | Calendar owns the block dialog and mutation. The new desktop and mobile test reproduced a pre-existing regex that rejected valid numeric IDs after successful writes. The response check now accepts numeric strings and still verifies the matching room or block and active state. |
| FS-3.8 | Booking movement modal | Locally validated | Calendar owns destination selection, price review and confirmation. Browser coverage exercises room-only reassignment, conflict rejection, and historical date rules. |
| FS-3.9 | Full Calendar regression testing | Locally validated | 549 unit tests and 167 isolated Chromium tests passed. Playwright skipped 57 cases for their existing or explicitly scoped project conditions. |

The route entry and existing reservation helper exports remain compatible. The Calendar feature owns its stylesheet. Backend Calendar endpoints, authorization, and data contracts are used unchanged. No PHP or database changes were needed for this batch.

### Validation and remaining work

The starting frontend commit was `f679148830b14996d49d88da60c54c031fad6625`. Its three push workflows passed: [Frontend validation](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47516434358), [Frontend quality gate](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47516434341), and [Frontend quality checks](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47516434335).

Node 22 lockfile install, typecheck, unit tests, and production build passed. The feature import check found no route-page dependencies or cycles. The local Playwright run used Chromium 158 because the bundled browser download was unavailable.

FS-3.1 through FS-3.9 are one commit. The exact-commit push CI check is the remaining acceptance gate. GitHub workflow results are published on the commit containing this update.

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

## Next module

After FS-3.9 clears CI, assess Bookings first. The Calendar already uses the shared booking details and operations entry points, and `LiveReservationOperations.tsx` still combines several workflows. Confirm the first cohesive extraction against the current main and existing compatibility boundaries before expanding the roadmap. Review the backend separately where a domain extraction would improve the existing Laravel flow.
