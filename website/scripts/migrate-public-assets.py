#!/usr/bin/env python3
"""Upload only allowlisted public media; never uploads databases, admin, or private records."""
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import argparse
import hashlib
import json
import re
import subprocess
import threading

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = Path('/home/ubuntu/nwca-migration-review/nwca-migration-package')
MANIFEST = ROOT / 'migration/public-asset-manifest.json'
CLIENT = ROOT / 'client/src/lib/migration-assets.json'
IMAGE_EXTENSIONS = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE)
    parser.add_argument('--workers', type=int, default=8)
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    manifest = {key: record for key, record in manifest.items() if Path(key).suffix.lower() in IMAGE_EXTENSIONS and not any(part.lower() in {'sig', 'sigs', 'signature', 'signatures'} for part in Path(key).parts)}
    assets = []
    for path in sorted((args.source / 'files/r2-nwca-school-logos').rglob('*')):
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS:
            assets.append(('logos/' + path.relative_to(args.source / 'files/r2-nwca-school-logos').as_posix(), path))
    event_root = args.source / 'apps/duals/public'
    for path in sorted((event_root / 'img').rglob('*')):
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS and not any(part.lower() in {'sig', 'sigs', 'signature', 'signatures'} for part in path.relative_to(event_root).parts):
            assets.append(('duals/' + path.relative_to(event_root).as_posix(), path))
    lock = threading.Lock()
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    CLIENT.parent.mkdir(parents=True, exist_ok=True)

    def persist():
        temporary = MANIFEST.with_suffix('.tmp')
        temporary.write_text(json.dumps(manifest, indent=2, sort_keys=True) + '\n')
        temporary.replace(MANIFEST)
        CLIENT.write_text(json.dumps({key: row['url'] for key, row in sorted(manifest.items())}, indent=2) + '\n')

    def upload(entry):
        key, path = entry
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        with lock:
            if key in manifest and manifest[key]['sha256'] == digest:
                return key, 'retained'
        result = subprocess.run(['manus-upload-file', '--webdev', str(path)], cwd=ROOT, text=True, capture_output=True, timeout=180)
        match = re.search(r'^Storage Path:\s*(/manus-storage/public/\S+)\s*$', result.stdout, re.MULTILINE)
        if result.returncode or not match:
            raise RuntimeError(f'Upload failed for {key}: {result.stderr[-200:]}')
        with lock:
            manifest[key] = {'url': match.group(1), 'sha256': digest, 'bytes': path.stat().st_size, 'source': path.relative_to(args.source).as_posix()}
            persist()
        return key, 'uploaded'

    errors = []
    print(f'Public media candidates: {len(assets)}; retained mappings: {len(manifest)}', flush=True)
    with ThreadPoolExecutor(max_workers=max(1, min(args.workers, 12))) as pool:
        futures = {pool.submit(upload, entry): entry[0] for entry in assets}
        for index, future in enumerate(as_completed(futures), 1):
            try:
                key, status = future.result()
                if index % 40 == 0 or index == len(assets):
                    print(f'Public media {index}/{len(assets)}; latest {status}: {key}', flush=True)
            except Exception as error:
                errors.append(str(error))
                print(str(error), flush=True)
    with lock:
        persist()
    print(f'Complete: {len(manifest)} mapped public assets; {len(errors)} failures', flush=True)
    if errors:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
