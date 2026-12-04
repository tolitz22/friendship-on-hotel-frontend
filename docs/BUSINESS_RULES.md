# Current frontend workflow rules

Intended behavior as of 2026-12-05; code/tests determine what is verified. For domain authority see [backend business rules](https://github.com/tolitz22/friendship-on-hotel-backend/blob/main/docs/BUSINESS_RULES.md).

- Bookings uses a minimal list with centered status/count tabs, one New booking action and clear filters. Calendar is full width with collapsible floors, compact cells, status-filtered rows and the same booking detail modal.
- Create booking in guest, stay, room and payment steps; deferred room assignment where allowed, optional advance and policy-driven security deposit. Support adding rooms; show a unified status and all linked-room details and charges.
- Use shared centered modals for detail, payment and check-in. No routine manager approval for cancellation or payment; respect permissions and protected refund/void/discount rules.
- Shift-free cash and consolidated payments are supported; hide drawer/tender/change UI when cashier shifts are disabled (default). Complimentary stays remain available to authorized staff; unrelated charges and deposits still matter.
- After successful balance collection in checkout context, direct staff back to completion; never bypass backend checkout preflight.
- Early check-in/out and extensions are allowed subject to policy. Do not edit past rate dates.
- Housekeeping mobile task-first, urgent-first, simple navigation; start before checklist, revision-aware autosave, authorized team updates and multi-assignment where supported. Routine independent manager review is not required. Preserve actual blockers and audit.
- Distinguish booking, occupancy, maintenance, inventory and cleaning states. Use exact booking/task links, not list guesses.
- Keep separate group booking/billing screens, keycard/CCTV and mandatory night audit UI hidden/deferred. Retain business-date and financial history integrity.
- Reports use actual backend results, stable date basis and coverage; cancellation loss is based on policy outcomes. Audit History must show incomplete coverage and request references.
- Owner is protected initial hotel account, not platform administrator. Use granular permissions for workspace navigation, actions and exports.

Do not assume requested UI behavior is already implemented; investigate mismatches and add regression coverage.
