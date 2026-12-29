# Native NWCA tools — public migration stage

## What is implemented

The six supplied apps are now native React pages in the existing NWCA website, not iframes or links to the old apps. Public data is projected from the December 28, 2026 package using explicit allowlists and included in the static production output. There is no live synchronization or staff editing service.

| Tool | Internal route | Imported public scope |
| --- | --- | --- |
| Logo Library | `/logos` | 713 public-feed schools; current/archive, division/search, variants and available downloads |
| Rankings | `/rankings` | 815 releases, 68,669 rows, 35 seasons; release shards and shared homepage/division summaries |
| Awards | `/awards` | 16 divisions, 90 awards, 46,497 winners; public people/school honors and on-demand search |
| National Duals | `/duals` | 113 teams in seven divisions, schedules, available results/bracket archives and native printable program |
| Where to Wrestle | `/grow/where-to-wrestle` | 475 schools, 722 program tags; native SVG map, filters and public directory contacts |
| State Profiles | `/grow/state-map` | 50 imported profiles, public representatives/resources, trends and separately dated historical data |

`/tools` is the internal directory. Ranking previews on the homepage and division tabs share the exported summary rather than the previous placeholder rankings. Division content remains inline. Program-map legend clicks isolate a division; clicking it again resets the selection. Multi-select is separate.

Public data uses its real underlying dates. In particular, the programs directory is as of November 30, 2026; historical scholastic figures are not relabeled as current. The programs directory's 722 tags and separate 717-program state matrix have different scope and remain explicitly distinguished.

## Data and media ownership

- Only `data/nwca-public/**` is exposed at `/nwca-data/**`; it is copied into `dist/public/nwca-data` during build.
- The GitHub review uses 944 manifest-approved public images. `client/src/lib/migration-assets.json` resolves canonical asset keys to owned same-origin paths. Unknown or missing assets do not fall back to old origins.
- `migration/public-asset-manifest.json` records approved public object provenance, hashes and destinations. It contains no private database records.
- Large media are not stored in `client/public` or client source. Raw migration inputs and private database exports remain outside this repository.
- The legacy program PDF and signature images are excluded from the GitHub manifests, media archive and built output. The native program is independently rendered and printable. The December 28 intake/validation records describe the earlier 946-file migration baseline; the December 29 review validation records this narrower delivery.

### Independent hosting

For the developer build, download and retain the public-only ZIP linked in the pull request. Do not use or publish the full private migration package.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run assets:prepare /path/to/nwca-public-tool-assets-2026-12-29.zip
corepack pnpm run build:handoff
corepack pnpm run preview:handoff
```

The public-media preparer verifies the ZIP hash, every path, size and file hash, then extracts only approved public media to ignored `assets/manus-storage/public/`. The independent handoff config serves and copies these same-origin paths; it never imports private exports or requires a Manus account at runtime. The build checks that all approved media exists. The download link expires, so retain the ZIP or place it in your own build-artifact storage. Host `dist/public` with SPA fallback and normal JSON/image MIME types. Route `/api/printful/*` to the Node host if you want the existing shop catalog; static-only hosting cannot implement that server API.

The optional portability check builds a clean local copy from the same public-only archive and reuses installed dependencies. It verifies media hashes and byte-identical public snapshots without a provider credential or Manus runtime:

```sh
python3 -B tests/migration/portability_check.py --zip /path/to/nwca-public-tool-assets-2026-12-29.zip
```

## What is not migrated or enabled

Do not describe this stage as a complete backend migration. Staff editing, authentication/SSO, audit/undo, imports, scheduled refreshes, authenticated feeds, media applications/invitations/signatures, email and operational APIs require real backend services and authorization. The static SPA host is not that backend. The broader site's AMS/Stripe/Shopify integrations are also separate from this work.

Private applicant/attendee/reviewer/invite/session/signature data, staff activity and CRM identifiers are not shipped. Unreviewed awards notes, educational free text and editorial flags are omitted. No current Duals bracket payload is published, even after a calendar release time; an approved payload must be supplied and reviewed.

Source gaps and parity reductions include:

- Several original school logo files are absent. Affected records stay searchable, with honest unavailable-image states rather than guessed or legacy images.
- The source's NAIA Women field has 17 entries versus a configured 16-line bracket; all 17 are retained without inventing a draw.
- The illustrated legacy flipbook and its QR-linked downloads are not reproduced. The native print program uses the supplied public event information.
- State Profiles' 100 original SharePoint chart documents were not supplied as files. References remain clearly external and may require permission.
- No public current-news feed or operational media-submission backend was supplied for Duals.
- Optional rankings animation/reel exports, old developer feed/Atom/embed compatibility and companion graphics/matchup services are not included.
- Program radius is estimated straight-line distance, not driving time. Optional third-party ZIP lookup can fail gracefully.

## Updating data safely

The six `scripts/migration/export_*.py` scripts accept their documented source options and generate only their own public namespace. Re-run them against a current authorized export, review changes, then build and test. Rankings require an explicit publication cutoff and reject malformed/future embargoes before files are emitted. Do not implement hidden-but-public embargo data in the client.

Do not run upstream Cloudflare deployment/migration scripts, change DNS, disable the original apps or delete their data. Those services remain untouched until a separately tested cutover. The public GitHub repository must never receive the raw migration package or private exports.

## Validation commands

```sh
corepack pnpm run check
corepack pnpm exec vitest run --config vite.handoff.config.ts --root . tests/migration/awards.test.ts tests/migration/duals.test.ts tests/migration/rankings-domain.test.ts tests/migration/rankings-summary.test.ts tests/migration/shared-tools.test.ts tests/migration/printful-server.test.ts --maxWorkers=2 --minWorkers=1
node --import tsx --test tests/migration/logos.test.ts tests/migration/where-to-wrestle.test.ts tests/migration/state-profiles.test.ts
python3 -B -m unittest discover -s tests/migration -p '*export_test.py' -v
python3 -B tests/migration/where-to-wrestle-exporter.test.py
python3 -B tests/migration/state-profiles-export.test.py
python3 -B tests/migration/public_boundary_test.py
python3 -B tests/migration/security_source_test.py
corepack pnpm run build:handoff
python3 -B tests/migration/build_boundary_test.py
python3 -B tests/migration/browser_smoke.py --origin http://127.0.0.1:4173
```

Each app also has persistent browser interaction tests in `tests/migration`. Integrated route checks exercise the full App on desktop and mobile, detect horizontal overflow, alerts and uncaught errors, and block/report old-origin links and requests. Static-output checks verify all public JSON files are byte-identical to the source snapshots and exclude raw exports.

The rankings and programs interaction suites intentionally import source modules to test shared CSV helpers; run those two against `dev:handoff`, not a production static preview. Production route/inline-ranking checks and logos/awards/Duals/state-profile/Printful browser suites run against the production preview or Node host. Each supports its documented local-origin option or environment variable. `printful-browser.test.py` uses only synthetic products and makes no checkout/provider call.

## Repository and release status

This delivery is on a new `LanternBRP/NWCAStore` branch created from latest main, including the existing Printful work. It is intended for Andrew's pull-request review, not automatic merge or publication. The separate Manus website and its published site remain unchanged. See `../../docs/NWCA-TOOLS-REVIEW.md` for independent setup, the narrowly scoped Printful credential remediation, and review requirements. Earlier root checksum/provenance files describe the November handoff rather than this PR.
