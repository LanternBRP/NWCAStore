#!/usr/bin/env python3
"""Export the published rankings archive only; never run remote migration scripts.

python3 scripts/migration/export_rankings.py --source /private/nwca-migration-package
The SQL is restored only to disposable local SQLite. Output is confined to this
app's data/nwca-public/rankings and its small homepage summary adapter.
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sqlite3
import tempfile
from urllib.parse import urlsplit, urlunsplit

DEFAULT_SOURCE = Path('/home/ubuntu/nwca-migration-review/nwca-migration-package')
ROOT = Path(__file__).resolve().parents[2]
CUTOFF = '2026-12-28T22:26:41Z'
RELEASE_COLUMNS = ('id', 'division', 'ranking_type', 'season', 'release_date',
                   'week_label', 'source', 'column_labels', 'source_url', 'receiving_votes')
ROW_COLUMNS = ('rank', 'name', 'school', 'conference', 'weight', 'record', 'points', 'previous')
CATALOG = {
    'NCAA D1 Men': ['Dual Team'],
    'NCAA D1 Mid-Major Men': ['Dual Team'],
    **{d: ['Dual Team', 'Tournament Team', 'Individual [National]', 'Individual [Regional]']
       for d in ['NCAA D2 Men', 'NCAA D3 Men', 'NCAA NC Women', 'NCAA D3 Women']},
    **{d: ['Team', 'Individual'] for d in ['3C2A Men', '3C2A Women', 'NJCAA Men',
                                        'NJCAA Women', 'NAIA Men', 'NAIA Women', 'NCWA Men', 'NCWA Women']},
}


def timestamp(value: str) -> datetime | None:
    # Fail closed: a malformed/non-UTC/ambiguous timestamp must not publish.
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)', value):
        return None
    try:
        return datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(timezone.utc)
    except ValueError:
        return None


def published(live_at: str, cutoff: str = CUTOFF) -> bool:
    end = timestamp(cutoff)
    if end is None:
        raise ValueError('Cutoff must be a valid UTC ISO timestamp')
    if live_at == '':
        return True
    live = timestamp(live_at)
    return live is not None and live <= end


def public_url(value: str) -> str:
    try:
        url = urlsplit(value.strip())
        host = (url.hostname or '').lower()
        if url.scheme not in ('https', 'http') or not host or url.username or url.password:
            return ''
        if host == 'nwcatech.org' or host.endswith('.nwcatech.org'):
            return ''
        return urlunsplit(url)
    except ValueError:
        return ''


def normalize_release(item: dict) -> dict:
    item = dict(item)
    if item['division'] == 'NCAA D1 Men' and item['ranking_type'] == 'Mid-Major Dual':
        item['division'], item['ranking_type'] = 'NCAA D1 Mid-Major Men', 'Dual Team'
    return item


def slug(name: str) -> str:
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def target_slug(name: str) -> str:
    return {'NCAA NC Women': 'ncaa-women', '3C2A Men': 'cccaa-men',
            '3C2A Women': 'cccaa-women'}.get(name, slug(name))


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n')


def project(db: sqlite3.Connection, cutoff: str = CUTOFF) -> tuple[dict, dict[int, list[dict]], dict]:
    db.row_factory = sqlite3.Row
    orphan_count = db.execute('SELECT COUNT(*) FROM ranking_rows WHERE release_id NOT IN (SELECT id FROM ranking_releases)').fetchone()[0]
    if orphan_count:
        raise ValueError(f'Archive has {orphan_count} orphan rows; refusing export')
    releases, rows, seen = [], {}, set()
    excluded = Counter()
    # live_at is examined privately and intentionally never serialized.
    query = 'SELECT ' + ','.join(RELEASE_COLUMNS) + ',live_at FROM ranking_releases ORDER BY release_date DESC,id DESC'
    for raw in db.execute(query):
        if not published(raw['live_at'], cutoff):
            excluded['publication_time'] += 1
            continue
        try:
            date = datetime.strptime(raw['release_date'], '%Y-%m-%d').date()
            valid_date = date.isoformat() == raw['release_date'] and date <= timestamp(cutoff).date()
        except ValueError:
            valid_date = False
        if not valid_date:
            excluded['release_date'] += 1
            continue
        release = normalize_release({key: raw[key] for key in RELEASE_COLUMNS})
        if release['division'] not in CATALOG or not re.fullmatch(r'\d{4}-\d{2}', release['season']):
            raise ValueError('Unknown public division or malformed season; review privately')
        if release['division'] == 'NCAA D3 Women' and release['season'] < '2027-28':
            raise ValueError('Future division gate violated')
        key = tuple(release[k] for k in ('division', 'ranking_type', 'season', 'release_date'))
        if key in seen:
            raise ValueError('Duplicate normalized public release key; review privately')
        seen.add(key)
        release['source_url'] = public_url(release['source_url'])
        release_rows = [dict(r) for r in db.execute(
            'SELECT ' + ','.join(ROW_COLUMNS) + ' FROM ranking_rows WHERE release_id=? ORDER BY rank ASC,id ASC', (release['id'],))]
        release['row_count'] = len(release_rows)
        release['file'] = f"rankings/releases/{release['id']}.json"
        rows[release['id']] = release_rows
        releases.append(release)
    seasons = sorted({r['season'] for r in releases}, reverse=True)
    divisions = []
    for name, defaults in CATALOG.items():
        extra = sorted({r['ranking_type'] for r in releases if r['division'] == name} - set(defaults))
        divisions.append({'name': name, 'slug': slug(name), 'targetSlug': target_slug(name),
                          'types': defaults + extra, 'starts': '2027-28' if name == 'NCAA D3 Women' else ''})
    catalog = {'snapshot': cutoff, 'readOnly': True, 'seasons': seasons, 'divisions': divisions,
               'release_count': len(releases), 'row_count': sum(len(r) for r in rows.values()), 'releases': releases}
    # Counts only: no metadata from hidden releases is put in the public catalog.
    audit = {'input_releases': db.execute('SELECT COUNT(*) FROM ranking_releases').fetchone()[0],
             'input_rows': db.execute('SELECT COUNT(*) FROM ranking_rows').fetchone()[0],
             'public_releases': len(releases), 'public_rows': catalog['row_count'],
             'excluded_counts': dict(excluded), 'orphans': orphan_count}
    return catalog, rows, audit


def make_summary(catalog: dict, rows: dict[int, list[dict]]) -> dict:
    divisions = []
    for d in catalog['divisions']:
        available = [r for r in catalog['releases'] if r['division'] == d['name']]
        if not available:
            continue
        season = max(r['season'] for r in available)
        available = [r for r in available if r['season'] == season]
        team = next((r for kind in ('Dual Team', 'Team', 'Tournament Team')
                     for r in available if r['ranking_type'] == kind), None)
        individual = next((r for kind in ('Individual [National]', 'Individual')
                           for r in available if r['ranking_type'] == kind), None)
        teams = []
        for row in rows.get(team['id'], [])[:10] if team else []:
            previous = str(row['previous'])
            last = int(previous) if re.fullmatch(r'[1-9]\d*', previous) else None
            difference = last - row['rank'] if last else 0
            teams.append({'rank': row['rank'], 'institution': row['name'], 'points': row['points'],
                          'previous': previous, 'lastRank': last,
                          'trend': ('up' if difference > 0 else 'down' if difference < 0 else 'steady') if last else 'new',
                          'trendAmount': abs(difference) if last else None})
        leaders = [{'weightClass': row['weight'], 'name': row['name'], 'school': row['school']}
                   for row in rows.get(individual['id'], []) if row['rank'] == 1] if individual else []
        chosen = team or individual or available[0]
        meta = lambda r: ({k: r[k] for k in ('id', 'ranking_type', 'release_date', 'week_label', 'source', 'source_url')} if r else None)
        divisions.append({'id': d['targetSlug'], 'label': d['name'], 'shortLabel': d['name'].replace('NCAA ', ''),
                          'gender': 'women' if 'Women' in d['name'] else 'men',
                          'lastUpdated': chosen['release_date'], 'pollDate': chosen['release_date'], 'season': season,
                          'description': f"Published archive snapshot; {chosen['source']}",
                          'teams': teams, 'topRankedIndividuals': leaders,
                          'receivingVotes': team['receiving_votes'] if team else '',
                          'sourceUrl': chosen['source_url'], 'teamRelease': meta(team), 'individualRelease': meta(individual),
                          'href': f"/rankings?division={d['slug']}&season={season}"})
    return {'snapshot': catalog['snapshot'], 'readOnly': True, 'divisions': divisions}


def export(source: Path) -> dict:
    # Never persist a restored source database inside the repository.
    with tempfile.TemporaryDirectory(prefix='nwca-rankings-') as tmp:
        with sqlite3.connect(Path(tmp) / 'private.sqlite') as db:
            db.executescript((source / 'data/rankings/schema.sql').read_text())
            db.executescript((source / 'data/rankings/data.sql').read_text())
            catalog, rows, audit = project(db)
    output = ROOT / 'data/nwca-public/rankings'
    # Remove only our generated release shards, including files removed by a stricter cutoff.
    shard_dir = output / 'releases'
    shard_dir.mkdir(parents=True, exist_ok=True)
    for old in shard_dir.glob('*.json'):
        old.unlink()
    for release_id, release_rows in rows.items():
        write_json(shard_dir / f'{release_id}.json', {'release_id': release_id, 'rows': release_rows})
    write_json(output / 'catalog.json', catalog)
    summary = make_summary(catalog, rows)
    write_json(output / 'summary.json', summary)
    write_json(ROOT / 'client/src/lib/migratedRankingsSummary.json', summary)
    # Public school fields only, no notes, contacts, upstream or audit records.
    raw = json.loads((source / 'files/import-sources/awards/logos.json').read_text())
    schools = []
    for school in raw['schools']:
        item = {key: school.get(key, '' if key != 'divisions' else [])
                for key in ('slug', 'school', 'state', 'divisions')}
        for key in ('logo', 'logo_on_light', 'logo_on_dark'):
            path = urlsplit(school.get(key) or '').path.lstrip('/')
            item[key] = f'logos/{path}' if path and '/' not in path and '..' not in path else ''
        schools.append(item)
    write_json(output / 'logos.json', {'schools': schools})
    return {**audit, 'seasons': len(catalog['seasons']),
            'populated_divisions': len(summary['divisions']), 'logo_schools': len(schools)}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE)
    args = parser.parse_args()
    print(json.dumps(export(args.source.resolve()), indent=2))
