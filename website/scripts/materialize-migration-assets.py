#!/usr/bin/env python3
"""Extract only manifest-approved public assets for a non-Manus build.

Usage: python3 scripts/materialize-migration-assets.py /path/to/nwca-migration-package.zip
Files go under assets/nwca-migration (outside client source/public and ignored by Git).
The runtime map switches to same-origin /nwca-assets paths. No private data is extracted.
"""
from pathlib import Path, PurePosixPath
from zipfile import ZipFile
import hashlib
import json
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    if len(sys.argv) != 2:
        raise SystemExit('Provide the migration ZIP path.')
    manifest = json.loads((ROOT / 'migration/public-asset-manifest.json').read_text())
    output = ROOT / 'assets/nwca-migration'
    runtime = {}
    with ZipFile(sys.argv[1]) as archive:
        for key, record in manifest.items():
            relative = PurePosixPath(key)
            source = PurePosixPath(record['source'])
            if relative.is_absolute() or source.is_absolute() or '..' in relative.parts or '..' in source.parts:
                raise ValueError('Invalid manifest path')
            if not key.startswith(('logos/', 'duals/img/')) or any(part.lower() in {'sig', 'sigs', 'signature', 'signatures'} for part in relative.parts) or relative.suffix.lower() not in {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'}:
                raise ValueError('Not an allowlisted public asset: ' + key)
            data = archive.read('nwca-migration-package/' + source.as_posix())
            if hashlib.sha256(data).hexdigest() != record['sha256']:
                raise ValueError('Asset checksum mismatch: ' + key)
            path = output / key
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            runtime[key] = '/nwca-assets/' + key
    (ROOT / 'client/src/lib/migration-assets.json').write_text(json.dumps(runtime, indent=2, sort_keys=True) + '\n')
    print(f'Materialized {len(runtime)} checked public files. Build with pnpm run build; no private export data was extracted.')


if __name__ == '__main__':
    main()
