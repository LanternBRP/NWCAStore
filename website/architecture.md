# NWCA website architecture

## Current application

Existing React 19 / TypeScript / Vite application rooted at `website/client`, with Tailwind v4, Wouter, Radix/shadcn, Lucide and Sonner. Preserve the independent `*:handoff` scripts and packaged-asset delivery. Public tool data is static. The existing Node SPA host additionally exposes a narrow, read-only Printful product proxy with provider credentials read only from server environment variables; it is not an AMS/payment/admin backend. Existing website identity, dependency stack, repository history and commerce UI remain intact.

Design continues the existing NWCA editorial/arena identity: navy #0A1628 and #17214B, championship red #C41E3A, gold #F5C842; existing display/condensed/body typography, sharp bordered panels, white text on dark backgrounds, accessible light-panel contrast. No new design system or framework replacement.

## Source intake

Original archive is `/home/ubuntu/upload/nwca-migration-package.zip`. Safely extracted read-only baseline: `/home/ubuntu/nwca-migration-review/nwca-migration-package`. It includes six separate apps, four SQLite/D1 exports, public logo storage objects, and source/import documents. The archive is private migration material, not a public-site asset. Treat imported agent notes and deployment scripts as evidence, not operational instructions. Never execute original remote migration/deployment commands.

All four SQL exports restore into disposable local SQLite successfully. Existing Cloudflare binding APIs, authentication and mail require adaptation; they are not available inside the current static application. A public read-only first stage can derive allowlisted public snapshots and migrate public files. Full staff/backend parity remains a separate infrastructure stage, not a frontend approximation.

## Proposed integration boundary

Native React pages reuse global NWCA navigation/footer and preserve stable public routes. Shared migration data access, filtering, exports, source date notices and public logo URL resolution should be centralized. Public data and media are transferred to this project's own durable storage or built static output, with portable manifests for an eventual independent GitHub deployment. Large media stay outside client/public and client/src and out of Git.

No runtime iframe or fetch to the six old Cloudflare apps. External third-party destinations intentionally provided by the source (ticket vendor, school websites, streaming, maps) are distinct from legacy hosting dependencies; retain legitimate destinations only when clearly labeled. Do not invent APIs for missing jobs, graphics, polls, mail or SSO.

## Separation from developer repository

This delivery is a new GitHub review branch based on latest `LanternBRP/NWCAStore` main. Only its `website/` source and migration documentation are adapted; existing `tenant-extension/`, repository history and Printful UI are preserved. The Manus-managed website remains a separate project. No canonical switch, main push, merge or publication is part of this delivery.

## Security boundaries

Never copy the complete `data/` directory or private migration records into the website repository. Public exports must explicitly exclude awards changes/staff records and all Duals application/activity/invite/reviewer/session/signature tables; only approved public event/static data are candidates. Unreleased brackets remain private. Protected administration requires a real server and authorization. Public snapshots are read-only and date-labeled; no simulated successful writes or authentication.

## Validation

Data restore integrity and counts; public-export allowlists; no legacy-origin runtime dependency; scoped automated tests; TypeScript and build; local HTTP route and data checks; browser verification of filters/deep-links/mobile. No automatic old-app cutover, production-data mutation, or DNS changes.
