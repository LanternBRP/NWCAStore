"""Run: python3 tests/migration/state-profiles-export.test.py (no private values printed)."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('state_profiles_export', ROOT / 'scripts/migration/export_state_profiles.py')
exporter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(exporter)


class PublicProjectionTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.source = Path(self.temp.name)
        self.public = self.source / 'apps/state-profiles/public'
        self.public.mkdir(parents=True)
        self.profile = {
            'b': 'https://nwca1.sharepoint.com/public-boys',
            'g': 'https://nwca1.sharepoint.com/public-girls',
            'c': [['BG', 'Authorized Public Rep', 'public@example.org']],
            'o': [['Public Association', '7176538009', 'www.example.org']],
            'tb': 'https://example.org/public-tournament',
            'crm_id': 'PRIVATE_SENTINEL', 'staff_id': 'PRIVATE_SENTINEL',
            'changes': [{'secret': 'PRIVATE_SENTINEL'}],
        }
        self.trends = {
            'years': [2024, 2025, 2026],
            'note': 'Zero or null means unavailable.',
            'nf': ['Pennsylvania'],
            's': {'Pennsylvania': {'b': [100, 110, 0], 'g': [None, 40, 50], 'secret': 'PRIVATE_SENTINEL'}},
            'private_workbook': 'PRIVATE_SENTINEL',
        }
        self.college = {'PA': {'D1': 3, 'staff': 'PRIVATE_SENTINEL'}}
        # These files must never be read or copied by this app's exporter.
        private = self.source / 'data/duals'
        private.mkdir(parents=True)
        (private / 'private.sql').write_text('INVALID SQL PRIVATE_SENTINEL embargo signature invite_token')
        (self.public / 'admin.json').write_text('not valid json PRIVATE_SENTINEL')
        self.write_fixture()

    def tearDown(self):
        self.temp.cleanup()

    def write_fixture(self):
        (self.public / 'profiles.json').write_text(json.dumps({'Pennsylvania': self.profile}))
        (self.public / 'trends.json').write_text(json.dumps(self.trends))
        (self.public / 'college.json').write_text(json.dumps(self.college))

    def test_only_allowlisted_public_fields_survive(self):
        output = exporter.project(self.source)
        self.assertEqual(set(output), {'snapshotDate', 'profiles', 'trends', 'college'})
        self.assertEqual(set(output['profiles']['Pennsylvania']), {'b', 'g', 'c', 'o', 'tb'})
        self.assertEqual(set(output['trends']), {'years', 'note', 'nf', 's'})
        self.assertEqual(set(output['trends']['s']['Pennsylvania']), {'b', 'g'})
        self.assertEqual(output['college'], {'PA': {'D1': 3}})
        self.assertNotIn('PRIVATE_SENTINEL', json.dumps(output))
        self.assertEqual(output['profiles']['Pennsylvania']['c'][0][2], 'public@example.org')
        self.assertEqual(output['profiles']['Pennsylvania']['o'][0][2], 'https://www.example.org')

    def test_missing_values_and_latest_fallback_input_are_not_fabricated(self):
        output = exporter.project(self.source)
        self.assertEqual(output['trends']['s']['Pennsylvania']['b'], [100, 110, 0])
        self.assertEqual(output['trends']['s']['Pennsylvania']['g'], [None, 40, 50])

    def test_only_approved_public_report_host(self):
        self.profile['b'] = 'https://private.example.org/workbook'
        self.write_fixture()
        with self.assertRaises(ValueError):
            exporter.project(self.source)

    def test_forbidden_resource_schemes_and_legacy_apps_fail_closed(self):
        for value in ['javascript:alert(1)', 'https://old.workers.dev', 'https://old.pages.dev', 'https://user:secret@example.org', '//example.org', 'file:///private']:
            with self.subTest(kind=value.split(':')[0]), self.assertRaises(ValueError):
                exporter.public_url(value)

    def test_unknown_contact_role_and_extra_tuple_fields_fail_closed(self):
        for row in [['ADMIN', 'Private', 'private@example.org'], ['B', 'Public', 'public@example.org', 'PRIVATE_SENTINEL']]:
            self.profile['c'] = [row]
            self.write_fixture()
            with self.assertRaises(ValueError):
                exporter.project(self.source)

    def test_invalid_series_fails_instead_of_repairing_data(self):
        for values in [[10], [10, -1, 30], [10, True, 30], [10, 'private', 30]]:
            self.trends['s']['Pennsylvania']['g'] = values
            self.write_fixture()
            with self.assertRaises(ValueError):
                exporter.project(self.source)

    def test_deterministic_and_confined_output_destination(self):
        self.assertEqual(exporter.project(self.source), exporter.project(self.source))
        self.assertEqual(exporter.OUTPUT, ROOT / 'data/nwca-public/state-profiles')
        self.assertFalse(str(exporter.DEFAULT_SOURCE).startswith(str(ROOT) + '/'))


if __name__ == '__main__':
    unittest.main()
