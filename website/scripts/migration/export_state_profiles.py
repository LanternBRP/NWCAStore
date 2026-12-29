#!/usr/bin/env python3
"""Project only the state-profiles app's deliberately public static JSON.

No SQL is read: this app has no database. Other apps' databases, private
workbooks, HTML, staff records, assets and deployment files are never opened.
The default source remains outside this repository. Output is confined to this
app's own public snapshot folder. No network access or upstream writes occur.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

DEFAULT_SOURCE = Path('/home/ubuntu/nwca-migration-review/nwca-migration-package')
OUTPUT = Path(__file__).resolve().parents[2] / 'data/nwca-public/state-profiles'
DIVISIONS = ('D1', 'D2', 'D3', 'NAIA', 'NJCAA', 'CCCAA')


def text(value: object) -> str:
    if not isinstance(value, str):
        raise ValueError('Expected a public text field')
    return value.strip()


def public_url(value: object, *, report: bool = False) -> str:
    value = text(value)
    if not value:
        return ''
    if re.search(r'[\x00-\x20\\]', value):
        raise ValueError('Malformed public URL')
    if '://' not in value:
        if ':' in value or value.startswith(('/', '\\')):
            raise ValueError('Unsupported public URL')
        value = 'https://' + value
    parsed = urlsplit(value)
    host = (parsed.hostname or '').lower()
    if parsed.scheme not in ('http', 'https') or not host or parsed.username or parsed.password:
        raise ValueError('Unsupported public URL')
    if any(host == suffix or host.endswith('.' + suffix) for suffix in ('workers.dev', 'pages.dev')):
        raise ValueError('Legacy app links must not enter the snapshot')
    if report and host != 'nwca1.sharepoint.com':
        raise ValueError('Original report URL is not the public SharePoint reference')
    return value


def project(source: Path) -> dict:
    root = source.resolve() / 'apps/state-profiles/public'
    # Explicit file allowlist; do not enumerate or copy the source tree.
    profiles_in = json.loads((root / 'profiles.json').read_text())
    trends_in = json.loads((root / 'trends.json').read_text())
    college_in = json.loads((root / 'college.json').read_text())
    profiles = {}
    for state, record in sorted(profiles_in.items()):
        contacts = []
        for row in record['c']:
            if len(row) != 3 or row[0] not in ('B', 'G', 'BG'):
                raise ValueError('Unsupported public representative tuple')
            contacts.append([text(row[0]), text(row[1]), text(row[2])])
        organizations = []
        for row in record['o']:
            if len(row) != 3:
                raise ValueError('Unsupported public organization tuple')
            organizations.append([text(row[0]), text(row[1]), public_url(row[2])])
        projected = {
            'b': public_url(record['b'], report=True),
            'g': public_url(record['g'], report=True),
            'c': contacts,
            'o': organizations,
        }
        for key in ('tb', 'tg'):
            if record.get(key):
                projected[key] = public_url(record[key])
        profiles[text(state)] = projected
    years = trends_in['years']
    if not isinstance(years, list) or not years or any(type(y) is not int for y in years):
        raise ValueError('Invalid public trend years')
    series = {}
    for state in profiles:
        series[state] = {}
        for gender in ('b', 'g'):
            values = trends_in['s'][state][gender]
            if len(values) != len(years) or any(v is not None and (type(v) is not int or v < 0) for v in values):
                raise ValueError('Invalid public participation series')
            # Preserve zero/null semantics and source corrections; never interpolate.
            series[state][gender] = values
    nf = [text(state) for state in trends_in['nf'] if state in profiles]
    college = {}
    for region, divisions in sorted(college_in.items()):
        if len(region) != 2 or not region.isalpha() or not region.isupper():
            raise ValueError('Invalid public college region')
        college[region] = {}
        for division in DIVISIONS:
            if division in divisions:
                value = divisions[division]
                if type(value) is not int or value < 0:
                    raise ValueError('Invalid public division count')
                college[region][division] = value
    return {
        'snapshotDate': '2026-12-28',
        'profiles': profiles,
        'trends': {'years': years, 'note': text(trends_in['note']), 'nf': nf, 's': series},
        'college': college,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE, help='Private migration package root (outside repo)')
    args = parser.parse_args()
    catalog = project(args.source)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / 'catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({
        'profiles': len(catalog['profiles']),
        'public_contact_tuples': sum(len(p['c']) for p in catalog['profiles'].values()),
        'public_organization_tuples': sum(len(p['o']) for p in catalog['profiles'].values()),
        'trend_states': len(catalog['trends']['s']),
        'years': len(catalog['trends']['years']),
        'college_regions': len(catalog['college']),
    }))


if __name__ == '__main__':
    main()
