# Public rankings archive

This is a native React read-only adaptation of the original public rankings viewer. It uses the target NWCA layout and same-origin JSON, not the original app server or embedded HTML. Snapshot cutoff: **2026-12-28T22:26:41Z**. Original release dates range from January 13, 1993 to December 24, 2026.

## Data boundary and rebuild

From the repository root, run `python3 scripts/migration/export_rankings.py --source /private/path/nwca-migration-package`. The default source is the reviewed package outside this repository. The exporter restores only the rankings SQL export into a disposable local SQLite database and deletes that database when complete. It never invokes source deployment scripts or network services.

The exporter selects explicit public release and row column allowlists. Nonempty publication timestamps must be valid UTC ISO timestamps at or before the cutoff. Invalid/future timestamps and future/invalid release dates are excluded before any public file is written. It validates orphan rows, normalized duplicate release keys and the NCAA D3 Women season gate. The original source's Mid-Major mapping is applied before duplicate checks. Infrastructure history, name-fix lookup tables, creation/publication timestamps, staff/private fields, raw SQL and staged import files are not serialized. Database name-normalization triggers run during local restoration, as they do in the source application.

The current input contains 815 releases and 68,669 rows. All pass this snapshot's publication checks; excluded-release count is zero. There are no orphan rows or normalized logical duplicates. There are 35 populated seasons, 13 populated divisions and a 14-division catalog. NCAA D3 Women starts at 2027–28 and has no released data in this snapshot. Rows are sharded into 815 individual release files; the browser does not fetch the entire archive. The public logo catalog contains 712 public school identities and canonical asset keys; 707 base keys resolve in the transferred manifest. Missing mappings or missing school matches show text, never an old-origin fallback.

Only `data/nwca-public/rankings/**` and `client/src/lib/migratedRankingsSummary.json` are generated. Old generated release shards are cleared during each rebuild to prevent stale/unpublished files surviving a stricter cutoff. The ~35 KB summary is duplicated verbatim for static public consumption and the parent's homepage/division summary adapter. Its points and receiving-votes values retain the source's strings rather than coercing them into invented numeric metrics. Team summaries contain at most ten rows and individual summaries include all first-ranked athletes, including ties. The full viewer uses the archive, not the summary.

## Routes and query contract

The parent owns route registration. Render `pages/tools/RankingsHub.tsx` at `/rankings` and `/rankings/:division`.

- Canonical share URLs are `/rankings?division=<source-slug>&season=YYYY-YY&type=<stored-type>&release=YYYY-MM-DD&weight=<source-weight>`.
- `release` is the release date, never the database ID. Selection remains inside `/rankings`.
- Division parameters accept source names, source slugs and target aliases: `ncaa-women` maps to `NCAA NC Women`, `cccaa-men` to `3C2A Men`, and `cccaa-women` to `3C2A Women`.
- `/rankings/:division` accepts the same division aliases. Query division takes precedence.
- Explicit empty season/type combinations remain empty and are not replaced by fabricated rankings.
- Unknown/malformed selections fall back to valid catalog options. A future-gated division is not shown in an earlier season.

Public static files are `/nwca-data/rankings/catalog.json`, `/nwca-data/rankings/releases/<id>.json`, `/nwca-data/rankings/logos.json`, and `/nwca-data/rankings/summary.json`. These are static snapshots, not replacements for arbitrary-query `/api/v1` or Atom endpoints.

## Implemented parity

Division, season, Team/Individual, all stored ranking types (including Championship Finish), dated release history, older/newer navigation, release-derived historical weight classes, athlete/school/team/region search, regional group headings, source-ordered dynamic column labels, ties, HM, published previous values and movement, receiving votes, new/dropped teams compared with the prior same-season/type poll, local school logo aliases, source attribution, share links, CSV and publication TXT exports are implemented. CSV uses the existing shared formula-neutralizing serializer. Individual exports include every weight, matching the original; team exports follow the current search. Full rows scroll vertically/horizontally instead of hiding additional columns on narrow screens.

## Intentional omissions

No staff CMS, login, writes, previews, imports, AI extraction, scheduled publication or live synchronization is supplied. The snapshot must be rebuilt after an authorized review to update it. The optional animated season tracker, MP4/reel export, companion matchups and graphics are omitted; no fake controls claim those capabilities. Original archived PDF files have not been republished; the viewer retains allowed third-party source citations when present, and those links are not required to render tables. Legacy-host citations are removed. The old `embed` presentation mode/postMessage protocol is not carried forward: this native route retains the target site's navigation and footer. No developer API compatibility or Atom feed is claimed.

## Focused validation

- `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests/migration -p 'rankings*_test.py' -v`: five exporter/publication/privacy/integrity tests.
- `./node_modules/.bin/vitest run --root . tests/migration/rankings-domain.test.ts tests/migration/rankings-summary.test.ts --pool=forks --maxWorkers=1 --minWorkers=1`: ten domain tests plus three parent summary adapter tests. Every one of the 815 release-date deep links is round-tripped.
- `PYTHONDONTWRITEBYTECODE=1 python3 tests/migration/rankings_browser_test.py`: desktop/mobile Playwright checks for selections, regional/source columns, historical weights, search/empty, release navigation, aliases, CSV/TXT contents, formula neutralization, loading/error states, no legacy-origin requests or links, no page overflow and no page errors. Uses only the local target server, blocks legacy requests and fails if attempted.
- `./node_modules/.bin/tsc --noEmit --incremental false --pretty false`: passes at the latest validation point; unrelated app files are managed concurrently by the parent/other migrations.
