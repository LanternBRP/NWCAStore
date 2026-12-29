#!/usr/bin/env python3
"""Project the existing public map snapshot; never read SQL, CRM or network data.

The original app is static. Its public data.json is the sole school/contact input.
No SQL restoration is needed or permitted by this exporter. Unknown fields are
ignored; unsupported program tags fail closed. Output is confined to this app.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit

DEFAULT_SOURCE = Path('/home/ubuntu/nwca-migration-review/nwca-migration-package')
OUTPUT = Path(__file__).resolve().parents[2] / 'data/nwca-public/where-to-wrestle'
DIVISIONS = ('D1', 'D2', 'D3', 'NAIA', 'NJCAA', 'CCCAA')
TAGS = {d + g for d in DIVISIONS for g in ('M', 'W')} | {'TR'}
SCHOOL_FIELDS = frozenset(('slug', 'name', 'state', 'city', 'logo', 'logoDark', 'tags', 'lat', 'lon', 'web', 'ctl', 'size', 'conf', 'hc'))
COACH_FIELDS = frozenset(('g', 'n', 'e', 'p'))


def text(value: object) -> str:
    return value.strip() if isinstance(value, str) else ''


def public_url(value: object) -> str:
    value = text(value)
    parsed = urlsplit(value)
    if parsed.scheme not in ('https', 'http') or not parsed.hostname or parsed.username or parsed.password:
        return ''
    # School destinations may be external; never ship a legacy tool origin.
    if parsed.hostname.endswith('nwcatech.org') or parsed.hostname.endswith('workers.dev') or parsed.hostname.endswith('pages.dev'):
        return ''
    return value


def logo_key(value: object) -> str:
    value = text(value)
    parsed = urlsplit(value)
    if parsed.scheme == 'https' and parsed.hostname == 'logos.nwcatech.org':
        relative = unquote(parsed.path).lstrip('/')
    elif value.startswith('logos/'):
        relative = value[6:].split('?')[0]
    else:
        return ''
    if not relative or any(p in ('..', '.') for p in relative.split('/')) or '\\' in relative:
        return ''
    return 'logos/' + str(PurePosixPath(relative))


def project_snapshot(raw: dict) -> dict:
    """Only deliberately public UI fields leave this function."""
    schools = []
    slugs = set()
    for original in raw['schools']:
        slug = text(original.get('slug'))
        if not slug or slug in slugs:
            raise ValueError('Missing or duplicate school slug')
        slugs.add(slug)
        tags = list(dict.fromkeys(original.get('tags', [])))
        if not tags or any(tag not in TAGS for tag in tags):
            raise ValueError('Unsupported public program tag')
        school = {key: text(original.get(key)) for key in ('slug', 'name', 'state', 'city')}
        for key, limit in (('lat', 90), ('lon', 180)):
            value = original[key]
            if not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value) or abs(value) > limit:
                raise ValueError('Invalid public coordinates')
            school[key] = value
        school['tags'] = tags
        for key in ('logo', 'logoDark'):
            school[key] = logo_key(original.get(key))
        website = public_url(original.get('web'))
        if website:
            school['web'] = website
        if text(original.get('conf')):
            school['conf'] = text(original['conf'])
        for key, allowed in (('ctl', (1, 2, 3)), ('size', (1, 2, 3, 4, 5))):
            if type(original.get(key)) is int and original[key] in allowed:
                school[key] = original[key]
        coaches = []
        for original_coach in original.get('hc', []):
            if original_coach.get('g') not in ('M', 'W', '') or not text(original_coach.get('n')):
                continue
            coach = {key: text(original_coach[key]) for key in ('g', 'n', 'e', 'p') if text(original_coach.get(key))}
            # Only name, program gender, public email and office phone from the
            # already-public app are authorized. No mobile/private upstream input.
            if coach.get('e') and ('@' not in coach['e'] or any(c in coach['e'] for c in '\r\n')):
                coach.pop('e')
            coaches.append(coach)
        if coaches:
            school['hc'] = coaches
        assert set(school) <= SCHOOL_FIELDS
        schools.append(school)
    states = {}
    for state, counters in raw['states'].items():
        if not isinstance(state, str) or len(state) != 2 or not state.isupper():
            raise ValueError('Invalid state code')
        states[state] = {tag: count for tag, count in counters.items()
                         if tag in TAGS and type(count) is int and count >= 0}
    schools.sort(key=lambda s: (s['name'].casefold(), s['slug']))
    tag_count = sum(len(s['tags']) for s in schools)
    matrix_count = sum(sum(row.values()) for row in states.values())
    return {
        'asOf': text(raw['asOf']), 'built': text(raw['built']),
        'readOnly': True,
        'scope': 'Public college programs; NCWA clubs excluded by the source.',
        'counts': {'schools': len(schools), 'programTags': tag_count,
                   'jurisdictions': len({s['state'] for s in schools}),
                   'stateMatrixRows': len(states), 'stateMatrixPrograms': matrix_count,
                   'coaches': sum(len(s.get('hc', [])) for s in schools)},
        'states': states, 'schools': schools,
    }


def public_topology(raw: dict) -> dict:
    if raw.get('type') != 'Topology':
        raise ValueError('Expected public TopoJSON')
    def geometry(item: dict) -> dict:
        result = {key: item[key] for key in ('type', 'arcs', 'id', 'coordinates') if key in item}
        if 'geometries' in item:
            result['geometries'] = [geometry(g) for g in item['geometries']]
        if 'properties' in item:
            result['properties'] = {'name': text(item['properties'].get('name'))}
        return result
    return {**{key: raw[key] for key in ('type', 'bbox', 'transform', 'arcs') if key in raw},
            'objects': {key: geometry(raw['objects'][key]) for key in ('states', 'nation')}}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE,
                        help='Private package root outside the repository (read-only)')
    args = parser.parse_args()
    source = args.source.resolve() / 'apps/where-to-wrestle/public'
    catalog = project_snapshot(json.loads((source / 'data.json').read_text()))
    topology = public_topology(json.loads((source / 'states.json').read_text()))
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, payload in (('catalog.json', catalog), ('states.json', topology)):
        (OUTPUT / name).write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(json.dumps({'asOf': catalog['asOf'], **catalog['counts']}, sort_keys=True))


if __name__ == '__main__':
    main()
