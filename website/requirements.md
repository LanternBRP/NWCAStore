# NWCA website requirements

## Existing product

Maintain the established NWCA public React/TypeScript website, routes, and high-end navy/red/gold identity. Use white text on dark backgrounds, gold hover states, and red text on white buttons over red backgrounds. Preserve membership, renewal, donation-frequency, event and merchandise UI; do not represent payment/AMS/Shopify connections as complete. Keep division content in-page and preserve usable division filtering in Where to Wrestle.

## Six-tool source migration

Integrate Nate's December 28, 2026 migration export for the Logo Library, Rankings, Awards Archive, National Duals, Where to Wrestle, and State Profiles into this website's own source and build. Do not merely link or iframe the old Cloudflare origins. Preserve public functions and accurate source data rather than inventing replacements. Retain stable existing routes `/rankings`, `/grow/where-to-wrestle`, and `/grow/state-map`; provide discoverable internal routes for logos, awards, and duals.

Deliver this migration in `LanternBRP/NWCAStore` on a new branch created from the latest main. Preserve the existing repository layout, tenant extension, and Printful shop work. Open a pull request to main describing each tool; do not merge it. Andrew reviews first. Keep the managed Manus website separate and do not switch canonical repositories or publish the site as part of this pull request.

The branch must contain no API keys or passwords. Existing embedded Printful credentials must be removed from frontend source; preserve the product UI while moving provider authorization into server-side environment configuration. Document the need to rotate the previously exposed key; do not rewrite main or its history.

## Data, files, and migration stages

The supplied package is a point-in-time December 28 export, not a live synchronization service. Public read-only tools may use explicitly selected public snapshots and transferred public assets in the first integration stage. Clearly disclose that staff edits, authentication, imports, mail, API consumers, and ongoing updates require separately configured backend services before production cutover. Do not imply an imported public snapshot is live/current beyond its source dates. Preserve all source schemas and exports privately for subsequent backend migration; use no legacy six-app origin at runtime in the imported public features.

Do not modify, deploy to, disable, or delete the original apps, databases, files, schedules, or DNS. A future cutover requires current exports and testing before switching traffic.

## Privacy and secrets

The migration archive contains private Duals media applications/invites/signatures, staff activity, and unreleased bracket material. These must not enter client bundles, public assets, public feeds, or the public LanternBRP/NWCAStore repository. Export public records using explicit table/field allowlists. Never render private applicants or assume permission to release any bracket. Do not import old sessions or redacted invite tokens. Never add source credentials or secret values to Git or frontend configuration. Staff/admin functionality must remain unavailable until real authorization and infrastructure are configured.

## Acceptance

Validate restored exports and record row counts without exposing personal records. Test native public searches, division/season/category/state filters, pagination, available downloads, responsive rendering, internal navigation and deep links. Confirm imported runtime assets and requests do not depend on the six original Cloudflare domains. Run TypeScript, production build, and persistent regression tests for data transformations and filtering. Keep the public site unchanged until the completed migration stage has been reviewed and safely checkpointed.
