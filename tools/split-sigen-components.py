"""Derive standalone EC, BAT and base GLBs from the user-provided Sigen model.

Preserve the original meshes, materials and embedded images. Prune unused binary
views, keep metres/+Y up/+Z front, and place each part on its own floor origin.
The original combined GLB is never modified.
"""
import copy
import hashlib
import itertools
import json
import struct
from pathlib import Path

root = Path(__file__).resolve().parents[1]
folder = root / 'assets' / 'nang-ke-chuyen' / 'models'
source_path = folder / 'sigenstor-neo' / 'sigenstor-neo.glb'
source = source_path.read_bytes()
json_size = struct.unpack_from('<I', source, 12)[0]
original = json.loads(source[20:20 + json_size])
assert struct.unpack_from('<I', source, 24 + json_size)[0] == 0x004E4942
binary = source[28 + json_size:]
assert not original.get('skins') and not original.get('animations')
source_hash = hashlib.sha256(source).hexdigest()
source_meta = json.loads((folder / 'sigenstor-neo' / 'metadata.json').read_text(encoding='utf-8'))
parts = [
    ('sigen-neo-ec', 'SigenStor_Neo_EC_360mm', 'inverter', 'Biến tần Sigen NEO', 'SigenStor Neo EC'),
    ('sigen-neo-bat', 'SigenStor_Neo_BAT_295mm', 'battery', 'Pin lưu trữ Sigen NEO', 'SigenStor Neo BAT'),
    ('sigen-neo-base', 'Base_50mm', 'base', 'Chân đế Sigen NEO', 'SigenStor Neo Base'),
]

identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
def multiply(a, b):
    return [sum(a[row + k * 4] * b[k + col * 4] for k in range(4)) for col in range(4) for row in range(4)]

def matrix(node):
    if 'matrix' in node:
        return node['matrix']
    # Source transforms use matrices; identity groups need no reconstruction.
    assert not any(k in node for k in ['translation', 'rotation', 'scale']), node.get('name')
    return identity

parents = {child: i for i, node in enumerate(original['nodes']) for child in node.get('children', [])}
def world(index):
    local = matrix(original['nodes'][index])
    return multiply(world(parents[index]), local) if index in parents else local

def descendants(index):
    result = {index}
    for child in original['nodes'][index].get('children', []):
        result |= descendants(child)
    return result

def bounds(indices):
    points = []
    for i in indices:
        node = original['nodes'][i]
        if 'mesh' not in node:
            continue
        m = world(i)
        for primitive in original['meshes'][node['mesh']]['primitives']:
            acc = original['accessors'][primitive['attributes']['POSITION']]
            for point in itertools.product(*zip(acc['min'], acc['max'])):
                points.append([sum(m[row + col * 4] * point[col] for col in range(3)) + m[row + 12] for row in range(3)])
    return [min(p[k] for p in points) for k in range(3)], [max(p[k] for p in points) for k in range(3)]

def selected(values, indices):
    ordered = sorted(indices)
    return [copy.deepcopy(values[i]) for i in ordered], {old: new for new, old in enumerate(ordered)}

def texture_slots(value):
    if isinstance(value, dict):
        for key, child in value.items():
            if key.endswith('Texture') and isinstance(child, dict) and 'index' in child:
                yield child
            else:
                yield from texture_slots(child)
    elif isinstance(value, list):
        for child in value:
            yield from texture_slots(child)

def write_new(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, str):
        data = data.encode('utf-8')
    if path.exists():
        assert path.read_bytes() == data, f'Refusing to replace changed asset: {path}'
    else:
        path.write_bytes(data)

