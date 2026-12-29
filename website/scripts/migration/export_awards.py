#!/usr/bin/env python3
"""Project the December 28, 2026 awards export into public, read-only shards.

Run from any directory: python3 scripts/migration/export_awards.py --source /private/package
The original SQL/CSV, CRM columns, changes, provenance URLs, free-text notes and
editorial flags are never copied. The only CLI destination is data/nwca-public/awards.
No network access, source importers, remote databases or deployment scripts are used.
"""
from __future__ import annotations

import argparse
import json
import re
import sqlite3
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SOURCE = Path('/home/ubuntu/nwca-migration-review/nwca-migration-package')
DESTINATION = ROOT / 'data/nwca-public/awards'
SOURCE_DATE = 'December 28, 2026'

# No SELECT *, private identifiers or unreviewed details in this projection.
WINNER_SQL = '''
SELECT w.id, w.award_id, w.year, w.sort_year, w.name, w.school, w.state,
       w.section, w.level, w.role, w.place,
       p.slug AS person_slug, p.name AS person_name,
       s.slug AS school_slug, s.name AS school_name, s.logo AS school_logo
FROM winners AS w
JOIN awards AS a ON a.id = w.award_id
JOIN divisions AS d ON d.key = a.division_key
LEFT JOIN people AS p ON p.id = w.person_id
LEFT JOIN schools AS s ON s.id = w.school_id
ORDER BY w.id
'''


def profile_bucket(slug: str) -> str:
    first = slug[:1].lower()
    return first if re.fullmatch(r'[a-z0-9]', first) else '_'


def canonical_logo(value: str, assets: dict[str, str]) -> str:
    """Only emit an existing project asset key, never a remote fallback."""
    if not value:
        return ''
    parsed = urlsplit(value)
    if parsed.netloc and parsed.netloc != 'logos.nwcatech.org':
        return ''
    path = unquote(parsed.path).lstrip('/')
    key = path if path.startswith('logos/') else 'logos/' + path
    return key if key in assets else ''


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


