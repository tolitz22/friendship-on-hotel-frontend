# Frontend testing

## Safe environment
Node 22, committed package-lock.json, npm ci. Run in a local checkout without production credentials. Never run automated data mutations against a real hotel database. Local e2e uses fictional mock data and intercepted API fixtures, not an actual deployed API.

## Commands
- npm run typecheck
- npm run test (Vitest)
- npm run build
- npx playwright install chromium
- npm run test:e2e (Playwright config; e2e/mock/**/*.pw.ts)

For focused cases use npx vitest run <test-file> or npx playwright test <file> --config=playwright.config.ts. Verify the local servers and request interception: existing config starts mock and API-fixture servers on ports 5173, 5174, 5175 and 5176. Do not point these fixtures at Railway. Ensure mock-only failure artifacts contain no personal data.

## Coverage
Test success/error/loading/empty/partial, auth hydration, permission grants/revocation, hotel switching, deep links, idempotency and ambiguous writes, revision conflicts, all linked-room totals and checkout handoff. Test both themes and responsive sizes, modal keyboard/focus, tabs and calendar scroll. Do not update locators/assertions simply to hide a real regression; distinguish legitimate policy/UI changes from bugs.

## Remote acceptance
npm run test:e2e:staging is read-only and uses a dedicated account with explicit read-only flag. npm run test:e2e:staging:write is separate and requires explicit enablement, isolated test database acknowledgement, exact allowlisted origins, fixture identity and credentials. Inspect the corresponding Playwright configs before running. Do not run remote writes unless actual isolated database and designated Client Demo are confirmed and authorized. Disable remote screenshots, traces and videos. Do not bypass safety checks.

Inspect actual CI job outcomes for current head; build/unit pass does not imply browser pass or backend acceptance. Record exact commands, commit and results; see [go-live checklist](GO_LIVE_CHECKLIST.md).

The API-fixture server on 5174 explicitly disables cashier shifts; 5176 explicitly enables the optional drawer workflows. Keep both modes covered, and never change production defaults to satisfy browser tests. Fixture sessions must specify the actual granular read and action grants for each scenario, including read-only/revoked access cases.