records = []
for asset_id, group, kind, title, model in parts:
    group_index = next(i for i, n in enumerate(original['nodes']) if n.get('name') == group)
    geometry_nodes = descendants(group_index)
    minimum, maximum = bounds(geometry_nodes)
    include = set(geometry_nodes)
    for index in list(include):
        while index in parents:
            index = parents[index]
            include.add(index)
    doc = {'asset': {'version': '2.0', 'generator': 'Sigen component extraction from NKC GLB'}, 'scene': 0}
    nodes, node_map = selected(original['nodes'], include)
    for node in nodes:
        if 'children' in node:
            node['children'] = [node_map[i] for i in node['children'] if i in include]
        node.pop('extras', None)
    roots = [node_map[i] for i in include if i not in parents]
    nodes.append({'name': asset_id, 'children': roots, 'translation': [-(minimum[0] + maximum[0]) / 2, -minimum[1], -(minimum[2] + maximum[2]) / 2],
                  'extras': {'source_sha256': source_hash, 'source_group': group, 'units': 'metres', 'role': kind}})
    doc['nodes'], doc['scenes'] = nodes, [{'nodes': [len(nodes) - 1]}]
    meshes, mesh_map = selected(original['meshes'], {n['mesh'] for n in nodes if 'mesh' in n})
    for node in nodes:
        if 'mesh' in node:
            node['mesh'] = mesh_map[node['mesh']]
    primitives = [p for mesh in meshes for p in mesh['primitives']]
    assert all('targets' not in p for p in primitives)
    accessors, accessor_map = selected(original['accessors'], {i for p in primitives for i in list(p['attributes'].values()) + ([p['indices']] if 'indices' in p else [])})
    for p in primitives:
        p['attributes'] = {k: accessor_map[i] for k, i in p['attributes'].items()}
        if 'indices' in p:
            p['indices'] = accessor_map[p['indices']]
    materials, material_map = selected(original['materials'], {p['material'] for p in primitives if 'material' in p})
    for p in primitives:
        if 'material' in p:
            p['material'] = material_map[p['material']]
    slots = list(texture_slots(materials))
    textures, texture_map = selected(original.get('textures', []), {slot['index'] for slot in slots})
    for slot in slots:
        slot['index'] = texture_map[slot['index']]
    images, image_map = selected(original.get('images', []), {t['source'] for t in textures})
    samplers, sampler_map = selected(original.get('samplers', []), {t['sampler'] for t in textures if 'sampler' in t})
    for texture in textures:
        texture['source'] = image_map[texture['source']]
        if 'sampler' in texture:
            texture['sampler'] = sampler_map[texture['sampler']]
    assert all('sparse' not in a for a in accessors)
    views, view_map = selected(original['bufferViews'], {a['bufferView'] for a in accessors} | {i['bufferView'] for i in images})
    output_binary = bytearray()
    for view in views:
        while len(output_binary) % 4:
            output_binary.append(0)
        offset = view.get('byteOffset', 0)
        data = binary[offset:offset + view['byteLength']]
        assert len(data) == view['byteLength']
        view.update(buffer=0, byteOffset=len(output_binary))
        output_binary.extend(data)
    for entry in accessors + images:
        entry['bufferView'] = view_map[entry['bufferView']]
    doc.update(meshes=meshes, materials=materials, accessors=accessors, bufferViews=views, buffers=[{'byteLength': len(output_binary)}])
    if textures:
        doc.update(textures=textures, images=images, samplers=samplers)
    if any('KHR_materials_unlit' in m.get('extensions', {}) for m in materials):
        doc['extensionsUsed'] = ['KHR_materials_unlit']
    json_data = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    json_data += b' ' * (-len(json_data) % 4)
    output_binary.extend(b'\0' * (-len(output_binary) % 4))
    glb = struct.pack('<III', 0x46546C67, 2, 28 + len(json_data) + len(output_binary)) + struct.pack('<II', len(json_data), 0x4E4F534A) + json_data + struct.pack('<II', len(output_binary), 0x004E4942) + output_binary
    dimensions = [round((maximum[k] - minimum[k]) * 1000, 3) for k in range(3)]
    record = dict(id=asset_id, brand='Sigenergy', title=title, subtitle=model, model=model, kind=kind, dimensions_mm=dimensions,
                  dimension_label='Bao ngoài mô hình tách từ nhóm gốc', power_label='Chưa chọn công suất / dung lượng',
                  sources=copy.deepcopy(source_meta['sources']), source_asset_id='sigenstor-neo', source_group=group, source_sha256=source_hash,
                  sha256_glb=hashlib.sha256(glb).hexdigest(),
                  facts=[{'label': 'Thành phần', 'value': title + ' riêng, không gộp các phần khác', 'source': 'Nhóm GLB gốc ' + group},
                         {'label': 'Lắp theo cấu hình', 'value': 'Có thể chọn bộ biến tần + chân đế; pin là phần tùy chọn', 'source': 'Yêu cầu anh'}],
                  remember=['Công suất và dung lượng phải chọn theo đúng model lắp đặt.', 'Kích thước trên là bao ngoài mô hình; xem tài liệu đúng cấu hình trước khi thi công.'],
                  limits=['Tách nguyên hình học của mẫu Nắng Kể Chuyện, không phải CAD hãng.', 'Chi tiết nhỏ của mô hình gốc có ước lượng; không suy ra công suất/dung lượng từ hình.'])
    note = f'# {title}\n\nTách từ nhóm `{group}` của `sigenstor-neo.glb`. Giữ nguyên hình học, vật liệu và ảnh nhúng của thành phần; gốc dưới tâm, mét, +Y lên, +Z mặt trước.\n\nKích thước bao mô hình (mm): {" × ".join(map(str, dimensions))}. Đây là kích thước model tách, không thay cho tài liệu lắp đặt.\n\nCấu hình không pin gồm EC + chân đế. Cấu hình có pin thêm BAT giữa EC và đế. Chưa gán kW hoặc kWh.\n\nNguồn GLB SHA-256: `{source_hash}`.\n\n'
    note += '\n'.join(f'- {s["name"]}, PDF p{s["pages"]}, SHA-256 `{s["sha256"]}`.' for s in record['sources']) + '\n'
    write_new(folder / asset_id / f'{asset_id}.glb', glb)
    write_new(folder / asset_id / 'metadata.json', json.dumps(record, ensure_ascii=False, indent=2) + '\n')
    write_new(folder / asset_id / 'NOTE.md', note)
    records.append(record)

write_new(root / 'design-sigen-catalog.js', '// Derived from the local NKC Sigen asset by tools/split-sigen-components.py.\nexport const SIGEN_COMPONENTS = ' + json.dumps(records, ensure_ascii=False, indent=2) + ';\n')
manifest = {'source': 'models/sigenstor-neo/sigenstor-neo.glb', 'source_sha256': source_hash, 'parts': [{'id': r['id'], 'source_group': r['source_group'], 'dimensions_mm': r['dimensions_mm'], 'sha256_glb': r['sha256_glb']} for r in records]}
write_new(root / 'assets/nang-ke-chuyen/sigen-components-manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'parts': manifest['parts'], 'totalGlbBytes': sum((folder / r['id'] / (r['id'] + '.glb')).stat().st_size for r in records)}))
