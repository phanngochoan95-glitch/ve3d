"""Import the user-requested LD160 asset without changing the five earlier models."""
import argparse
import hashlib
import json
import re
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--source', type=Path, required=True, help='NKC thu-vien-thiet-bi folder')
args = parser.parse_args()
repo = Path(__file__).resolve().parents[1]
source = args.source / 'models' / 'solax-ld160'
target = repo / 'assets/nang-ke-chuyen'
raw = (source / 'metadata.json').read_bytes()
metadata = json.loads(raw)
sha = lambda b: hashlib.sha256(b).hexdigest()
assert metadata['id'] == 'solax-ld160'
assert sha((source / 'solax-ld160.glb').read_bytes()) == metadata['sha256_glb']
files = []

def write(path, data):
    if isinstance(data, str):
        data = data.encode('utf-8')
    if path.exists():
        assert path.read_bytes() == data, f'Refusing to replace a different file: {path}'
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return {'path': path.relative_to(target).as_posix(), 'bytes': len(data), 'sha256': sha(data)}

for name in ['solax-ld160.glb', 'preview.png', 'front.png', 'back.png', 'bottom.png', 'top.png']:
    files.append(write(target / 'models/solax-ld160' / name, (source / name).read_bytes()))
for reference in metadata['sources']:
    reference.pop('path', None)
metadata.pop('reference_image', None)
metadata['import_provenance'] = {'project': 'Nắng Kể Chuyện', 'source_metadata_sha256': sha(raw)}
files.append(write(target / 'models/solax-ld160/metadata.json', json.dumps(metadata, ensure_ascii=False, indent=2) + '\n'))
note = re.sub(r'^\s*- Đường dẫn:.*\n?', '', (source / 'NOTE.md').read_text(encoding='utf-8'), flags=re.MULTILINE)
files.append(write(target / 'models/solax-ld160/NOTE.md', note))
record = {k: metadata[k] for k in ['id', 'brand', 'title', 'subtitle', 'dimensions_mm', 'dimension_label', 'power_label', 'facts', 'remember', 'limits', 'sources', 'sha256_glb', 'validation']}
record.update(kind='battery', model='TSYS-LD160 / TB-LD160', nominalCapacityKwh=16, usableDcKwh=15.2, floorStanding=True,
              capacityNote='16 kWh danh định; tỷ lệ pin dùng được trong Năng lượng / kinh tế áp dụng riêng. 15,2 kWh DC theo điều kiện 95% DOD, không phải điện AC đảm bảo.')
catalog = '// Imported LD160 from the user-owned NKC library; see assets/nang-ke-chuyen/ld160-manifest.json.\nexport const LD160_CATALOG = ' + json.dumps([record], ensure_ascii=False, indent=2) + ';\n'
catalog_path = repo / 'design-ld160-catalog.js'
if catalog_path.exists():
    assert catalog_path.read_text(encoding='utf-8') == catalog, 'Existing LD160 catalog differs'
else:
    catalog_path.write_text(catalog, encoding='utf-8', newline='\n')
write(target / 'ld160-manifest.json', json.dumps({'version': 1, 'sourceProject': 'Nắng Kể Chuyện', 'asset': 'solax-ld160', 'files': files}, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'asset': record['id'], 'files': len(files), 'bytes': sum(f['bytes'] for f in files), 'sha256_glb': record['sha256_glb']}))
