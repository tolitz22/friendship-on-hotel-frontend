# Frontend deployment

Railway hosts the frontend and backend; verify actual service/environment and configuration before deployment. Use main as instructed by owner. A commit may trigger deployment automatically; verify separately.

- Require passing typecheck, unit tests, build and relevant browser checks; coordinate backend version, permissions and contracts.
- Verify VITE_DATA_SOURCE=api and intended VITE_AUTH_MODE=cookie, VITE_API_URL, trusted same-site origin/CSRF setup, and public push configuration. VITE_* values are visible to browsers. Never embed secrets.
- Vite configuration is build-time; changing variables may require a rebuild. Do not silently deploy mock mode as operational PMS.
- Verify login refresh, logout, hotel switch, owner/staff access, restricted routes, notifications and read-only page smoke. Synthetic write acceptance only with explicit approved isolated Client Demo setup.
- Review request IDs and sanitized telemetry, cache/service worker update behavior where applicable, and rollout/rollback compatibility. Do not change Railway config or deploy as a side effect of documentation review.
- Public guest booking website has a separate release boundary; do not infer public booking readiness from staff frontend success.
