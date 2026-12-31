#!/usr/bin/env python3
"""Project the authorized public logos feed; never publish source exports.

Usage: python3 scripts/migration/export_logos.py [--source /private/package]
Reads only data/logos schema/data into disposable in-memory SQLite. Public
program projection is school_slug + division; account_name is never selected.
Writes only data/nwca-public/logos/catalog.json. Assets must already be approved
in client/src/lib/migration-assets.json; no network or remote commands are used.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path, PurePosixPath
import sqlite3
from urllib.parse import unquote, urlsplit

REPO = Path(__file__).resolve().parents[2]
DEFAULT_SOURCE = Path('/home/ubuntu/nwca-migration-review/nwca-migration-package')
SOURCE_DATE = '2026-12-28'
SCHOOL_SQL = '''
SELECT slug, school, state, category, note, aliases, archive_divisions,
       ncwa_divisions, logo_url, logo_light_url, logo_dark_url
FROM schools WHERE logo_url IS NOT NULL ORDER BY school, slug
'''
PROGRAM_SQL = '''
SELECT school_slug, division FROM programs
WHERE division IS NOT NULL ORDER BY rowid
'''
PUBLIC_FIELDS = {
    'slug', 'school', 'state', 'category', 'note', 'aliases', 'divisions',
    'ncwa_divisions', 'logo', 'logo_on_light', 'logo_on_dark',
}


def split_labels(value: str | None) -> list[str]:
    return list(dict.fromkeys(part for part in (value or '').split('|') if part))


def asset_key(value: str | None, assets: dict[str, str]) -> str | None:
    """Allow only approved logo paths, never arbitrary URLs or traversal."""
    if not value:
        return None
    parsed = urlsplit(value)
    if parsed.scheme != 'https' or parsed.netloc != 'logos.nwcatech.org':
        return None
    path = unquote(parsed.path).lstrip('/')
    if not path or '\\' in path or any(p in ('.', '..') for p in path.split('/')):
        return None
    if PurePosixPath(path).suffix.lower() != '.png':
        return None
    key = f'logos/{path}'
    return key if assets.get(key, '').startswith('/manus-storage/') else None


def project_catalog(db: sqlite3.Connection, assets: dict[str, str]) -> dict:
    db.row_factory = sqlite3.Row
    programs: dict[str, list[str]] = defaultdict(list)
    # Only divisions are used by the public UI. Never select account names.
    for row in db.execute(PROGRAM_SQL):
        if row['division']:
            programs[row['school_slug']].append(row['division'])
    schools = []
    missing = 0
    for row in db.execute(SCHOOL_SQL):
        category = row['category'] or 'active'
        if category not in {'active', 'ncwa', 'dropped', 'closed'}:
            raise ValueError('Unexpected category; review before public release')
        primary = row['logo_url']
        light = row['logo_light_url'] or primary
        dark = row['logo_dark_url'] or primary
        images = [asset_key(value, assets) for value in (primary, light, dark)]
        missing += sum(value is None for value in images)
        # Joined divisions take precedence, never merge archive labels.
        divisions = list(dict.fromkeys(programs.get(row['slug'], [])))
        if not divisions:
            divisions = split_labels(row['archive_divisions'])
        school = {
            'slug': row['slug'], 'school': row['school'], 'state': row['state'] or None,
            'category': category, 'note': row['note'] or None,
            'aliases': split_labels(row['aliases']), 'divisions': divisions,
            'ncwa_divisions': split_labels(row['ncwa_divisions']),
            'logo': images[0], 'logo_on_light': images[1], 'logo_on_dark': images[2],
        }
        assert set(school) == PUBLIC_FIELDS
        schools.append(school)
    return {
        'sourceDate': SOURCE_DATE, 'readOnly': True, 'count': len(schools),
        'missingAssetReferences': missing, 'schools': schools,
    }


def export(source: Path) -> dict:
    source = source.resolve()
    if source == REPO or REPO in source.parents:
        raise ValueError('Keep original exports outside the website repository')
    assets = json.loads((REPO / 'client/src/lib/migration-assets.json').read_text())
    with sqlite3.connect(':memory:') as db:
        for filename in ('schema.sql', 'data.sql'):
            db.executescript((source / 'data/logos' / filename).read_text())
        catalog = project_catalog(db, assets)
    output = REPO / 'data/nwca-public/logos/catalog.json'
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({
        'schools': catalog['count'],
        'categories': dict(Counter(s['category'] for s in catalog['schools'])),
        'missingAssetReferences': catalog['missingAssetReferences'],
        'output': str(output),
    }, sort_keys=True))
    return catalog


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE)
    export(parser.parse_args().source)
