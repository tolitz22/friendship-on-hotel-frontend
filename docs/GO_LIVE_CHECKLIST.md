# Frontend go-live gates

Baseline: 56229f11715698a61dcf688c3df0d10e9be6cd9e, reviewed 2026-12-05 Manila. Refresh evidence for subsequent commits.

- [Frontend validation](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47387546909): passed install, TypeScript, unit tests and production build.
- [Tax financial regression](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47387546931): passed.
- [Frontend quality gate](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47387546927): passed.
- [Frontend quality checks](https://github.com/tolitz22/friendship-on-hotel-frontend/actions/runs/47387546952): typecheck/unit/build passed; desktop/mobile Playwright failed (103 passed, 40 failed across projects).
- Browser failures include complimentary reports, daily closing, expense/cashier flows, guest statements, housekeeping dashboard/task workspace/room board, maintenance alerts and reception overview. Diagnose fixture/permission drift versus real UI regressions; no blanket skips.
- Legacy generic adapter still mixes mock methods in API mode; audit live route wiring. Some older hardcoded role gates remain; reconcile effective permissions. These are review items, not proof of every route being affected.
- Backend release blockers are tracked in its [go-live checklist](https://github.com/tolitz22/friendship-on-hotel-backend/blob/main/docs/GO_LIVE_CHECKLIST.md).

## Release checklist
- [ ] Current commit passes typecheck, unit, build and relevant full desktop/mobile browser suite.
- [ ] Real API contracts, cookie sessions, refresh, permission/owner protection, route guards, hotel switching and logout verified.
- [ ] Booking creation, unified multi-room status, calendar detail, payments, checkout, complimentary stays, cancellation and deposits verified.
- [ ] Mobile housekeeping workflows, readiness, task assignment/autosave and notification/messaging access verified.
- [ ] Reports, audit coverage, expenses and financial totals reconciled with backend.
- [ ] Light/dark, accessibility, responsive layouts, loading/error/empty states verified.
- [ ] Backend required tests and races pass, authorized Client Demo operational acceptance completed.
- [ ] Railway configuration, build, deployed commit, monitoring and rollback confirmed; owner approves go-live.
