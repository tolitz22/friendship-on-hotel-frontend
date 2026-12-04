# Frontend security

Report security issues privately to the repository owner; do not expose vulnerabilities or personal records in public issues.

- Backend enforces authorization; frontend must reflect effective permissions, tenant identity and session state. Do not trust URL/client roles.
- Prefer Sanctum same-site HttpOnly sessions; preserve CSRF and credentials handling. Legacy bearer sessionStorage is JS-readable; do not extend persistence or store tokens in localStorage. Clear credentials and sensitive caches on logout/switch.
- Treat all VITE_* values as public. Never include secrets, real guest data, private keys or provider credentials in builds, fixtures or logs.
- Validate external payloads/URLs/uploads; use safe React rendering and avoid unsafe HTML. Never trust client payment totals or readiness assumptions.
- Keep telemetry sanitized, request IDs useful and error text free of raw SQL, tokens and guest/payment data.
- Local browser tests use fictional/intercepted data. Remote smoke disables screenshots/traces/videos. Never weaken staging guardrails.
- Review dependency advisories and preserve the lockfile. Security fixes require positive/negative regression tests.
