"""Run: python3 -m unittest discover -s tests/migration -p 'duals_export_test.py'."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('duals_exporter', ROOT / 'scripts/migration/export_duals.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

CREDENTIAL_KEYS = (
    'token', 'TOKEN', 'access_token', 'access-token', 'accessToken', 'refresh_token',
    'id_token', 'password', 'pass-word', 'passwd', 'pwd', 'secret', 'client_secret',
    'api-key', 'api_key', 'apiKey', 'auth', 'auth_key', 'authToken', 'authorization',
    'authentication', 'oauth_token', 'signature', 'Signature', 'sig',
    'X-Amz-Signature', 'X-Amz-Credential', 'X-Goog-Signature', 'X-Goog-Credential',
    't%6fken', 'api%2Dkey', 'access%255Ftoken', 'auth%5Bkey%5D',
)


def fixture():
    # Synthetic public data only; no private export is used as a fixture.
    return {
        'site': {'event': {'name': 'Event', 'year': 2027, 'secret': 'DO_NOT_EXPORT'},
                 'divisions': [{'id': 'd1m', 'name': 'Men', 'photo': 'img/m-scramble.jpg', 'bracket': {'type': 'pools', 'editor': 'DO_NOT_EXPORT'}}],
                 'sponsors': {'title': [{'name': 'Sponsor', 'logo': 'img/sponsors/a.png', 'url': 'https://example.com', 'token': 'DO_NOT_EXPORT'}]},
                 'clearBag': {'summary': 'Policy', 'private': 'DO_NOT_EXPORT'},
                 'program': {'pdf': 'program/legacy.pdf', 'welcome': {'title': 'Welcome', 'paragraphs': ['Hello'], 'signers': [{'name': 'Public signer', 'title': 'Director', 'signature': 'DO_NOT_EXPORT'}]}, 'ads': []},
                 'bracketRelease': {'schedule': [{'division': 'd1m', 'at': '2000-01-01T10:00:00-06:00', 'approved_by': 'DO_NOT_EXPORT'}]},
                 'currentBrackets': {'seeds': ['DO_NOT_EXPORT'], 'approved_at': '2000-01-01'}, 'requests': ['DO_NOT_EXPORT']},
        'teams': {'d1m': [{'name': 'Public School', 'slug': 'public-school', 'logo': 'https://logos.nwcatech.org/public-school.png?v=1', 'assistants': ['Public Coach'], 'email': 'DO_NOT_EXPORT', 'crm_contact_id': 'DO_NOT_EXPORT'}]},
        'schedule': {'d1m': {'weighIns': [{'day': 'Friday', 'time': '8:00', 'detail': 'Info', 'token': 'DO_NOT_EXPORT'}], 'days': [{'day': 'Friday', 'private': 'DO_NOT_EXPORT', 'rows': [{'time': '9:00', 'round': 'Pool', 'mats': '1', 'secret': 'DO_NOT_EXPORT'}]}]}},
        'rankings-snapshot': {'updated': '2026-12-28', 'season': '2026-27', 'divisions': {'d1m': {'team': {'id': 'DO_NOT_EXPORT', 'source': 'Public poll', 'url': 'https://rankings.nwcatech.org/'}, 'teams': {'public-school': {'rank': 1, 'staff': 'DO_NOT_EXPORT', 'wrestlers': [{'name': 'Public Wrestler', 'weight': '125', 'nat': 1, 'signature': 'DO_NOT_EXPORT'}]}, 'unrelated-school': {'rank': 'DO_NOT_EXPORT'}}}}},
        'history': {'years': [{'year': 2026, 'divisions': [{'division': 'Men', 'places': ['Public School'], 'staff': 'DO_NOT_EXPORT'}], 'private': 'DO_NOT_EXPORT'}]},
        'bracket-archive': {'years': [{'year': 2026, 'venue': 'Public venue', 'editor': 'DO_NOT_EXPORT', 'divisions': [{'id': 'd1m', 'name': 'Men', 'places': ['Public School'], 'approved_by': 'DO_NOT_EXPORT', 'brackets': [{'label': 'Final', 'token': 'DO_NOT_EXPORT', 'bouts': [{'m': 1, 'r': 'Final', 'p': 1, 'ts': '10', 'bs': '5', 'w': 't', 'private': 'DO_NOT_EXPORT', 't': {'n': 'Public School', 's': 'public-school', 'id': 'DO_NOT_EXPORT'}, 'b': {'n': 'Other School', 's': 'other-school'}}]}]}]}]},
        'photos': {'photos': {'img/m-scramble.jpg': 'd1m'}, 'private': 'DO_NOT_EXPORT'},
    }


class PublicExportTests(unittest.TestCase):
    def test_nested_explicit_allowlists_remove_all_synthetic_private_fields(self):
        raw = fixture()
        original = copy.deepcopy(raw)
        catalog, archive = module.project(raw)
        self.assertNotIn('DO_NOT_EXPORT', json.dumps([catalog, archive]))
        self.assertEqual(raw, original)
        self.assertEqual(catalog['teams']['d1m'][0]['logo'], 'logos/public-school.png')
        self.assertEqual(catalog['rankings']['divisions']['d1m']['team']['url'], '/rankings')
        self.assertEqual(catalog['rankings']['divisions']['d1m']['teams']['public-school']['wrestlers'][0]['nat'], 1)
        self.assertFalse(catalog['currentBrackets']['available'])
        self.assertEqual(set(catalog['currentBrackets']), {'available', 'reason'})
        self.assertNotIn('pdf', catalog['program'])
        self.assertNotIn('signature', catalog['program']['welcome']['signers'][0])

    def test_elapsed_time_does_not_publish_current_payload(self):
        catalog, _ = module.project(fixture())
        self.assertEqual(catalog['releaseCalendar'][0]['at'], '2000-01-01T10:00:00-06:00')
        self.assertFalse(catalog['currentBrackets']['available'])
        self.assertNotIn('seeds', json.dumps(catalog['currentBrackets']))

    def test_no_old_origins_or_unsafe_schemes(self):
        for url in ['javascript:alert(1)', 'http://example.com', '//example.com', 'https://awards.nwcatech.org/a', 'https://another.nwcatech.org/']:
            self.assertEqual(module.public_url(url), '')
        self.assertEqual(module.public_url('https://duals.nwcatech.org/teams'), '/duals?view=teams')
        self.assertEqual(module.public_url('/bracket-archive.html'), '/duals?view=bracket-archive')
        self.assertEqual(module.public_url('https://unitix.evenue.net/list/NWCA'), 'https://unitix.evenue.net/list/NWCA')
        self.assertEqual(module.asset('img/../private.png'), '')
        self.assertEqual(module.asset('https://other.example/logo.png'), '')

    def test_userinfo_is_rejected_before_legacy_rewrites(self):
        for host in ('example.com', 'duals.nwcatech.org', 'rankings.nwcatech.org'):
            for userinfo in ('sample-user', 'sample-user:synthetic-password', ':synthetic-password', ''):
                url = f'https://{userinfo}@{host}/teams'
                with self.subTest(url=url):
                    self.assertEqual(module.public_url(url), '')

    def test_credential_query_keys_are_rejected_before_legacy_rewrites(self):
        for base in ('https://example.com/public', 'https://duals.nwcatech.org/teams',
                     'https://rankings.nwcatech.org/', '/teams.html'):
            for key in CREDENTIAL_KEYS:
                for value in ('synthetic-value', ''):
                    with self.subTest(base=base, key=key, value=value):
                        self.assertEqual(module.public_url(f'{base}?page=1&{key}={value}'), '')
            self.assertEqual(module.public_url(f'{base}?token'), '')

    def test_ordinary_public_urls_and_internal_rewrites_remain_approved(self):
        for url in ('https://example.com/public?page=2&search=schools#results',
                    'https://unitix.evenue.net/list/NWCA?event=duals',
                    'https://example.com/public?monkey=schools&author=Public+Writer'):
            with self.subTest(url=url):
                self.assertEqual(module.public_url(url), url)
        for view in module.INTERNAL_VIEWS:
            for url in (f'https://duals.nwcatech.org/{view}?year=2027',
                        f'/{view}.html?year=2027'):
                with self.subTest(url=url):
                    self.assertEqual(module.public_url(url), f'/duals?view={view}')
        self.assertEqual(module.public_url('https://duals.nwcatech.org/unknown?year=2027'), '/duals')
        self.assertEqual(module.public_url('https://rankings.nwcatech.org/?division=d1m'), '/rankings')

    def test_asset_credentials_are_rejected(self):
        for base in ('img/event-photo.jpg', 'https://logos.nwcatech.org/public-school.png'):
            for key in CREDENTIAL_KEYS:
                with self.subTest(base=base, key=key):
                    self.assertEqual(module.asset(f'{base}?v=1&{key}=synthetic-value'), '')
                    self.assertEqual(module.asset(f'{base}?{key}'), '')
        for host, path in (('logos.nwcatech.org', 'public-school.png'),
                           ('duals.nwcatech.org', 'img/event-photo.jpg')):
            for userinfo in ('sample-user', 'sample-user:synthetic-password', ':synthetic-password', ''):
                with self.subTest(host=host, userinfo=userinfo):
                    self.assertEqual(module.asset(f'https://{userinfo}@{host}/{path}'), '')

    def test_asset_traversal_is_rejected_before_logo_basename_rewrite(self):
        for path in ('img/../private.png', 'img/%2e%2e/private.png',
                     'img/%252e%252e/private.png', 'img/..%2fprivate.png',
                     'img/%2e%2e%2fprivate.png', 'img/..\\private.png',
                     'img/%2e%2e%5cprivate.png'):
            for prefix in ('', '/', 'https://logos.nwcatech.org/', 'https://duals.nwcatech.org/'):
                with self.subTest(prefix=prefix, path=path):
                    self.assertEqual(module.asset(prefix + path), '')

    def test_signature_asset_paths_are_rejected(self):
        for folder in ('sig', 'sigs', 'signature', 'signatures', 'SIGS', '%73ig', '%2573igs'):
            for path in (f'print/{folder}/synthetic-director.png',
                         f'img/print/{folder}/synthetic-director.png',
                         f'img/{folder}/synthetic-director.png'):
                for prefix in ('', '/', 'https://logos.nwcatech.org/', 'https://duals.nwcatech.org/'):
                    with self.subTest(prefix=prefix, path=path):
                        self.assertEqual(module.asset(prefix + path), '')
        for path in ('img/synthetic-signature.png', 'img/signature.png', 'img/signature-image.png'):
            with self.subTest(path=path):
                self.assertEqual(module.asset(path), '')

    def test_regular_school_logos_and_event_photos_remain_approved(self):
        cases = {
            'https://logos.nwcatech.org/public-school.png?v=1': 'logos/public-school.png',
            'https://logos.nwcatech.org/schools/public-school.png': 'logos/public-school.png',
            'img/event-photo.jpg': 'duals/img/event-photo.jpg',
            '/img/event-photo.jpg?v=1': 'duals/img/event-photo.jpg',
            'https://duals.nwcatech.org/img/event-photo.jpg': 'duals/img/event-photo.jpg',
            'img/sponsors/sigma-school.png': 'duals/img/sponsors/sigma-school.png',
        }
        for url, expected in cases.items():
            with self.subTest(url=url):
                self.assertEqual(module.asset(url), expected)

    def test_projection_drops_synthetic_credentials_and_signature_assets(self):
        raw = fixture()
        raw['site']['event']['storeUrl'] = 'https://example.com/store?token=DO_NOT_EXPORT'
        raw['site']['event']['watchAllUrl'] = 'https://sample-user:DO_NOT_EXPORT@duals.nwcatech.org/watch'
        raw['site']['divisions'][0]['photo'] = 'img/print/sigs/synthetic-director.png'
        raw['site']['divisions'][0]['opcUrl'] = 'https://rankings.nwcatech.org/?api-key=DO_NOT_EXPORT'
        raw['teams']['d1m'][0]['logo'] = 'https://logos.nwcatech.org/public-school.png?signature=DO_NOT_EXPORT'
        raw['site']['sponsors']['title'][0]['url'] = 'https://example.com/?access_token=DO_NOT_EXPORT'
        raw['photos']['photos'] = {'img/print/sig/synthetic-director.png': 'd1m'}
        catalog, archive = module.project(raw)
        self.assertNotIn('DO_NOT_EXPORT', json.dumps([catalog, archive]))
        self.assertEqual(catalog['event']['storeUrl'], '')
        self.assertEqual(catalog['event']['watchAllUrl'], '')
        self.assertEqual(catalog['divisions'][0]['photo'], '')
        self.assertEqual(catalog['divisions'][0]['opcUrl'], '')
        self.assertEqual(catalog['teams']['d1m'][0]['logo'], '')
        self.assertEqual(catalog['sponsors']['title'][0]['url'], '')
        self.assertEqual(catalog['photos'][0]['asset'], '')

    def test_invalid_url_inputs_fail_closed(self):
        for value in (None, '', 123, 'https://[invalid'):
            with self.subTest(value=value):
                self.assertEqual(module.public_url(value), '')
                self.assertEqual(module.asset(value), '')

    def test_export_opens_only_seven_literal_public_json_files_and_writes_only_own_folder(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            public = base / 'apps/duals/public/data'
            public.mkdir(parents=True)
            for name, value in fixture().items():
                (public / (name + '.json')).write_text(json.dumps(value))
            # No private data directory is present. The exporter must still work.
            output = base / 'project/data/nwca-public/duals'
            with patch.object(module, 'OUTPUT', output):
                module.export(base)
                first = {p.name: p.read_bytes() for p in output.iterdir()}
                module.export(base)
                self.assertEqual(first, {p.name: p.read_bytes() for p in output.iterdir()})
            self.assertEqual(set(first), {'catalog.json', 'bracket-archive.json'})
            self.assertNotIn('DO_NOT_EXPORT', b''.join(first.values()).decode())

    def test_committed_snapshot_matches_reproducible_public_projection(self):
        public = module.DEFAULT_SOURCE / 'apps/duals/public/data'
        names = ('site', 'teams', 'schedule', 'rankings-snapshot', 'history', 'bracket-archive', 'photos')
        raw = {n: json.loads((public / (n + '.json')).read_text()) for n in names}
        catalog, archive = module.project(raw)
        self.assertEqual(json.loads((ROOT / 'data/nwca-public/duals/catalog.json').read_text()), catalog)
        self.assertEqual(json.loads((ROOT / 'data/nwca-public/duals/bracket-archive.json').read_text()), archive)
        for filename, payload in (('catalog.json', catalog), ('bracket-archive.json', archive)):
            with self.subTest(filename=filename):
                expected = (json.dumps(payload, ensure_ascii=False, indent=2) + '\n').encode()
                self.assertEqual((ROOT / 'data/nwca-public/duals' / filename).read_bytes(), expected)
        self.assertEqual(sum(map(len, catalog['teams'].values())), 113)
        self.assertFalse(catalog['currentBrackets']['available'])
        self.assertNotIn('.nwcatech.org', json.dumps([catalog, archive]))


if __name__ == '__main__':
    unittest.main()