def export_public(db: sqlite3.Connection, destination: Path, assets: dict[str, str]) -> dict:
    """Explicit public joins only. Callable with an isolated fixture DB in tests."""
    db.row_factory = sqlite3.Row
    divisions = [dict(row) for row in db.execute('SELECT key, name, sort_order AS sortOrder FROM divisions ORDER BY sort_order, key')]
    awards = [dict(row) for row in db.execute('SELECT id, division_key AS divisionKey, key, name, category, sort_order AS sortOrder, place_label AS placeLabel FROM awards ORDER BY sort_order, id')]
    award_by_id = {a['id']: a for a in awards}
    integrity = db.execute('''SELECT COUNT(*) FROM winners w
        LEFT JOIN awards a ON a.id = w.award_id
        LEFT JOIN divisions d ON d.key = a.division_key
        LEFT JOIN people p ON p.id = w.person_id
        LEFT JOIN schools s ON s.id = w.school_id
        WHERE a.id IS NULL OR d.key IS NULL
          OR (w.person_id IS NOT NULL AND p.id IS NULL)
          OR (w.school_id IS NOT NULL AND s.id IS NULL)''').fetchone()[0]
    if integrity:
        raise ValueError(f'Broken public joins: {integrity}; no projection written')

    shards: dict[int, list] = {a['id']: [] for a in awards}
    profiles: dict[str, dict[str, dict]] = {'people': {}, 'schools': {}}
    search = []
    missing_logos = set()
    for raw in db.execute(WINNER_SQL):
        row = {
            'id': raw['id'], 'awardId': raw['award_id'], 'year': raw['year'],
            'sortYear': raw['sort_year'], 'name': raw['name'], 'school': raw['school'],
            'state': raw['state'], 'section': raw['section'], 'level': raw['level'],
            'role': raw['role'], 'place': raw['place'],
            'personSlug': raw['person_slug'] or '', 'schoolSlug': raw['school_slug'] or '',
            'schoolLogo': canonical_logo(raw['school_logo'] or '', assets),
        }
        if raw['school_logo'] and not row['schoolLogo']:
            missing_logos.add(raw['school_logo'].split('?')[0])
        shards[row['awardId']].append(row)
        search.append([row['awardId'], row['year'], row['sortYear'], row['name'], row['school']])
        # Only referenced public identities; no unreferenced table dump or upstream IDs.
        for kind, prefix in [('people', 'person'), ('schools', 'school')]:
            slug = raw[prefix + '_slug']
            if slug:
                profile = profiles[kind].setdefault(slug, {'name': raw[prefix + '_name'], 'rows': []})
                profile['rows'].append({k: row[k] for k in ('awardId', 'year', 'sortYear', 'name', 'school', 'level', 'role')})

    for award in awards:
        rows = shards[award['id']]
        years = sorted({(r['year'], r['sortYear']) for r in rows}, key=lambda item: (-item[1], item[0]))
        award['winnerCount'] = len(rows)
        award['years'] = list(dict.fromkeys(y for y, _ in years))
        award['firstYear'] = min((r['sortYear'] for r in rows if r['sortYear']), default=None)
        award['lastYear'] = max((r['sortYear'] for r in rows), default=None)
        award['states'] = sorted({r['state'] for r in rows if r['state']})
        award['levels'] = sorted({r['level'] for r in rows if r['level']})
        award['columns'] = {field: any(r[field] for r in rows) for field in ('place', 'school', 'state', 'section', 'level', 'role')}
        if award['divisionKey'] == 'high-school':
            award['columns']['role'] = False
        write_json(destination / 'winners' / f"{award['id']}.json", {'awardId': award['id'], 'rows': rows})
    for division in divisions:
        group = [a for a in awards if a['divisionKey'] == division['key']]
        division['awardCount'] = len(group)
        division['winnerCount'] = sum(a['winnerCount'] for a in group)
    for kind, identities in profiles.items():
        buckets = {char: {} for char in 'abcdefghijklmnopqrstuvwxyz0123456789_'}
        for slug, profile in identities.items():
            profile['rows'].sort(key=lambda r: (-r['sortYear'], award_by_id[r['awardId']]['name']))
            buckets[profile_bucket(slug)][slug] = profile
        for bucket, entries in buckets.items():
            write_json(destination / kind / f'{bucket}.json', entries)
    # Loaded only on the cross-award search page after a two-character query.
    search.sort(key=lambda r: (-r[2], r[3].lower()))
    write_json(destination / 'search.json', search)
    counts = {'divisions': len(divisions), 'awards': len(awards), 'winners': len(search),
              'people': len(profiles['people']), 'schools': len(profiles['schools']),
              'missingLogoReferences': len(missing_logos)}
    catalog = {'sourceDate': SOURCE_DATE, 'readOnly': True, 'counts': counts,
               'detailsPolicy': 'Unreviewed free-text notes and editorial flags are omitted. Staff editing and integration feeds are unavailable in this snapshot.',
               'divisions': divisions, 'awards': awards}
    write_json(destination / 'catalog.json', catalog)
    return counts


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE, help='Private extracted package root (outside the repository)')
    args = parser.parse_args()
    source = args.source.resolve()
    if source == ROOT or ROOT in source.parents:
        parser.error('The private source must remain outside the repository')
    assets = json.loads((ROOT / 'client/src/lib/migration-assets.json').read_text())
    # An in-memory disposable SQLite restoration cannot alter the source or a remote D1 DB.
    with sqlite3.connect(':memory:') as db:
        db.executescript((source / 'data/awards/schema.sql').read_text())
        db.executescript((source / 'data/awards/data.sql').read_text())
        counts = export_public(db, DESTINATION, assets)
    print(json.dumps(counts, sort_keys=True))


if __name__ == '__main__':
    main()
