#!/usr/bin/env python3
"""Prepare only approved public media for the independent developer build.

python3 scripts/prepare-public-assets.py /path/to/nwca-public-tool-assets-2026-12-29.zip
python3 scripts/prepare-public-assets.py --check

No API credentials or network are required. Obtain the public-only archive from
this PR's handoff. Do not use the full private migration package here.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]


def approved_manifest():
    manifest = json.loads((ROOT / 'migration/public-asset-manifest.json').read_text())
    for key, record in manifest.items():
        relative = PurePosixPath(key)
        destination = PurePosixPath(record['url'])
        if relative.is_absolute() or '..' in relative.parts or '..' in destination.parts:
            raise ValueError('Unsafe public-media path')
        if not key.startswith(('logos/', 'duals/img/')) or any(part.lower() in {'sig', 'sigs', 'signature', 'signatures'} for part in relative.parts):
            raise ValueError('Not an approved public asset: ' + key)
        if not record['url'].startswith('/manus-storage/public/') or len(destination.parts) != 4:
            raise ValueError('Unexpected public-media destination')
        if relative.suffix.lower() not in {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'}:
            raise ValueError('Unsupported public-media file')
    return manifest


def destination(record):
    return ROOT / 'assets/manus-storage' / record['url'].removeprefix('/manus-storage/')


def check(manifest):
    missing = []
    for key, record in manifest.items():
        path = destination(record)
        if not path.is_file():
            missing.append(key)
            continue
        data = path.read_bytes()
        if len(data) != record['bytes'] or hashlib.sha256(data).hexdigest() != record['sha256']:
            raise ValueError('Public-media checksum mismatch: ' + key)
    if missing:
        raise ValueError(f'{len(missing)} approved media files are missing. Run pnpm run assets:prepare /path/to/nwca-public-tool-assets-2026-12-29.zip first; see migration/README.md.')
    expected = {destination(record) for record in manifest.values()}
    actual = {path for path in (ROOT / 'assets/manus-storage/public').rglob('*') if path.is_file()}
    if actual != expected:
        raise ValueError('Unexpected files in the reserved public-tool media directory; remove unapproved or stale media before building.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', nargs='?')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    manifest = approved_manifest()
    if args.archive:
        metadata = json.loads((ROOT / 'migration/public-media-archive.json').read_text())
        archive_path = Path(args.archive)
        if hashlib.sha256(archive_path.read_bytes()).hexdigest() != metadata['sha256']:
            raise ValueError('Not the approved public-only media archive')
        with ZipFile(archive_path) as archive:
            entries = archive.infolist()
            if len(entries) != len(manifest) or {entry.filename for entry in entries} != set(manifest):
                raise ValueError('Archive has unexpected, missing or duplicate entries')
            # Validate everything before writing a single file. Never extractall.
            for key, record in manifest.items():
                entry = archive.getinfo(key)
                if entry.file_size != record['bytes'] or entry.file_size > 30 * 1024 * 1024:
                    raise ValueError('Unexpected public-media size: ' + key)
                data = archive.read(key)
                if hashlib.sha256(data).hexdigest() != record['sha256']:
                    raise ValueError('Public-media checksum mismatch: ' + key)
            for key, record in manifest.items():
                path = destination(record)
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(archive.read(key))
    elif not args.check:
        parser.error('Provide the public-only ZIP path or --check.')
    check(manifest)
    print(f'Checked {len(manifest)} public media files. Independent builds serve them locally; no private exports or credentials were imported.')


if __name__ == '__main__':
    main()
