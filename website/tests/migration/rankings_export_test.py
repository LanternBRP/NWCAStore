"""Run: python3 -m unittest discover -s tests/migration -p 'rankings*_test.py' -v"""
import importlib.util
import json
from pathlib import Path
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('rankings_export', ROOT / 'scripts/migration/export_rankings.py')
exporter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(exporter)


def database():
    db = sqlite3.connect(':memory:')
    db.executescript('''
    CREATE TABLE ranking_releases(id INTEGER,division TEXT,ranking_type TEXT,season TEXT,
      release_date TEXT,week_label TEXT,source TEXT,column_labels TEXT,source_url TEXT,
      receiving_votes TEXT,live_at TEXT,created_at TEXT,private_note TEXT);
    CREATE TABLE ranking_rows(id INTEGER,release_id INTEGER,rank INTEGER,name TEXT,school TEXT,
      conference TEXT,weight TEXT,record TEXT,points TEXT,previous TEXT,staff_note TEXT);
    ''')
    return db


def release(db, id=1, live_at='', division='NCAA D1 Men', kind='Dual Team', date='2026-12-20'):
    db.execute('INSERT INTO ranking_releases VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
               (id, division, kind, '2026-27', date, 'Poll', 'Public poll', '',
                'https://example.org/public-poll', 'Public votes', live_at, 'PRIVATE_CREATED', 'PRIVATE_NOTE'))
    db.execute('INSERT INTO ranking_rows VALUES(?,?,?,?,?,?,?,?,?,?,?)',
               (id, id, 1, 'Published team' if id == 1 else 'UNRELEASED_SENTINEL', '', '', '', '', '10.5', 'NR', 'PRIVATE_STAFF'))


class PublicationTests(unittest.TestCase):
    def test_cutoff_and_malformed_dates_fail_closed(self):
        for value in ['', '2026-12-28T22:26:41Z', '2026-12-28T22:26:41.000Z', '2026-12-01T00:00:00+00:00']:
            self.assertTrue(exporter.published(value), value)
        for value in ['2026-12-28T22:26:41.001Z', '2027-01-01T00:00:00Z', 'nonsense', '2026-12-28', '2026-12-28T22:00:00', '2026-13-28T22:26:41Z', ' ', None]:
            self.assertFalse(exporter.published(value), value)
        with self.assertRaises(ValueError):
            exporter.published('', 'invalid')

    def test_hidden_release_and_rows_never_projected(self):
        db = database()
        release(db)
        release(db, 2, '2027-01-01T00:00:00Z')
        release(db, 3, 'invalid')
        release(db, 4, '', date='2027-01-01')
        catalog, rows, audit = exporter.project(db)
        payload = json.dumps([catalog, rows, exporter.make_summary(catalog, rows)])
        self.assertEqual(catalog['release_count'], 1)
        self.assertEqual(set(rows), {1})
        self.assertEqual(audit['excluded_counts'], {'publication_time': 2, 'release_date': 1})
        for private in ['UNRELEASED_SENTINEL', 'PRIVATE_', 'live_at', 'created_at', 'staff_note', 'private_note']:
            self.assertNotIn(private, payload)
        self.assertEqual(set(rows[1][0]), set(exporter.ROW_COLUMNS))
        self.assertEqual(set(catalog['releases'][0]), set(exporter.RELEASE_COLUMNS) | {'file', 'row_count'})

    def test_duplicate_normalization_and_orphans_abort(self):
        db = database()
        release(db, division='NCAA D1 Men', kind='Mid-Major Dual')
        catalog, _, _ = exporter.project(db)
        self.assertEqual(catalog['releases'][0]['division'], 'NCAA D1 Mid-Major Men')
        self.assertEqual(catalog['releases'][0]['ranking_type'], 'Dual Team')
        release(db, 2, division='NCAA D1 Mid-Major Men')
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            exporter.project(db)
        db = database()
        db.execute("INSERT INTO ranking_rows VALUES(1,999,1,'orphan','','','','','','','')")
        with self.assertRaisesRegex(ValueError, 'orphan'):
            exporter.project(db)

    def test_future_division_gate_and_url_safety(self):
        db = database()
        release(db, division='NCAA D3 Women')
        with self.assertRaisesRegex(ValueError, 'division gate'):
            exporter.project(db)
        for url in ['javascript:alert(1)', 'https://rankings.nwcatech.org/a', 'https://logos.nwcatech.org/x', 'https://secret:token@example.org/x', '/relative']:
            self.assertEqual(exporter.public_url(url), '')
        self.assertEqual(exporter.public_url('https://example.org/poll'), 'https://example.org/poll')
        self.assertEqual(exporter.target_slug('NCAA NC Women'), 'ncaa-women')
        self.assertEqual(exporter.target_slug('3C2A Women'), 'cccaa-women')

    def test_generated_archive_integrity_and_summary_consistency(self):
        root = ROOT / 'data/nwca-public/rankings'
        catalog = json.loads((root / 'catalog.json').read_text())
        self.assertEqual(catalog['snapshot'], exporter.CUTOFF)
        self.assertTrue(catalog['readOnly'])
        self.assertEqual(catalog['release_count'], 815)
        self.assertEqual(catalog['row_count'], 68669)
        self.assertEqual(len(catalog['seasons']), 35)
        seen, total, rows = set(), 0, {}
        for item in catalog['releases']:
            key = tuple(item[k] for k in ('division', 'ranking_type', 'season', 'release_date'))
            self.assertNotIn(key, seen)
            seen.add(key)
            shard = json.loads((ROOT / 'data/nwca-public' / item['file']).read_text())
            self.assertEqual(shard['release_id'], item['id'])
            self.assertEqual(len(shard['rows']), item['row_count'])
            total += len(shard['rows'])
            rows[item['id']] = shard['rows']
            self.assertNotIn('live_at', item)
            self.assertNotIn('created_at', item)
            for row in shard['rows']:
                self.assertEqual(set(row), set(exporter.ROW_COLUMNS))
        self.assertEqual(total, catalog['row_count'])
        actual = json.loads((root / 'summary.json').read_text())
        self.assertEqual(actual, exporter.make_summary(catalog, rows))
        self.assertEqual(actual, json.loads((ROOT / 'client/src/lib/migratedRankingsSummary.json').read_text()))
        self.assertEqual(len(actual['divisions']), 13)
        for path in root.rglob('*.json'):
            text = path.read_text()
            self.assertNotIn('nwcatech.org', text)
            self.assertNotIn('RANKINGS_ADMIN_KEY', text)
        for school in json.loads((root / 'logos.json').read_text())['schools']:
            self.assertEqual(set(school), {'slug', 'school', 'state', 'divisions', 'logo', 'logo_on_light', 'logo_on_dark'})
            self.assertTrue(school['logo'].startswith('logos/'))


if __name__ == '__main__':
    unittest.main()
