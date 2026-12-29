"""Targeted privacy/join tests: python3 -B -m unittest discover -s tests/migration -p 'awards_export_test.py'."""
import importlib.util
import json
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('export_awards', ROOT / 'scripts/migration/export_awards.py')
exporter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(exporter)


def fixture():
    db = sqlite3.connect(':memory:')
    db.executescript('''
        CREATE TABLE divisions (key TEXT, name TEXT, sort_order INTEGER);
        CREATE TABLE awards (id INTEGER, division_key TEXT, key TEXT, name TEXT, category TEXT, sort_order INTEGER, place_label TEXT, source_url TEXT, description TEXT, sponsor TEXT);
        CREATE TABLE people (id INTEGER, slug TEXT, name TEXT, crm_contact_id TEXT);
        CREATE TABLE schools (id INTEGER, slug TEXT, name TEXT, state TEXT, logo TEXT, crm_org_id TEXT);
        CREATE TABLE winners (id INTEGER, award_id INTEGER, year TEXT, sort_year INTEGER, person_id INTEGER, name TEXT, school_id INTEGER, school TEXT, state TEXT, section TEXT, role TEXT, place TEXT, notes TEXT, flag TEXT, source_url TEXT, level TEXT);
        CREATE TABLE changes (id INTEGER, payload TEXT);
        INSERT INTO divisions VALUES ('high-school', 'High School', 1);
        INSERT INTO awards VALUES (1, 'high-school', 'coaching', 'Coaching', 'coach', 1, 'Place', 'PRIVATE_PROVENANCE', 'PRIVATE_DESCRIPTION', 'PRIVATE_SPONSOR');
        INSERT INTO people VALUES (1, 'example-name', 'Example Name', 'PRIVATE_CONTACT_123');
        INSERT INTO people VALUES (2, 'unused-person', 'PRIVATE_UNUSED_PERSON', 'PRIVATE_CONTACT_456');
        INSERT INTO schools VALUES (1, 'example-school', 'Example School', 'PA', 'https://logos.nwcatech.org/example.png?v=1', 'PRIVATE_ORG_789');
        INSERT INTO schools VALUES (2, 'unused-school', 'PRIVATE_UNUSED_SCHOOL', 'PA', '', 'PRIVATE_ORG_012');
        INSERT INTO winners VALUES (1, 1, '2025/26', 2026, 1, 'Example Name', 1, 'Example School', 'PA', 'Section 1', 'Coach', '1', 'PRIVATE_NOTES', 'PRIVATE_FLAG', 'PRIVATE_WINNER_SOURCE', 'State');
        INSERT INTO changes VALUES (1, 'PRIVATE_AUDIT_PAYLOAD');
    ''')
    return db


class AwardsExportTests(unittest.TestCase):
    def test_explicit_allowlists_never_read_private_columns_or_staff_tables(self):
        db = fixture()
        forbidden = {'crm_contact_id', 'crm_org_id', 'notes', 'flag', 'source_url', 'description', 'sponsor', 'payload'}
        reads = []

        def authorize(action, table, column, database, trigger):
            if action == sqlite3.SQLITE_READ:
                reads.append((table, column))
                if table in {'changes', 'd1_migrations'} or column in forbidden:
                    return sqlite3.SQLITE_DENY
            return sqlite3.SQLITE_OK

        db.set_authorizer(authorize)
        with tempfile.TemporaryDirectory() as temp:
            destination = Path(temp) / 'awards'
            counts = exporter.export_public(db, destination, {'logos/example.png': '/storage/example.png'})
            self.assertEqual(counts, {'divisions': 1, 'awards': 1, 'winners': 1, 'people': 1, 'schools': 1, 'missingLogoReferences': 0})
            text = ''.join(p.read_text() for p in destination.rglob('*.json'))
            self.assertNotIn('PRIVATE_', text)
            self.assertNotIn('crm_', text)
            self.assertNotIn('unused-person', text)
            self.assertNotIn('unused-school', text)
            self.assertNotIn('https://', text)
            row = json.loads((destination / 'winners/1.json').read_text())['rows'][0]
            self.assertEqual(row['schoolLogo'], 'logos/example.png')
            self.assertEqual(row['personSlug'], 'example-name')
            self.assertEqual(row['year'], '2025/26')
            self.assertEqual(set(row), {'id', 'awardId', 'year', 'sortYear', 'name', 'school', 'state', 'section', 'level', 'role', 'place', 'personSlug', 'schoolSlug', 'schoolLogo'})
            catalog = json.loads((destination / 'catalog.json').read_text())
            self.assertFalse(catalog['awards'][0]['columns']['role'])
            self.assertTrue(catalog['readOnly'])
            self.assertEqual(catalog['sourceDate'], 'December 28, 2026')
        self.assertIn(('winners', 'name'), reads)

    def test_export_rejects_broken_joins_before_writing(self):
        for update in ['UPDATE winners SET award_id = 999', 'UPDATE winners SET person_id = 999', 'UPDATE winners SET school_id = 999', "UPDATE awards SET division_key = 'missing'"]:
            with self.subTest(update=update):
                db = fixture()
                db.execute(update)
                with tempfile.TemporaryDirectory() as temp:
                    destination = Path(temp) / 'awards'
                    with self.assertRaisesRegex(ValueError, 'Broken public joins'):
                        exporter.export_public(db, destination, {})
                    self.assertFalse(destination.exists())

    def test_missing_identity_is_allowed_but_not_fabricated(self):
        db = fixture()
        db.execute('UPDATE winners SET person_id = NULL, school_id = NULL')
        with tempfile.TemporaryDirectory() as temp:
            destination = Path(temp)
            counts = exporter.export_public(db, destination, {})
            self.assertEqual(counts['people'], 0)
            self.assertEqual(counts['schools'], 0)
            row = json.loads((destination / 'winners/1.json').read_text())['rows'][0]
            self.assertEqual(row['personSlug'], '')
            self.assertEqual(row['schoolSlug'], '')
            self.assertEqual(row['schoolLogo'], '')

    def test_asset_allowlist_and_no_legacy_fallback(self):
        assets = {'logos/example.png': 'project-storage'}
        self.assertEqual(exporter.canonical_logo('https://logos.nwcatech.org/example.png?v=123', assets), 'logos/example.png')
        self.assertEqual(exporter.canonical_logo('/logos/example.png', assets), 'logos/example.png')
        self.assertEqual(exporter.canonical_logo('https://private.example/example.png', assets), '')
        self.assertEqual(exporter.canonical_logo('https://logos.nwcatech.org/missing.png', assets), '')
        self.assertEqual(exporter.canonical_logo('javascript:alert(1)', assets), '')

    def test_reproducible_projection_and_profile_partitioning(self):
        with tempfile.TemporaryDirectory() as temp:
            a, b = Path(temp) / 'a', Path(temp) / 'b'
            exporter.export_public(fixture(), a, {})
            exporter.export_public(fixture(), b, {})
            files_a = {str(p.relative_to(a)): p.read_bytes() for p in a.rglob('*.json')}
            files_b = {str(p.relative_to(b)): p.read_bytes() for p in b.rglob('*.json')}
            self.assertEqual(files_a, files_b)
            self.assertEqual(set(json.loads((a / 'people/e.json').read_text())), {'example-name'})
            self.assertEqual(set(json.loads((a / 'schools/e.json').read_text())), {'example-school'})
            self.assertEqual(exporter.profile_bucket('../secret'), '_')


if __name__ == '__main__':
    unittest.main()
