# PMS folder restructuring roadmap

Updated: 2026-12-05. This frontend document is the coordination checkpoint for both Friendship On Hotel PMS repositories. Follow each repository's AGENTS.md and architecture/testing documentation; latest owner-approved CI-gated workflow permits temporary validation branches, with main as the integration target.

## Goal

Incrementally organize the React frontend by feature and Laravel backend by domain while respecting existing framework conventions. Preserve all behavior, route identifiers, API contracts, permissions, query keys, compatibility exports, and UI. Avoid unrelated redesigns, dependency upgrades, or database changes.

## Calendar (FS-3)

| Phase | Scope | Status | Evidence |
| --- | --- | --- | --- |
| FS-3.1 | Date navigation and period utilities | Prepared | Owner-reported; verify repository and CI |
| FS-3.2 | Calendar toolbar and filters | Prepared | Owner-reported; verify repository and CI |
| FS-3.3 | Calendar legend | Pending | — |
| FS-3.4 | Calendar grid and floor grouping | Pending | — |
| FS-3.5 | Booking bars and tooltips | Pending | — |
| FS-3.6 | Drag-and-drop hooks | Pending | — |
| FS-3.7 | Room blocking modal | Pending | — |
| FS-3.8 | Booking movement modal | Pending | — |
| FS-3.9 | Full Calendar regression testing | Pending | — |

Prepared is not equivalent to implemented or verified. Reconcile actual main and existing validation branches before changing status. Earlier phases are not assumed complete without evidence. After FS-3.9, assess the next eligible module across both repositories before adding its roadmap.

## Hourly workflow

1. Read current AGENTS.md, relevant docs, latest main, open restructuring PRs and exact-commit CI. Avoid overlap with manual work or another restructuring run.
2. If main CI is failing, diagnose and prioritize a minimal verified fix or report the blocker. Do not advance restructuring on a failing baseline.
3. Resume one unfinished slice or existing validation branch. Keep changes atomic; use compatibility re-exports when moving code, and do not duplicate logic or introduce circular dependencies.
4. Run relevant local verification: frontend Node 22, npm ci, npm run typecheck, npm run test, npm run build, npm run test:e2e for affected flows; backend follow AGENTS.md and relevant Laravel tests, including PostgreSQL and MySQL compatibility as applicable. Use isolated fictional fixtures and disposable test databases only. Never run destructive tests against deployed/shared databases.
5. Push the candidate to a temporary validation branch and open a PR to main. Verify all required remote CI checks actually passed for the exact candidate, including the applicable PR integration checks. If pending, resume next run. If main advances, revalidate against current main before merge. Never weaken tests, bypass required checks, force push or claim unobserved results.
6. Merge only when validation passes and authorization/branch protections permit. Verify resulting main CI. Halt on failures and prioritize repair or normal revert. If execution or CI is unavailable, report the blocker and do not merge.
7. Record status, changed files, commit/PR links, exact CI evidence, blockers and next step. Stop when restructuring is complete.

## Status definitions

- Pending: not started or not yet verified as started.
- Prepared: proposed or prepared changes; implementation and tests not yet confirmed.
- In progress: active isolated slice.
- Awaiting CI: candidate committed, required validation incomplete.
- Blocked: failed checks or missing access/execution prerequisites.
- Verified: merged and required post-merge CI passed, with evidence.

## Calendar regression scope

Verify navigation and period boundaries, filters, legend, floor grouping and collapse, booking bars and tooltips, shared booking detail modal, drag-and-drop and conflict handling, owner/admin-only past-date movement with server enforcement, date-specific room blocking, loading/error/empty states, tenant isolation, responsive layout and keyboard access. Retain existing tests and add targeted regression coverage where needed. Do not change business policy during restructuring.

## Handoff

Next: verify FS-3.1 and FS-3.2 against actual code and CI; then proceed with the first unfinished slice. No phase is marked Verified in this initial checkpoint because implementation evidence has not been audited here.
