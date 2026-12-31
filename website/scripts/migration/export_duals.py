#!/usr/bin/env python3
"""Project ONLY apps/duals/public/data JSON into this app's read-only snapshot.

No SQL, network, private exports, HTML, credentials, signature images, print PDFs,
or current brackets are opened. This intentionally has no private bracket input
or --output option: publication approval cannot be inferred in a static client.
Run: python3 scripts/migration/export_duals.py --source /path/to/package
"""
from __future__ import annotations
import argparse
import json
import re
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlsplit

DEFAULT_SOURCE = Path('/home/ubuntu/nwca-migration-review/nwca-migration-package')
OUTPUT = Path(__file__).resolve().parents[2] / 'data/nwca-public/duals'
DIVISIONS = ('d1m', 'd2m', 'd3m', 'ncw', 'd3w', 'naiam', 'naiaw')
SOURCE_DATE = '2026-12-28'
LEGACY_HOSTS = {'duals.nwcatech.org', 'rankings.nwcatech.org', 'logos.nwcatech.org',
                'awards.nwcatech.org', 'states.nwcatech.org', 'wrestle.nwcatech.org'}
INTERNAL_VIEWS = {'teams', 'schedule', 'brackets', 'archives', 'bracket-archive',
                  'program', 'watch', 'store', 'clear-bag', 'media', 'news', 'footage-agreement'}


def pick(value, fields):
    """A column-style allowlist; do not pass unreviewed nested objects through."""
    return {k: value[k] for k in fields if k in value}


def _decoded(value):
    """Inspect encoded names and paths without changing approved output URLs."""
    while True:
        decoded = unquote(value)
        if decoded == value:
            return value
        value = decoded


def _url_without_credentials(value):
    if not isinstance(value, str) or not value:
        return None
    try:
        parsed = urlsplit(value)
    except ValueError:
        return None
    # Reject even empty userinfo, and do this before any legacy-origin rewrite.
    if parsed.username is not None or parsed.password is not None:
        return None
    markers = ('token', 'password', 'passwd', 'secret', 'apikey', 'signature',
               'credential', 'authorization', 'authorisation', 'authentication')
    short_keys = ('auth', 'authkey', 'authcode', 'authheader', 'oauth', 'oauth2',
                  'pwd', 'sig', 'bearer')
    for key, _ in parse_qsl(parsed.query, keep_blank_values=True):
        key = _decoded(key).casefold()
        normalized = re.sub(r'[^a-z0-9]', '', key)
        words = re.split(r'[^a-z0-9]+', key)
        if (any(marker in normalized for marker in markers)
                or normalized.endswith(short_keys)
                or any(word in short_keys for word in words)):
            return None
    return parsed


def public_url(value):
    parsed = _url_without_credentials(value)
    if parsed is None:
        return ''
    if parsed.hostname == 'duals.nwcatech.org' or (not parsed.scheme and not parsed.netloc and value.startswith('/')):
        view = parsed.path.strip('/').removesuffix('.html')
        return '/duals' + ('?view=' + view if view in INTERNAL_VIEWS else '')
    if parsed.hostname == 'rankings.nwcatech.org':
        return '/rankings'
    if parsed.scheme != 'https' or not parsed.hostname:
        return ''
    # None of the six legacy apps is a runtime dependency, including variants.
    if parsed.hostname.endswith('.nwcatech.org') or parsed.hostname in LEGACY_HOSTS:
        return ''
    return value


def asset(value):
    parsed = _url_without_credentials(value)
    if parsed is None or parsed.scheme not in ('', 'http', 'https'):
        return ''
    decoded_path = _decoded(parsed.path)
    if '\\' in decoded_path or '..' in decoded_path.split('/'):
        return ''
    if re.search(r'(?:^|[/._-])(?:sigs?|signatures?)(?:[/._-]|$)', decoded_path, re.IGNORECASE):
        return ''
    path = parsed.path.lstrip('/')
    if parsed.hostname == 'logos.nwcatech.org':
        return 'logos/' + Path(path).name
    if path.startswith('img/') and '..' not in Path(path).parts:
        return 'duals/' + path
    return ''


