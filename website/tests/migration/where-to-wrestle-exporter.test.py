"""Run with python3 tests/migration/where-to-wrestle-exporter.test.py."""
import copy
import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('export_where_to_wrestle', ROOT / 'scripts/migration/export_where_to_wrestle.py')
exporter = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(exporter)


class PublicSnapshotTests(unittest.TestCase):
    def setUp(self):
        self.raw = {'asOf': '2026-11-30', 'built': '2026-12-01T21:30:11.331Z',
                    'states': {'PA': {'D1M': 2, 'TR': 1, 'staff_count': 999, 'D2W': -1}},
                    'schools': [{'slug': 'test', 'name': '=Test College', 'city': 'City', 'state': 'PA',
                                 'lat': 40, 'lon': -75, 'tags': ['D1M', 'D2W'],
                                 'logo': 'https://logos.nwcatech.org/test.png?v=123',
                                 'logoDark': 'https://logos.nwcatech.org/variants/test.svg',
                                 'web': 'https://test.edu/', 'ctl': 1, 'size': 3, 'conf': 'Public conference',
                                 'programs': ['PRIVATE_ACCOUNT_LABEL'], 'crm_id': 'PRIVATE_CRM_ID',
                                 'notes': 'PRIVATE_STAFF_NOTE', 'changes': ['PRIVATE_CHANGE'],
                                 'hc': [{'g': 'W', 'n': 'Public coach', 'e': 'coach@test.edu', 'p': '555-123-4567',
                                         'mobile': 'PRIVATE_MOBILE', 'staff_id': 'PRIVATE_STAFF_ID'}]}],
                    'staff': 'PRIVATE_ROOT_STAFF', 'duals': 'PRIVATE_DUALS'}

    def test_explicit_allowlist_no_private_upstream_or_account_fields(self):
        result = exporter.project_snapshot(self.raw)
        payload = json.dumps(result)
        self.assertNotIn('PRIVATE_', payload)
        school = result['schools'][0]
        self.assertLessEqual(set(school), exporter.SCHOOL_FIELDS)
        self.assertLessEqual(set(school['hc'][0]), exporter.COACH_FIELDS)
        self.assertNotIn('programs', school)
        self.assertEqual(school['hc'][0], {'g': 'W', 'n': 'Public coach', 'e': 'coach@test.edu', 'p': '555-123-4567'})
        self.assertEqual(result['states']['PA'], {'D1M': 2, 'TR': 1})

    def test_only_canonical_logo_keys_and_safe_destinations(self):
        result = exporter.project_snapshot(self.raw)
        self.assertEqual(result['schools'][0]['logo'], 'logos/test.png')
        self.assertEqual(result['schools'][0]['logoDark'], 'logos/variants/test.svg')
        self.assertNotIn('nwcatech.org', json.dumps(result))
        for value in ['https://logos.nwcatech.org/../secret', 'https://logos.nwcatech.org/%2e%2e/secret', 'https://other.org/secret', 'logos/../secret']:
            self.assertEqual(exporter.logo_key(value), '')
        for value in ['javascript:alert(1)', 'data:text/html,hi', 'https://a:b@test.edu', 'https://old.workers.dev', 'https://logos.nwcatech.org']:
            self.assertEqual(exporter.public_url(value), '')

    def test_duplicate_slug_invalid_coordinates_and_unsupported_tags_fail_closed(self):
        for key, value in [('lat', 91), ('lon', float('nan')), ('lat', True), ('tags', ['NCWAM'])]:
            raw = copy.deepcopy(self.raw)
            raw['schools'][0][key] = value
            with self.assertRaises(ValueError):
                exporter.project_snapshot(raw)
        raw = copy.deepcopy(self.raw)
        raw['schools'] *= 2
        with self.assertRaises(ValueError):
            exporter.project_snapshot(raw)

    def test_topology_properties_are_allowlisted(self):
        raw = {'type': 'Topology', 'arcs': [], 'objects': {'states': {'type': 'GeometryCollection', 'geometries': [
            {'type': 'Polygon', 'id': '42', 'arcs': [], 'properties': {'name': 'Pennsylvania', 'staff': 'PRIVATE'}}]},
            'nation': {'type': 'GeometryCollection', 'geometries': []}, 'staff': {'private': True}}, 'private': 'PRIVATE'}
        result = exporter.public_topology(raw)
        self.assertNotIn('PRIVATE', json.dumps(result))
        self.assertEqual(set(result['objects']), {'states', 'nation'})

    def test_actual_projection_is_reproducible_and_confined_to_app(self):
        source = exporter.DEFAULT_SOURCE / 'apps/where-to-wrestle/public'
        catalog_path = ROOT / 'data/nwca-public/where-to-wrestle/catalog.json'
        catalog = json.loads(catalog_path.read_text())
        expected = exporter.project_snapshot(json.loads((source / 'data.json').read_text()))
        self.assertEqual(catalog, expected)
        self.assertEqual(catalog['counts'], {'schools': 475, 'programTags': 722, 'jurisdictions': 47,
                                            'stateMatrixRows': 47, 'stateMatrixPrograms': 717, 'coaches': 643})
        self.assertEqual(exporter.OUTPUT, catalog_path.parent)
        source_code = (ROOT / 'scripts/migration/export_where_to_wrestle.py').read_text()
        self.assertNotIn('requests.', source_code)
        self.assertNotIn('sqlite3.connect', source_code)
        self.assertNotIn('SELECT *', source_code)
        self.assertEqual(set(catalog_path.parent.iterdir()), {catalog_path, catalog_path.parent / 'states.json'})
        manifest = json.loads((ROOT / 'client/src/lib/migration-assets.json').read_text())
        missing = {s[k] for s in catalog['schools'] for k in ('logo', 'logoDark') if s[k] and s[k] not in manifest}
        self.assertEqual(missing, set())
        self.assertEqual(sum(bool(c.get('e')) for s in catalog['schools'] for c in s.get('hc', [])), 636)
        self.assertEqual(sum(bool(c.get('p')) for s in catalog['schools'] for c in s.get('hc', [])), 383)


if __name__ == '__main__':
    unittest.main()
