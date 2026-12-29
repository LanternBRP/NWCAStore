"""Run: python3 -m unittest discover -s tests/migration -p 'logos*_test.py' -v"""
import importlib.util
import json
from pathlib import Path
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('export_logos', ROOT / 'scripts/migration/export_logos.py')
exporter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(exporter)
ASSETS = {'logos/a.png': '/manus-storage/a.png', 'logos/dark.png': '/manus-storage/dark.png'}


class LogoExporterTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.db.executescript('''
            CREATE TABLE schools (
              slug TEXT, school TEXT, state TEXT, category TEXT, note TEXT, aliases TEXT,
              archive_divisions TEXT, ncwa_divisions TEXT, logo_url TEXT,
              logo_light_url TEXT, logo_dark_url TEXT, logo_status TEXT,
              logo_notes TEXT, logo_source TEXT, conference TEXT, city TEXT,
              athletics_url TEXT, updated_at TEXT
            );
            CREATE TABLE programs (school_slug TEXT, division TEXT, account_name TEXT, gender TEXT);
        ''')
        self.add_school('a', logo_status='pending', logo_notes='PRIVATE_REVIEWER',
                        logo_source='PRIVATE_ACQUISITION', note='Public dropped note',
                        aliases='Alpha|A|Alpha', archive_divisions='NAIA Men',
                        ncwa_divisions='NCWA D-I|NCWA D-I',
                        logo_dark_url='https://logos.nwcatech.org/dark.png')
        self.db.executemany('INSERT INTO programs VALUES (?, ?, ?, ?)', [
            ('a', 'Division I Men', 'PRIVATE_ACCOUNT_1', 'Men'),
            ('a', 'Division I Men', 'PRIVATE_ACCOUNT_2', 'Men'),
            ('a', 'Division I Women', 'PRIVATE_ACCOUNT_3', 'Women'),
        ])

    def tearDown(self):
        self.db.close()

    def add_school(self, slug, **values):
        values = {'slug': slug, 'school': slug.upper(), 'category': 'active',
                  'logo_url': 'https://logos.nwcatech.org/a.png', **values}
        self.db.execute(f'INSERT INTO schools ({", ".join(values)}) VALUES ({", ".join("?" for _ in values)})', tuple(values.values()))

    def test_public_allowlist_excludes_private_source_and_program_accounts(self):
        catalog = exporter.project_catalog(self.db, ASSETS)
        school = catalog['schools'][0]
        self.assertEqual(set(school), exporter.PUBLIC_FIELDS)
        self.assertNotIn('PRIVATE_', json.dumps(catalog))
        self.assertNotIn('account_name', json.dumps(catalog))
        self.assertEqual(school['note'], 'Public dropped note')
        self.assertEqual(school['aliases'], ['Alpha', 'A'])
        self.assertEqual(school['ncwa_divisions'], ['NCWA D-I'])
        self.assertEqual(catalog['sourceDate'], '2026-12-28')
        self.assertIs(catalog['readOnly'], True)

    def test_only_primary_non_null_controls_feed_not_approval(self):
        self.add_school('missing', logo_url=None, logo_status='ok')
        self.add_school('empty', logo_url='', logo_status='pending')
        catalog = exporter.project_catalog(self.db, ASSETS)
        self.assertEqual(catalog['count'], 2)
        self.assertEqual({s['slug'] for s in catalog['schools']}, {'a', 'empty'})

    def test_joined_divisions_precede_archive_and_dedupe(self):
        self.add_school('archive', category='closed', archive_divisions='3C2A Men|NAIA Women|3C2A Men')
        schools = {s['slug']: s for s in exporter.project_catalog(self.db, ASSETS)['schools']}
        self.assertEqual(schools['a']['divisions'], ['Division I Men', 'Division I Women'])
        self.assertEqual(schools['archive']['divisions'], ['3C2A Men', 'NAIA Women'])

    def test_image_variants_and_missing_asset_references(self):
        self.add_school('unmapped', logo_url='https://logos.nwcatech.org/absent.png')
        catalog = exporter.project_catalog(self.db, ASSETS)
        schools = {s['slug']: s for s in catalog['schools']}
        self.assertEqual(schools['a']['logo'], 'logos/a.png')
        self.assertEqual(schools['a']['logo_on_light'], 'logos/a.png')
        self.assertEqual(schools['a']['logo_on_dark'], 'logos/dark.png')
        self.assertIsNone(schools['unmapped']['logo'])
        self.assertEqual(catalog['missingAssetReferences'], 3)
        self.assertNotIn('https://', json.dumps(catalog))

    def test_arbitrary_hosts_traversal_and_unapproved_assets_fail_closed(self):
        for value in [None, '', 'https://example.org/a.png', 'http://logos.nwcatech.org/a.png',
                      'https://logos.nwcatech.org/../a.png', 'https://logos.nwcatech.org/%2e%2e/a.png',
                      'https://logos.nwcatech.org/a.svg', 'logos/a.png',
                      'https://logos.nwcatech.org/absent.png']:
            self.assertIsNone(exporter.asset_key(value, ASSETS), value)
        self.assertEqual(exporter.asset_key('https://logos.nwcatech.org/a.png?v=123', ASSETS), 'logos/a.png')
        self.assertIsNone(exporter.asset_key('https://logos.nwcatech.org/a.png', {'logos/a.png': 'https://unapproved.test/a.png'}))

    def test_unknown_categories_block_release(self):
        self.add_school('future', category='unapproved')
        with self.assertRaises(ValueError):
            exporter.project_catalog(self.db, ASSETS)

    def test_bundled_catalog_has_exact_public_shape_and_mapped_assets(self):
        catalog = json.loads((ROOT / 'data/nwca-public/logos/catalog.json').read_text())
        assets = json.loads((ROOT / 'client/src/lib/migration-assets.json').read_text())
        self.assertEqual(catalog['count'], len(catalog['schools']))
        self.assertEqual(catalog['count'], 713)
        self.assertEqual(len({s['slug'] for s in catalog['schools']}), 713)
        for school in catalog['schools']:
            self.assertEqual(set(school), exporter.PUBLIC_FIELDS)
            for key in ('logo', 'logo_on_light', 'logo_on_dark'):
                if school[key]:
                    self.assertTrue(school[key].startswith('logos/'))
                    self.assertIn(school[key], assets)
        self.assertNotIn('nwcatech.org', json.dumps(catalog))
        self.assertEqual(catalog['missingAssetReferences'], 15)


if __name__ == '__main__':
    unittest.main()
