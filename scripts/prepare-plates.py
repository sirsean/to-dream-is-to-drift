"""Resize reviewed model views and generated pilots for web delivery."""
from pathlib import Path
from PIL import Image
import json

root = Path(__file__).resolve().parents[1]
items = json.loads((root.parent / 'viewer/dist/collection.json').read_text())
out = root / '.local/plates'
out.mkdir(parents=True, exist_ok=True)
manifest = {}
for item in items:
    if item.get('views'):
        continue
    directory = root.parent / 'assets' / item['id']
    if not directory.is_dir():
        continue
    views = []
    for label in ['front', 'side', 'back', 'three-quarter']:
        source = directory / f"refined-{item.get('version', 'v3')}-{label}.png"
        if not source.exists():
            candidates = sorted(directory.glob(f'refined-v*-{label}.png'), key=lambda p: p.stat().st_mtime, reverse=True)
            source = candidates[0] if candidates else None
        if not source:
            continue
        target = out / (item['id'].replace('/', '--') + '-' + label + '.webp')
        if not target.exists() or target.stat().st_mtime < source.stat().st_mtime:
            with Image.open(source) as image:
                image.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
                image.save(target, 'WEBP', quality=92, method=4)
        views.append({'label': label.replace('-', ' '), 'absolute': str(target), 'source': str(source.relative_to(root.parent)), 'kind': 'model-render'})
    if views:
        manifest[item['id']] = views
(root / '.local/plates.json').write_text(json.dumps(manifest))
pilots_path = root / 'review/schematic-pilots.json'
pilots = json.loads(pilots_path.read_text()) if pilots_path.exists() else {}
web_pilots = {}
for item_id, entry in pilots.items():
    if entry.get('status') != 'generated-reviewed' or not entry.get('url'):
        continue
    source = root / 'public' / entry['url'].lstrip('/')
    target = source.with_suffix('.webp')
    with Image.open(source) as image:
        image.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
        image.save(target, 'WEBP', quality=94, method=5)
    web_pilots[item_id] = '/schematics/' + target.name
(root / '.local/schematic-pilots-web.json').write_text(json.dumps(web_pilots))
print(f'Prepared model plates for {len(manifest)} additional items and {len(web_pilots)} generated plates', flush=True)

thumbs = root / '.local/equipment-thumbs'
thumbs.mkdir(parents=True, exist_ok=True)
for item in items:
    source = root.parent / 'viewer/dist' / item['original']
    target = thumbs / (item['id'].replace('/', '--') + '.webp')
    if target.exists() and target.stat().st_mtime >= source.stat().st_mtime:
        continue
    with Image.open(source) as image:
        image.thumbnail((600, 600), Image.Resampling.LANCZOS)
        image.save(target, 'WEBP', quality=91, method=4)
print(f'Prepared {len(items)} original-art equipment thumbnails', flush=True)