def project(raw):
    """Pure allowlisted projection, testable without source/private fixtures."""
    site, teams, schedules, rankings, history, archive, photos = (
        raw[n] for n in ('site', 'teams', 'schedule', 'rankings-snapshot', 'history', 'bracket-archive', 'photos'))
    event = pick(site['event'], ('name', 'year', 'start', 'datesLabel', 'venue', 'city', 'host', 'watchAllLabel'))
    for k in ('storeUrl', 'watchAllUrl'):
        event[k] = public_url(site['event'].get(k))
    # This reviewed public redirect is not present in site.event.ticketsUrl.
    event['ticketsUrl'] = 'https://unitix.evenue.net/list/NWCA'
    divisions = []
    for item in site['divisions']:
        if item.get('id') not in DIVISIONS:
            continue
        d = pick(item, ('id', 'name', 'short', 'gender', 'individualRankings'))
        d['photo'] = asset(item.get('photo'))
        for k in ('opcUrl', 'bracketUrl'):
            d[k] = public_url(item.get(k))
        d['bracket'] = pick(item.get('bracket', {}), ('type', 'note', 'seeded', 'pairs'))
        divisions.append(d)
    team_fields = ('name', 'slug', 'conference', 'coach', 'city', 'coachYears', 'mascot', 'founded', 'finish2026', 'duals2026')
    clean_teams = {}
    for div in DIVISIONS:
        clean_teams[div] = []
        for t in teams.get(div, []):
            team = pick(t, team_fields)
            team['assistants'] = [v for v in t.get('assistants', []) if isinstance(v, str)]
            team['logo'] = asset(t.get('logo'))
            clean_teams[div].append(team)
    clean_schedules = {}
    for div in DIVISIONS:
        s = schedules.get(div, {})
        clean_schedules[div] = {
            'weighIns': [pick(w, ('day', 'time', 'detail')) for w in s.get('weighIns', [])],
            'days': [{'day': day['day'], 'rows': [pick(row, ('time', 'round', 'mats')) for row in day.get('rows', [])]} for day in s.get('days', [])],
            'notes': [n for n in s.get('notes', []) if isinstance(n, str)],
        }
    clean_rankings = pick(rankings, ('updated', 'season'))
    clean_rankings['divisions'] = {}
    for div in DIVISIONS:
        source = rankings['divisions'].get(div, {})
        division = pick(source, ('source',))
        for scope in ('team', 'national', 'regional'):
            if scope in source:
                release = pick(source[scope], ('source', 'type', 'week', 'date'))
                release['url'] = public_url(source[scope].get('url'))
                division[scope] = release  # Deliberately omit upstream release IDs.
        # Only slugs present in the reviewed event field, not unrelated schools.
        slugs = {t['slug'] for t in clean_teams[div]}
        division['teams'] = {}
        for slug, r in source.get('teams', {}).items():
            if slug not in slugs:
                continue
            record = pick(r, ('rank', 'record', 'points', 'previous', 'firstPlace', 'rv'))
            record['wrestlers'] = [pick(w, ('weight', 'name', 'nat', 'reg', 'region')) for w in r.get('wrestlers', [])]
            division['teams'][slug] = record
        clean_rankings['divisions'][div] = division
    clean_history = {'years': []}
    for y in history.get('years', []):
        clean_history['years'].append({
            'year': y['year'], 'source': public_url(y.get('source')),
            'divisions': [{'division': d['division'], 'places': [p for p in d.get('places', []) if isinstance(p, str)]} for d in y.get('divisions', [])],
        })
    clean_archive = {'sourceDate': SOURCE_DATE, 'years': []}
    for y in archive.get('years', []):
        year = pick(y, ('year', 'venue'))
        year['divisions'] = []
        for d in y.get('divisions', []):
            division = pick(d, ('id', 'name'))
            division['places'] = [p for p in d.get('places', []) if isinstance(p, str)]
            division['brackets'] = []
            for bracket in d.get('brackets', []):
                group = pick(bracket, ('label', 'flo'))
                group['bouts'] = []
                for b in bracket.get('bouts', []):
                    bout = pick(b, ('m', 'r', 'p', 'ts', 'bs', 'w'))
                    for side in ('t', 'b'):
                        bout[side] = pick(b.get(side) or {}, ('n', 's'))
                    group['bouts'].append(bout)
                division['brackets'].append(group)
            year['divisions'].append(division)
        clean_archive['years'].append(year)
    sponsors = {}
    for tier in ('title', 'presenting', 'hospitality', 'hydration'):
        sponsors[tier] = [dict(name=s['name'], logo=asset(s.get('logo')), url=public_url(s.get('url'))) for s in site.get('sponsors', {}).get(tier, [])]
    welcome = site.get('program', {}).get('welcome', {})
    # No signature, ads with unreviewed embedded QR, legacy PDF or poster links.
    program = {
        'welcome': {'title': welcome.get('title', 'Welcome'),
                    'paragraphs': [p for p in welcome.get('paragraphs', []) if isinstance(p, str)],
                    'signers': [pick(s, ('name', 'title')) for s in welcome.get('signers', [])]},
        'advertisers': [dict(sponsor=a['sponsor'], url=public_url(a.get('url'))) for a in site.get('program', {}).get('ads', [])],
    }
    recaps = []
    for a in site.get('archives', []):
        recap = pick(a, ('year', 'venue', 'headline'))
        recap.update(photo=asset(a.get('photo')), recapUrl=public_url(a.get('recapUrl')),
                     champions=[pick(c, ('division', 'team')) for c in a.get('champions', [])])
        recaps.append(recap)
    bag = site.get('clearBag', {})
    catalog = {
        'sourceDate': SOURCE_DATE, 'readOnly': True,
        'event': event, 'divisions': divisions, 'teams': clean_teams,
        'schedule': clean_schedules, 'rankings': clean_rankings, 'history': clean_history,
        'recaps': recaps, 'sponsors': sponsors, 'program': program,
        'clearBag': pick(bag, ('summary', 'allowed', 'notAllowed', 'note')),
        'releaseCalendar': [pick(s, ('division', 'at')) for s in site.get('bracketRelease', {}).get('schedule', []) if s.get('division') in DIVISIONS],
        'currentBrackets': {'available': False, 'reason': 'No approved current-bracket public snapshot was supplied. A scheduled release time alone does not authorize publication.'},
        'photos': [{'asset': asset(k), 'division': v} for k, v in photos.get('photos', {}).items() if v in DIVISIONS],
        'photoCredit': 'Photography by Justin Hoch',
    }
    # Defense in depth: projection must not retain any old origin.
    for result in (catalog, clean_archive):
        text = json.dumps(result)
        if '.nwcatech.org' in text:
            raise ValueError('Legacy origin survived public projection')
    return catalog, clean_archive


def export(source):
    public = Path(source).resolve() / 'apps/duals/public/data'
    # Literal file list only. Never walk the archive or open data/duals.
    names = ('site', 'teams', 'schedule', 'rankings-snapshot', 'history', 'bracket-archive', 'photos')
    raw = {name: json.loads((public / (name + '.json')).read_text()) for name in names}
    catalog, archive = project(raw)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for filename, payload in (('catalog.json', catalog), ('bracket-archive.json', archive)):
        (OUTPUT / filename).write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n')
    counts = {d: len(catalog['teams'][d]) for d in DIVISIONS}
    print(json.dumps({'teams': counts, 'totalTeams': sum(counts.values()),
                      'historyYears': len(catalog['history']['years']), 'bracketYears': len(archive['years']),
                      'archiveBouts': sum(len(b['bouts']) for y in archive['years'] for d in y['divisions'] for b in d['brackets'])}, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE)
    args = parser.parse_args()
    export(args.source)
