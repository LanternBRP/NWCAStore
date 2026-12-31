#!/usr/bin/env python3
"""Verify the developer build in a clean local copy using only public media.

Usage: python3 -B tests/migration/portability_check.py --zip /path/to/nwca-public-tool-assets-2026-12-29.zip
No full private migration package, provider credential, network or Manus runtime
is used by this check. Installed dependencies are reused from the current clone.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--zip', required=True, help='The approved public-only media archive')
    args = parser.parse_args()
    archive = Path(args.zip).resolve(strict=True)
    target = Path(tempfile.mkdtemp(prefix='nwca-public-portability-'))
    for directory in ['client', 'server', 'shared', 'patches']:
        if (ROOT / directory).is_dir():
            shutil.copytree(ROOT / directory, target / directory, ignore=shutil.ignore_patterns('__pycache__', '.DS_Store', '.manus-logs'))
    shutil.copytree(ROOT / 'data/nwca-public', target / 'data/nwca-public')
    shutil.copytree(ROOT / 'assets/manus-storage', target / 'assets/manus-storage', ignore=shutil.ignore_patterns('public'))
    for filename in ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.json', 'vite.handoff.config.ts', 'vite.nwca-data.ts']:
        shutil.copy2(ROOT / filename, target / filename)
    for filename in ['migration/public-asset-manifest.json', 'migration/public-media-archive.json', 'scripts/prepare-public-assets.py']:
        destination = target / filename
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / filename, destination)
    (target / 'node_modules').symlink_to(ROOT / 'node_modules', target_is_directory=True)
    before = (ROOT / 'client/src/lib/migration-assets.json').read_bytes()
    print(f'Clean public-only build copy: {target}', flush=True)
    subprocess.run(['python3', '-B', 'scripts/prepare-public-assets.py', str(archive)], check=True, cwd=target)
    subprocess.run(['corepack', 'pnpm', 'run', 'check'], check=True, cwd=target)
    subprocess.run(['corepack', 'pnpm', 'run', 'build:handoff'], check=True, cwd=target)
    manifest = json.loads((target / 'migration/public-asset-manifest.json').read_text())
    for key, record in manifest.items():
        path = target / 'dist/public' / record['url'].lstrip('/')
        assert path.is_file(), key
        assert hashlib.sha256(path.read_bytes()).hexdigest() == record['sha256'], key
    snapshots = list((ROOT / 'data/nwca-public').rglob('*.json'))
    for source in snapshots:
        built = target / 'dist/public/nwca-data' / source.relative_to(ROOT / 'data/nwca-public')
        assert built.read_bytes() == source.read_bytes(), source
    assert (ROOT / 'client/src/lib/migration-assets.json').read_bytes() == before
    print(f'PASS: clean independent build contains {len(manifest)} verified public images and {len(snapshots)} byte-identical JSON snapshots; source map unchanged.', flush=True)


if __name__ == '__main__':
    main()
