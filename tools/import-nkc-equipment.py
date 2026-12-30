"""Copy the five approved local NKC assets; keep provenance without machine paths.

Run with --source <thu-vien-thiet-bi>. Existing differing files are never replaced.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--source', required=True, type=Path)
args = parser.parse_args()
repo = Path(__file__).resolve().parents[1]
target = repo / 'assets' / 'nang-ke-chuyen'
ids = ['solax-x1-hyb-lv', 'solax-x3-neo-lv', 'sigenstor-neo', 'longi-620', 'longi-650']
panels = {
    'longi-620': dict(model='LR8-66HGD-620M', watt_wp=620, voc_v=48.78, vmp_v=40.91),
    'longi-650': dict(model='LR8-66HVD-650M', watt_wp=650, voc_v=49.72, vmp_v=40.98),
}
def sha(data):
    return hashlib.sha256(data).hexdigest()

def write(relative, data):
    path = target / relative
    if isinstance(data, str):
        data = data.encode('utf-8')
    if path.exists():
        if path.read_bytes() != data:
            raise RuntimeError(f'Refusing to replace a different file: {path}')
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return {'path': relative.as_posix(), 'bytes': len(data), 'sha256': sha(data)}

manifest, records = [], []
for asset_id in ids:
    folder = args.source / 'models' / asset_id
    metadata_raw = (folder / 'metadata.json').read_bytes()
    metadata = json.loads(metadata_raw)
    glb = (folder / f'{asset_id}.glb').read_bytes()
    assert sha(glb) == metadata['sha256_glb'], f'GLB source changed: {asset_id}'
    for name in [f'{asset_id}.glb', 'preview.png', 'front.png', 'back.png', 'bottom.png']:
        manifest.append(write(Path('models') / asset_id / name, (folder / name).read_bytes()))
    for source in metadata['sources']:
        source.pop('path', None)
    metadata.pop('reference_image', None)
    metadata['import_provenance'] = {'project': 'Nắng Kể Chuyện', 'source_metadata_sha256': sha(metadata_raw)}
    manifest.append(write(Path('models') / asset_id / 'metadata.json', json.dumps(metadata, ensure_ascii=False, indent=2) + '\n'))
    note = (folder / 'NOTE.md').read_text(encoding='utf-8')
    note = re.sub(r'^\s*- Đường dẫn:.*\n?', '', note, flags=re.MULTILINE)
    manifest.append(write(Path('models') / asset_id / 'NOTE.md', note))
    record = {k: metadata[k] for k in ['id', 'brand', 'title', 'subtitle', 'dimensions_mm', 'dimension_label', 'power_label', 'facts', 'remember', 'limits', 'sources', 'sha256_glb', 'validation']}
    record['kind'] = 'panel' if asset_id in panels else 'all-in-one' if asset_id == 'sigenstor-neo' else 'inverter'
    record['model'] = panels[asset_id]['model'] if asset_id in panels else 'SigenStor Neo · EC + BAT + đế' if asset_id == 'sigenstor-neo' else metadata['subtitle']
    if asset_id in panels:
        record['panelSpec'] = dict(brand='LONGi', **panels[asset_id], length_mm=2382, width_mm=1134, bifacial=True)
    records.append(record)

catalog = '// Imported from the user-owned Nắng Kể Chuyện library. See assets/nang-ke-chuyen/manifest.json.\n'
catalog += 'export const EQUIPMENT_CATALOG = ' + json.dumps(records, ensure_ascii=False, indent=2) + ';\n'
catalog_path = repo / 'design-equipment-catalog.js'
if catalog_path.exists() and catalog_path.read_text(encoding='utf-8') != catalog:
    raise RuntimeError('Catalog already exists with different content.')
catalog_path.write_text(catalog, encoding='utf-8', newline='\n')
write(Path('manifest.json'), json.dumps({'version': 1, 'sourceProject': 'Nắng Kể Chuyện', 'sourceFolder': '04_Cong-cu-3D/thu-vien-thiet-bi', 'assets': ids, 'files': manifest}, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'models': len(records), 'files': len(manifest) + 1, 'bytes': sum(f['bytes'] for f in manifest), 'target': str(target)}))
