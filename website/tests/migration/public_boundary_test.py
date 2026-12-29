#!/usr/bin/env python3
"""Validate actual generated public snapshots, never the raw private exports."""
from pathlib import Path
import json
import unittest

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data/nwca-public'
PRIVATE_KEYS = {'crm_contact_id', 'crm_org_id', 'unsubscribed_at', 'login_tokens', 'sessions', 'edit_links', 'school_invites', 'invite_token', 'password_hash', 'token_hash', 'signature', 'signature_ip', 'reviewer_email'}
LEGACY_ORIGINS = (
    'https://logos.nwcatech.org', 'https://rankings.nwcatech.org',
    'https://awards.nwcatech.org', 'https://duals.nwcatech.org',
    'https://nwca-where-to-wrestle.nwca-account.workers.dev',
    'https://nwca-state-profiles.nwca-account.workers.dev',
)


def inspect_keys(value, location):
    if isinstance(value, dict):
        for key, child in value.items():
            if key.lower() in PRIVATE_KEYS:
                raise AssertionError(f'Private key {key} in {location}')
            inspect_keys(child, location)
    elif isinstance(value, list):
        for child in value:
            inspect_keys(child, location)


class PublicMigrationBoundary(unittest.TestCase):
    def test_six_public_data_namespaces_exist(self):
        for app in ['logos', 'rankings', 'awards', 'duals', 'where-to-wrestle', 'state-profiles']:
            self.assertTrue((DATA / app).is_dir(), app)
            self.assertTrue(any((DATA / app).glob('*.json')), app)

    def test_generated_data_excludes_private_keys_and_old_origins(self):
        files = list(DATA.rglob('*.json'))
        self.assertTrue(files)
        for path in files:
            text = path.read_text()
            with self.subTest(file=str(path.relative_to(DATA))):
                inspect_keys(json.loads(text), str(path.relative_to(DATA)))
                for origin in LEGACY_ORIGINS:
                    self.assertNotIn(origin, text)

    def test_raw_exports_are_not_in_public_snapshots(self):
        for path in DATA.rglob('*'):
            if path.is_file():
                self.assertEqual(path.suffix, '.json', str(path))
        for forbidden in ['data.sql', 'schema.sql', 'changes.json', 'requests.json', 'attendees.json', 'invites.json', 'bracket_log.json', 'reviewers.json']:
            self.assertFalse(list(DATA.rglob(forbidden)), forbidden)

    def test_all_public_asset_mappings_are_owned_storage(self):
        manifest = json.loads((ROOT / 'client/src/lib/migration-assets.json').read_text())
        self.assertEqual(len(manifest), 944)
        self.assertTrue(all(url.startswith('/manus-storage/public/') for url in manifest.values()))
        self.assertFalse(any('admin/' in key or 'local-only/' in key for key in manifest))

    def test_public_media_manifest_excludes_signatures_and_legacy_pdf(self):
        manifest = json.loads((ROOT / 'migration/public-asset-manifest.json').read_text())
        runtime = json.loads((ROOT / 'client/src/lib/migration-assets.json').read_text())
        self.assertEqual(set(manifest), set(runtime))
        for key, record in manifest.items():
            self.assertTrue(key.startswith(('logos/', 'duals/img/')), key)
            self.assertIn(Path(key).suffix.lower(), {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'})
            self.assertFalse({'sig', 'sigs', 'signature', 'signatures'} & set(Path(key).parts), key)
            self.assertEqual(record['url'], runtime[key])


if __name__ == '__main__':
    unittest.main()
