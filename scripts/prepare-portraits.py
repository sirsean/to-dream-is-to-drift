"""Create web copies of original NFT artwork atomically; sources stay intact."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image, ImageOps
import json

root = Path(__file__).resolve().parents[1]
source = root.parent / 'viewer/dist'
registry = json.loads((source / 'trait-coverage.json').read_text())
out = root / '.local/portraits'
out.mkdir(parents=True, exist_ok=True)
def prepare(token):
    full = root.parent / f'assets/nft-reference/full/{token}.jpeg'
    cached = root / f'.local/artwork-cache/{token}.jpeg'
    local = registry.get('localOriginalImagePaths', {}).get(str(token))
    path = full if full.exists() else cached if cached.exists() else source / local if local else None
    if not path or not path.is_file():
        return 0
    pending = []
    for kind, size, quality in [('thumb', 320, 84), ('original', 1200, 92)]:
        target = out / f'{token}-{kind}.webp'
        valid = False
        if target.exists() and target.stat().st_mtime >= path.stat().st_mtime:
            try:
                with Image.open(target) as check:
                    check.verify()
                valid = True
            except Exception:
                pass
        if not valid:
            pending.append((target, size, quality))
    if pending:
        with Image.open(path) as original:
            original = ImageOps.exif_transpose(original).convert('RGB')
            for target, size, quality in pending:
                image = original.copy()
                image.thumbnail((size, size), Image.Resampling.LANCZOS)
                temporary = target.with_suffix('.webp.part')
                image.save(temporary, 'WEBP', quality=quality, method=2)
                temporary.replace(target)
    return 1

count = failures = done = 0
with ThreadPoolExecutor(max_workers=6) as pool:
    futures = {pool.submit(prepare, token): token for token in range(1, 3508)}
    for future in as_completed(futures):
        try:
            count += future.result()
        except Exception:
            failures += 1
        done += 1
        if done % 500 == 0:
            print(f'Portrait checks {done}/3507; available {count}; failures {failures}', flush=True)
print(f'Prepared {count} source portraits; {failures} source files need another pass', flush=True)
