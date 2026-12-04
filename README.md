# Friendship On Hotel PMS — Frontend

React 19 + Vite 7 + strict TypeScript, TanStack Router/Query/Table, Tailwind CSS 4. Backend: https://github.com/tolitz22/friendship-on-hotel-backend.

## Local development
Use Node 22 (CI target), npm and the committed lockfile. In a local checkout:

```bash
npm ci
cp .env.example .env
npm run dev
```

The example defaults to mock/bearer for local development. Mock data is fictional and not authoritative. For authorized local live integration configure VITE_DATA_SOURCE=api, VITE_API_URL (including /api/v1) and matching authentication. Intended deployed mode is cookie SPA authentication with matching Laravel Sanctum configuration. Never put secrets in VITE_*.

## Verification
```bash
npm run typecheck
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
```

Only run browser tests using isolated fictional fixtures. Remote staging suites require separate explicit safeguards; see [testing](docs/TESTING.md). Check actual CI results before declaring readiness.

## Current documentation
- [Agent instructions](AGENTS.md), [design system](docs/DESIGN_SYSTEM.md), [architecture](docs/ARCHITECTURE.md)
- [Business rules](docs/BUSINESS_RULES.md), [API contract](docs/API_CONTRACT.md), [permissions](docs/PERMISSIONS.md)
- [Security](SECURITY.md), [deployment](docs/DEPLOYMENT.md), [go-live gates](docs/GO_LIVE_CHECKLIST.md)

Historical phase notes and prototype documents remain for reference; current docs and code supersede obsolete restrictions.
