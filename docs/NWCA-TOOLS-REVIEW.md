# NWCA native tools — Andrew review

This branch starts from the latest `LanternBRP/NWCAStore` main, including the December 18 Printful merge. It adds the six client tools inside the existing `website/` React app. Review through a pull request to main; do not merge before Andrew's review. The tenant extension and existing repository layout are retained.

## Tools added

| Tool | Route | What it does |
| --- | --- | --- |
| Logo Library | `/logos` | Search public school logos, filter division/current/archive, switch light/dark variants, and copy or download available images. |
| Rankings Hub | `/rankings` | Browse 815 published team/individual releases and 68,669 rows across 35 seasons; select division, release, type and weight; search and export CSV/TXT. Homepage and inline division previews share the same imported data. |
| Awards Archive | `/awards` | Browse 90 awards across 16 divisions and 46,497 winners; filter/search/paginate/export, with public person and school honors pages. |
| National Duals | `/duals` | View the January 8–9, 2027 event, 113 teams across seven divisions, schedules, available historical results/brackets, and the native printable program. Current unapproved brackets and private credential applications are not exposed. |
| Where to Wrestle | `/grow/where-to-wrestle` | Explore 475 schools and 722 program tags on a native SVG map. Division legend clicks isolate a division and a second click resets it; state/gender/search, public contacts and CSV/share/print are included. |
| State Profiles | `/grow/state-map` | Explore 50 public state profiles, representative/association contacts, participation trends and college counts, with separately dated historical scholastic data and internal state-to-program links. |

Open `/tools`, or choose About → All Tools, for the directory.

These are dated public snapshots, not live feeds or a completed staff/backend migration. None of the six tools requires a legacy Cloudflare app at runtime. Intentional third-party school, streaming, ticket and original chart references are labeled external.

## Run and build

Use Node.js 22 and the declared pnpm 10.4.1. Download and retain the **public-only media ZIP linked in the pull request**. It contains 944 approved public images, excluding signature images and the legacy program PDF. The download link expires; keeping the ZIP locally or in your own build-artifact storage avoids that dependency.

```sh
cd website
corepack pnpm install --frozen-lockfile
corepack pnpm run assets:prepare /path/to/nwca-public-tool-assets-2026-12-29.zip
corepack pnpm run check
corepack pnpm run build:handoff
corepack pnpm run preview:handoff
```

Open `http://localhost:4173/tools`. Development uses `pnpm run dev:handoff` on port 3000.

`assets:prepare` verifies the archive hash, every path, size and file hash, then materializes only approved files under ignored `website/assets/manus-storage/public/`. The independent config serves them at their original same-origin paths and includes them in `dist/public/manus-storage/public/`. Large media and the ZIP are not in Git, `client/public` or client source. The build requires successful media preparation rather than silently shipping broken images. No runtime Manus account or old-app origin is needed for these media after preparation.

Public data lives under `website/data/nwca-public/`; the build plugin copies it to `dist/public/nwca-data/`. Deploy the built static files with SPA fallback and normal JSON/image MIME types. To load the existing Printful shop, also run the Node host below or route `/api/printful/*` to it; static-only hosting does not implement that API.

## Existing Printful work and credential remediation

The developer's Printful product UI, categories, cart/detail behavior, public store IDs, existing dependencies and server structure are retained. The homepage migration was merged rather than replaced wholesale. Shop changes remove embedded authorization, use same-origin request URLs, handle unavailable catalogs, and add the four Printful fields already used by the UI to its existing TypeScript interface. Existing `cors` and `@types/cors` dependencies remain in the lockfile.

An API credential was already embedded in the frontend in main. This branch removes both literals and uses a read-only server proxy. **Andrew must revoke/rotate that previously exposed credential before using the integration.** Removing it from current files does not erase public Git history; this PR does not rewrite history.

Set server-only environment variables from `.env.example`:

```text
PRINTFUL_API_TOKEN=<newly rotated credential; configure outside Git>
PRINTFUL_STORE_IDS=19255633,19255638,19255640,19255645,19255648
```

Never use a `VITE_` variable for the provider token. For local development, put it in ignored `.env.local` and run `pnpm run dev:server` in a second terminal; `dev:handoff` proxies `/api/printful` to port 3001. For production, supply environment variables securely and run the built Node host via `pnpm start`. Do not commit `.env.local`.

The proxy accepts only read-only catalog requests for configured stores, uses fixed upstream paths, validates IDs/pagination, limits timeouts and returns only public product fields. It does not expose orders, mutate products, forward client credentials, or return raw upstream errors. Without valid configuration it returns a clear unavailable response. No real provider request or purchase was made during tests.

## Remaining work and review points

- Staff sign-in, editing, imports, audit/undo, mail, recurring refreshes, operational feeds and private media applications require separate backend implementation.
- No private applicants, reviewers, invites, sessions, signatures, staff activity, CRM IDs or current unapproved bracket payloads are added.
- Missing source logos stay unavailable; original SharePoint chart files were not supplied and remain external references.
- The Duals source has 17 NAIA Women entries against a 16-line bracket configuration; no draw is invented.
- The native printable Duals program is included; the old illustrated PDF and signature images are excluded from both manifests, the public archive and the built media. Legacy PDF/QR destinations require separate review.
- Some optional original rankings animation/reel/embed/feed integrations are not included.
- Root handoff checksum/provenance files describe the earlier November package, not this PR. New migration provenance is under `website/migration/`.

Tests are in `website/tests/migration/`. Native domain/privacy tests, exporter tests, production-output checks and full-App desktop/mobile checks should pass before merge. See `website/migration/README.md` for commands and scope.

No main push, merge, DNS change, old-app modification, canonical repository switch or public-site publication is part of this delivery.
