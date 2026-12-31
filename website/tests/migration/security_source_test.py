#!/usr/bin/env python3
"""Scan current repository source without printing any matched credential value."""
from pathlib import Path
import re
import subprocess
import unittest

REPO = Path(__file__).resolve().parents[3]
PATTERNS = [
    re.compile(r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----'),
    re.compile(r'\b(?:sk_live_|sk_test_|ghp_|gho_|ghu_|github_pat_|xoxb-)[A-Za-z0-9_-]{20,}'),
    re.compile(r'\bAKIA[A-Z0-9]{16}\b'),
    re.compile(r'Bearer [A-Za-z0-9._~-]{24,}'),
    re.compile(r'''(?i)(?:api[_-]?key|password|client[_-]?secret|access[_-]?token)\s*[:=]\s*["'`][A-Za-z0-9_./+~-]{24,}["'`]'''),
]


class SourceSecurity(unittest.TestCase):
    def test_current_source_has_no_embedded_credentials(self):
        names = subprocess.check_output(['git', 'ls-files', '--cached', '--others', '--exclude-standard'], cwd=REPO, text=True).splitlines()
        hits = []
        for name in sorted(set(names)):
            path = REPO / name
            if not path.is_file() or path.suffix.lower() not in {'.ts', '.tsx', '.js', '.jsx', '.json', '.py', '.md', '.yml', '.yaml', '.html', '.txt'}:
                continue
            text = path.read_text(errors='replace')
            if any(pattern.search(text) for pattern in PATTERNS):
                hits.append(name)
        self.assertEqual(hits, [], 'Credential-like literal in paths only; values intentionally not printed')

    def test_staged_source_has_no_embedded_credentials(self):
        names = subprocess.check_output(['git', 'ls-files', '--cached'], cwd=REPO, text=True).splitlines()
        hits = []
        for name in names:
            if Path(name).suffix.lower() not in {'.ts', '.tsx', '.js', '.jsx', '.json', '.py', '.md', '.yml', '.yaml', '.html', '.txt'}:
                continue
            text = subprocess.check_output(['git', 'show', ':' + name], cwd=REPO).decode(errors='replace')
            if any(pattern.search(text) for pattern in PATTERNS):
                hits.append(name)
        self.assertEqual(hits, [], 'Credential-like staged literal in paths only; values intentionally not printed')

    def test_no_new_private_intake_or_local_env_files(self):
        names = subprocess.check_output(['git', 'diff', '--cached', '--name-only', 'origin/main'], cwd=REPO, text=True).splitlines()
        for name in names:
            path = Path(name)
            self.assertNotIn(path.suffix.lower(), {'.sql', '.sqlite', '.sqlite3', '.db', '.zip', '.pyc'}, name)
            self.assertFalse(path.name.startswith('.env') and path.name != '.env.example', name)
            self.assertFalse(any(part in {'private-migration', 'nwca-migration-package', 'local-only'} for part in path.parts), name)

    def test_browser_printful_requests_are_same_origin_without_authorization(self):
        for filename in ['Home.tsx', 'Shop.tsx']:
            text = (REPO / 'website/client/src/pages' / filename).read_text()
            self.assertNotIn('api.printful.com', text, filename)
            self.assertNotIn('Authorization:', text, filename)
            self.assertIn('/api/printful/store/products', text, filename)


if __name__ == '__main__':
    unittest.main()
