#!/usr/bin/env python3
"""Verify the actual built frontend, not the development middleware."""
from pathlib import Path
import hashlib
import json
import unittest

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'data/nwca-public'
BUILD = ROOT / 'dist/public'


class BuiltPublicBoundary(unittest.TestCase):
    def test_frontend_and_declared_routes_exist(self):
        self.assertTrue((BUILD / 'index.html').is_file(), 'Run pnpm run build first')
        manifest = json.loads((BUILD / 'manus-routes.json').read_text())
        routes = {row['path'] for row in manifest['routes']}
        for route in ['/tools', '/logos', '/rankings', '/awards', '/duals', '/grow/where-to-wrestle', '/grow/state-map']:
            self.assertIn(route, routes)

    def test_all_snapshots_are_copied_without_changes(self):
        source_files = sorted(SOURCE.rglob('*.json'))
        self.assertTrue(source_files)
        built_files = sorted((BUILD / 'nwca-data').rglob('*'))
        built_files = [file for file in built_files if file.is_file()]
        self.assertEqual({file.relative_to(SOURCE) for file in source_files}, {file.relative_to(BUILD / 'nwca-data') for file in built_files})
        for source in source_files:
            target = BUILD / 'nwca-data' / source.relative_to(SOURCE)
            with self.subTest(file=str(source.relative_to(SOURCE))):
                self.assertEqual(hashlib.sha256(source.read_bytes()).digest(), hashlib.sha256(target.read_bytes()).digest())
                json.loads(target.read_text())

    def test_no_raw_private_exports_or_oversize_browser_files(self):
        for file in BUILD.rglob('*'):
            if not file.is_file():
                continue
            with self.subTest(file=str(file.relative_to(BUILD))):
                self.assertNotIn(file.suffix.lower(), {'.sql', '.sqlite', '.db', '.zip', '.env', '.csv'})
                self.assertLess(file.stat().st_size, 30 * 1024 * 1024)
                self.assertNotIn(file.name.lower(), {'requests.json', 'attendees.json', 'invites.json', 'reviewers.json', 'sessions.json', 'changes.json'})


if __name__ == '__main__':
    unittest.main()
