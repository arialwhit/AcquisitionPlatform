# AutoTech ResQ Growth OS

React, TypeScript, Vite and Tailwind frontend for the acquisition workspace. No provider calls or credentials are used. Contacts, agent settings, and drafts are stored in memory and reset when the tab reloads. Treat it as an unprotected workspace: do not load sensitive business records into a public deployment.

## Develop and verify

```sh
pnpm install
pnpm dev
pnpm exec tsc --noEmit
node --experimental-strip-types --disable-warning=ExperimentalWarning --test tests/workspace.test.mjs
pnpm build
```

Deploy `dist` to a static host and rewrite non-file routes to `index.html` for direct links. For Vercel use the Vite preset. No environment configuration is needed.

## What works in this frontend

- Routed workspace with search, collapsible navigation, theme switcher, and setup checklist.
- Contact editing, bulk tagging and assignment, pipeline filtering, duplicate detection, and spreadsheet mapping, preview, and import.
- CSV, XLSX, and JSON export for session contacts; import uses the first XLSX worksheet.
- Campaign draft editor and audience preview, workflow templates and graph validation, agent configuration drafts, and knowledge document metadata staging.

## Integration handoff

Keep `workspace.ts` validation and model types separate from views. Replace the session store behind the routed layout with typed query and mutation adapters once an authenticated API exists. Provider connections, AI function calls, signed uploads, consent and suppression evaluation, privileged confirmations, and worker execution are server responsibilities. Verify and document the actual registration and verification schema of `car-rescue-service-b5576` before connecting; this repository does not access that project. Do not infer eligibility from a local pipeline label. Do not present local queues, reports, or session logs as provider telemetry or audited production activity.
