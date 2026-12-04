# Frontend permissions

The backend is authoritative. UI navigation, route guards, buttons, forms and exports must reflect effective server grants, not role-name comparisons alone.

- Initial owner uses isOwner and protected access; display Owner, distinguish configurable Manager and platform administrator. Do not offer owner deactivation, demotion or permission stripping.
- Platform administration is independent of hotel membership. Resolve auth before redirecting; restricted routes go to a permitted home, without exposing protected content or looping.
- Permission groups: Dashboard, Bookings, Calendar and Availability, Finances, Reports and Settings. Actual grant keys and dependency rules come from backend registry.
- Preserve distinct create, cancel, assign, transfer, extend, check-in/out, collect, report/export, rate and staff privileges. Do not infer permission from visible menu alone.
- Staff role defaults/custom roles must reflect backend allowed assignments/dependencies. Refresh session/effective grants after edits, and handle revoked access with safe UI and server errors.
- Keep impersonation banner/exit and real/effective actor distinction. Do not leak cross-hotel cached records or actions.
- Review older hardcoded gates (for example LiveBilling role checks) against granular permissions before calling RBAC complete. Test direct URL, actions, permission revocation, hotel switching and role-specific mobile navigation.
