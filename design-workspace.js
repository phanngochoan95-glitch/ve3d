/**
 * Design workspace UI. This module owns presentation and editable drafts only.
 * Scene mutations, validation, history, persistence and exports belong to onAction.
 * Load design-workspace.css alongside this module.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const TOOL_DEFINITIONS = [
  ['select', 'V', 'Chọn', 'Chọn đối tượng, giữ nguyên bố trí', '↖'],
  ['move', 'G', 'Dời', 'Di chuyển đối tượng đang chọn', '✥'],
  ['add', 'D', 'Thêm', 'Thêm hoặc khôi phục tấm tại vị trí trên mái', '＋'],
  ['erase', 'E', 'Tẩy', 'Bỏ tấm tại vị trí được chọn', '−'],
  ['measure', 'M', 'Đo', 'Đo hình chiếu và chiều dài trên mặt mái', '⌁'],
];
const ROOF_OPTIONS = [
  ['ton', 'Mái tôn'], ['ngoi', 'Mái ngói'], ['nhat', 'Mái Nhật'],
  ['bang', 'Mái bằng'], ['hai_doc_bang', 'Hai dốc và dải bằng'],
];
const OBSTACLE_OPTIONS = [
  ['box', 'Khối hộp / tum'], ['cylinder', 'Bồn trụ'], ['hole', 'Lỗ mở mái'],
  ['exclusion', 'Vùng chừa trống'], ['tree', 'Cây'], ['building', 'Nhà lân cận'],
];
let workspaceCount = 0;
let objectCount = 0;

function finite(value, label = 'Giá trị') {
  if (value == null || typeof value === 'string' && value.trim() === '' || !Number.isFinite(Number(value))) {
    throw new Error(`${label}: nhập số hữu hạn.`);
  }
  return Number(value);
}
function copy(value) { return JSON.parse(JSON.stringify(value)); }
function newId(prefix) {
  objectCount += 1;
  return `${prefix}-${Date.now().toString(36)}-${objectCount.toString(36)}`;
}
function format(value, digits = 2) {
  return value != null && Number.isFinite(Number(value))
    ? Number(value).toLocaleString('vi-VN', { maximumFractionDigits: digits }) : '—';
}
function messageOf(value) {
  if (typeof value === 'string') return value;
  return value?.message || value?.label || value?.status || '';
}

/** Centered, editable starter shapes; these are not measured site geometry. */
export function footprintPreset(kind, width, length) {
  const w = finite(width, 'Chiều rộng'), l = finite(length, 'Chiều dài');
  if (w <= 0 || l <= 0) throw new Error('Kích thước nhà phải lớn hơn 0.');
  const x0 = -w / 2, x1 = w / 2, z0 = -l / 2, z1 = l / 2;
  const shapes = {
    rectangle: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]],
    l: [[x0, z0], [x1, z0], [x1, 0], [0, 0], [0, z1], [x0, z1]],
    t: [[x0, z0], [x1, z0], [x1, -l / 6], [w / 6, -l / 6],
      [w / 6, z1], [-w / 6, z1], [-w / 6, -l / 6], [x0, -l / 6]],
    trapezoid: [[-w * .325, z0], [w * .325, z0], [x1, z1], [x0, z1]],
  };
  if (!shapes[kind]) throw new Error('Mẫu mặt bằng không được hỗ trợ.');
  return shapes[kind].map(([x, z]) => ({ x, z }));
}

/** Includes reflex interior angles, independently of polygon winding. */
export function polygonDetails(points) {
  const pts = points.map(p => ({ x: Number(p.x), z: Number(p.z) }));
  if (pts.length < 3 || points.some(p => p.x == null || p.z == null || String(p.x).trim() === '' || String(p.z).trim() === '')
      || pts.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.z))) {
    return { area: null, perimeter: null, edges: [], angles: [] };
  }
  const twiceArea = pts.reduce((sum, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return sum + p.x * q.z - q.x * p.z;
  }, 0);
  const orientation = Math.sign(twiceArea) || 1;
  const edges = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return Math.hypot(q.x - p.x, q.z - p.z);
  });
  const angles = pts.map((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
    const ux = p.x - a.x, uz = p.z - a.z, vx = b.x - p.x, vz = b.z - p.z;
    if (Math.hypot(ux, uz) < 1e-9 || Math.hypot(vx, vz) < 1e-9) return null;
    const turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz) * 180 / Math.PI;
    return 180 - orientation * turn;
  });
  return { area: Math.abs(twiceArea) / 2, perimeter: edges.reduce((a, b) => a + b, 0), edges, angles };
}

export function validateWorkspacePolygon(points) {
  if (!Array.isArray(points) || points.length < 3) return 'Cần ít nhất 3 đỉnh.';
  if (points.length > 64) return 'Mỗi đường bao dùng tối đa 64 đỉnh.';
  const pts = points.map(p => ({ x: Number(p.x), z: Number(p.z) }));
  if (points.some(p => p.x == null || p.z == null || String(p.x).trim() === '' || String(p.z).trim() === '')
      || pts.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.z))) {
    return 'Nhập đủ tọa độ X/Z hữu hạn cho từng đỉnh.';
  }
  const details = polygonDetails(pts);
  if (details.edges.some(edge => edge < 1e-7)) return 'Hai đỉnh liền nhau không được trùng nhau.';
  if (details.area < 1e-7) return 'Đường bao phải có diện tích lớn hơn 0.';
  const cross = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  const on = (a, b, c) => Math.abs(cross(a, b, c)) < 1e-8
    && c.x >= Math.min(a.x, b.x) - 1e-8 && c.x <= Math.max(a.x, b.x) + 1e-8
    && c.z >= Math.min(a.z, b.z) - 1e-8 && c.z <= Math.max(a.z, b.z) + 1e-8;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    for (let j = i + 1; j < pts.length; j += 1) {
      if (j === i + 1 || (i === 0 && j === pts.length - 1)) continue;
      const c = pts[j], d = pts[(j + 1) % pts.length];
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
          || on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b)) {
        return 'Đường bao tự cắt hoặc chạm cạnh khác. Chỉnh lại các đỉnh.';
      }
    }
  }
  return '';
}

/**
 * @param {{host:HTMLElement,canvasWrap:HTMLElement,getSnapshot:Function,
 *   onAction:Function,readOnly?:boolean}} options
 * Actions are documented at the call sites; no scene/storage writes occur here.
 */
export function mountDesignWorkspace({ host, canvasWrap, getSnapshot, onAction, readOnly = false, isInteractionBlocked=()=>false }) {
  if (!host?.ownerDocument || !canvasWrap || typeof getSnapshot !== 'function' || typeof onAction !== 'function') {
    throw new TypeError('Workspace cần host, canvasWrap, getSnapshot và onAction.');
  }
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const suffix = workspaceCount++ ? `-${workspaceCount}` : '';
  const id = key => `dw-${key}${suffix}`;
  const listeners = [];
  const drafts = new Map();
  const selections = { zone: '', obstacle: '', member: '', circuit: '' };
  let tab = 'geometry', latest = getSnapshot() || {}, disposed = false, contentKey = '', busy = 0, lastSelectionKey = '';
  let commandNotice = '';

  function node(tag, cls = '', text = null) {
    const result = doc.createElement(tag);
    if (cls) result.className = cls;
    if (text != null) result.textContent = String(text);
    return result;
  }
  function listen(target, name, callback, options) {
    target.addEventListener(name, callback, options);
    listeners.push(() => target.removeEventListener(name, callback, options));
  }
  function button(text, callback, options = {}) {
    const result = node('button', `dw-button${options.primary ? ' dw-primary' : ''}${options.danger ? ' dw-danger' : ''}`, text);
    result.type = 'button';
    if (options.id) result.id = id(options.id);
    if (options.title) result.title = options.title;
    result.disabled = Boolean(options.disabled || (readOnly && !options.allowReadOnly));
    if (callback) result.addEventListener('click', callback);
    return result;
  }
  function note(text, cls = '') { return node('p', `dw-note ${cls}`, text); }
  function heading(parent, title, help) {
    const block = node('div', 'dw-section-heading');
    block.append(node('h3', '', title));
    if (help) block.append(note(help));
    parent.append(block);
  }
  function draft(scope) {
    if (!drafts.has(scope)) drafts.set(scope, {});
    return drafts.get(scope);
  }
  function showNotice(message, error = false) {
    commandNotice = message || '';
    status.textContent = commandNotice;
    status.classList.toggle('dw-error', error);
    status.hidden = !message;
  }
  async function dispatch(action, scope) {
    if (disposed) return false;
    if (readOnly && !['tool', 'export-svg', 'print-a3', 'project-export'].includes(action.type)) return false;
    busy += 1;
    root.setAttribute('aria-busy', 'true');
    try {
      const result = await onAction(action);
      if (result === false || result?.ok === false) throw new Error(result?.message || result?.error || 'Chưa áp dụng được thay đổi.');
      if (scope) drafts.delete(scope);
      latest = getSnapshot() || latest;
      showNotice(result?.message || (scope ? 'Đã áp dụng. Các đầu ra dùng dữ liệu bản vẽ hiện tại.' : ''));
      render(latest, Boolean(scope));
      return true;
    } catch (error) {
      // A rejected project/tool selection must return to the actual model.
      // Per-form drafts remain in the draft map, so numeric edits are kept.
      latest = getSnapshot() || latest;
      render(latest, true);
      showNotice(error?.message || 'Chưa thực hiện được thao tác.', true);
      return false;
    } finally {
      busy -= 1;
      root.setAttribute('aria-busy', String(busy > 0));
    }
  }
  function safeRun(fn) {
    try { return fn(); } catch (error) { showNotice(error.message, true); return false; }
  }
  function form(parent, scope, submit, applyLabel = 'Áp dụng') {
    const result = node('form', 'dw-form');
    result.dataset.scope = scope;
    result.dwFields = new Map();
    result.id = id(scope);
    result.addEventListener('submit', event => {
      event.preventDefault();
      if (!readOnly && result.reportValidity()) safeRun(() => submit(result));
    });
    parent.append(result);
    result.dwApply = () => {
      const apply = node('button', 'dw-button dw-primary', applyLabel);
      apply.type = 'submit';
      apply.id = id(`${scope}-apply`);
      apply.disabled = readOnly;
      result.append(apply);
      return apply;
    };
    return result;
  }
  function field(parentForm, label, key, value, options = {}) {
    const scope = parentForm.dataset.scope;
    const stored = drafts.get(scope);
    const initial = stored && Object.hasOwn(stored, key) ? stored[key] : value;
    const wrapper = node('label', `dw-field${options.wide ? ' dw-wide' : ''}`);
    const caption = node('span', '', label);
    let input;
    if (options.options) {
      input = node('select');
      if (options.multiple) { input.multiple = true; input.size = Math.min(8, Math.max(3, options.options.length)); }
      for (const [val, text] of options.options) {
        const option = node('option', '', text);
        option.value = String(val);
        option.selected = options.multiple ? (initial || []).map(String).includes(String(val)) : String(initial ?? '') === String(val);
        input.append(option);
      }
      // Keep saved values visible when a newer model has options this UI does
      // not know yet; applying another field must not silently replace them.
      const previous = options.multiple ? (initial || []).map(String) : initial == null || initial === '' ? [] : [String(initial)];
      for (const val of previous) {
        if (options.options.some(([known]) => String(known) === val)) continue;
        const option = node('option', '', `${val} · giá trị đã lưu`);
        option.value = val; option.selected = true; input.append(option);
      }
    } else {
      input = node(options.type === 'textarea' ? 'textarea' : 'input');
      if (options.type !== 'textarea') input.type = options.type || 'number';
      if (input.type === 'checkbox') input.checked = Boolean(initial);
      else input.value = initial ?? '';
      if (input.type === 'number') {
        input.step = options.step ?? 'any';
        input.inputMode = 'decimal';
      }
      if (options.min != null) input.min = options.min;
      if (options.max != null) input.max = options.max;
      if (options.rows) input.rows = options.rows;
    }
    input.id = id(`${scope}-${key}`);
    input.name = key;
    input.dataset.field = key;
    input.disabled = Boolean(readOnly || options.disabled);
    if (options.required !== false && input.type !== 'checkbox') input.required = true;
    if (options.placeholder) input.placeholder = options.placeholder;
    if (options.type === 'checkbox') wrapper.classList.add('dw-check-field');
    wrapper.append(caption, input);
    const read = () => input.type === 'checkbox' ? input.checked : input.multiple
      ? [...input.selectedOptions].map(o => o.value) : input.value;
    input.addEventListener('input', () => { draft(scope)[key] = read(); root.classList.add('dw-has-draft'); });
    input.addEventListener('change', () => { draft(scope)[key] = read(); });
    parentForm.dwFields.set(key, input);
    parentForm.append(wrapper);
    return input;
  }
  function value(formElement, key) {
    const input = formElement.dwFields.get(key);
    return input?.type === 'checkbox' ? input.checked : input?.multiple
      ? [...input.selectedOptions].map(o => o.value) : input?.value;
  }
  function number(formElement, key, label) { return finite(value(formElement, key), label || key); }
  function actionRow(parent, buttons) { const row = node('div', 'dw-actions'); row.append(...buttons); parent.append(row); return row; }
  function listEditor(parent, kind, items, label) {
    const row = node('div', 'dw-object-picker');
    const select = node('select');
    select.id = id(`${kind}-select`);
    select.setAttribute('aria-label', label);
    const empty = node('option', '', `＋ ${label} mới`); empty.value = ''; select.append(empty);
    for (const item of items) { const option = node('option', '', item.name || item.id); option.value = String(item.id); select.append(option); }
    if (selections[kind] && !items.some(item => String(item.id) === selections[kind])) selections[kind] = '';
    select.value = selections[kind];
    select.addEventListener('change', () => { selections[kind] = select.value; renderContent(true); });
    row.append(select, button('Mới', () => { selections[kind] = ''; renderContent(true); }, { title: `Tạo ${label.toLowerCase()} mới` }));
    parent.append(row);
    return items.find(item => String(item.id) === selections[kind]) || null;
  }
  function replaceItem(list, item) {
    return list.some(existing => String(existing.id) === String(item.id))
      ? list.map(existing => String(existing.id) === String(item.id) ? item : copy(existing)) : [...copy(list), item];
  }

  const root = node('section', 'dw-workspace');
  root.id = `designWorkspace${suffix}`;
  root.setAttribute('aria-label', 'Không gian thiết kế');
  const header = node('div', 'dw-header');
  const title = node('div', 'dw-title-row');
  title.append(node('h2', '', 'Bàn thiết kế'));
  const revision = node('span', 'dw-revision'); title.append(revision);
  const summary = node('p', 'dw-summary'); header.append(title, summary);
  const tabs = node('div', 'dw-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Các phần thiết kế');
  const tabButtons = new Map();
  for (const [key, label] of [['geometry', 'Công trình'], ['layout', 'Bố trí'], ['obstacles', 'Vật cản'], ['members', 'Khung'], ['projects', 'Hồ sơ']]) {
    const control = button(label, () => { tab = key; renderContent(true); }, { id: `tab-${key}`, allowReadOnly: true });
    control.setAttribute('role', 'tab'); control.setAttribute('aria-controls', id('content'));
    tabs.append(control); tabButtons.set(key, control);
  }
  header.append(tabs);
  const status = node('p', 'dw-status'); status.id = id('status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); status.hidden = true;
  const content = node('div', 'dw-content'); content.id = id('content'); content.setAttribute('role', 'tabpanel');
  root.append(header, status, content);
  host.append(root); host.classList.add('dw-host');

  const toolbar = node('div', 'dw-toolbar'); toolbar.id = id('toolbar'); toolbar.setAttribute('role', 'toolbar'); toolbar.setAttribute('aria-label', 'Công cụ trên bản vẽ');
  const toolRow = node('div', 'dw-tool-row');
  const toolButtons = new Map();
  for (const [tool, key, label, help, icon] of TOOL_DEFINITIONS) {
    const control = button('', () => dispatch({ type: 'tool', tool }), { id: `tool-${tool}`, allowReadOnly: ['select', 'measure'].includes(tool), title: `${help} (${key})` });
    control.classList.add('dw-tool'); control.setAttribute('aria-label', `${label} (${key})`); control.setAttribute('aria-pressed', 'false');
    const mark = node('span', 'dw-tool-icon', icon); mark.setAttribute('aria-hidden', 'true');
    control.append(mark, node('span', 'dw-tool-label', label), node('kbd', '', key));
    toolRow.append(control); toolButtons.set(tool, control);
  }
  const toolHint = node('div', 'dw-tool-hint'); toolHint.id = id('tool-hint'); toolHint.setAttribute('role', 'status');
  toolbar.append(toolRow, toolHint); canvasWrap.append(toolbar); canvasWrap.classList.add('dw-has-toolbar');

  function pointsEditor(parentForm, source, label = 'Đường bao') {
    const scope = parentForm.dataset.scope;
    let pts = copy(drafts.get(scope)?.points || source);
    const wrapper = node('div', 'dw-points-editor dw-wide');
    const preview = doc.createElementNS(SVG_NS, 'svg'); preview.classList.add('dw-footprint-preview');
    preview.setAttribute('role', 'img'); preview.setAttribute('aria-label', label); preview.setAttribute('viewBox', '0 0 280 150');
    const totals = node('p', 'dw-note');
    const scroll = node('div', 'dw-table-scroll');
    const table = node('table', 'dw-table dw-points-table');
    const caption = node('caption', 'dw-sr-only', `${label}: tọa độ theo tâm nhà, đơn vị mét`); table.append(caption);
    const trh = node('tr'); ['Đỉnh', 'X (m)', 'Z (m)', 'Cạnh (m)', 'Góc trong', 'Sửa'].forEach(text => trh.append(node('th', '', text)));
    const thead = node('thead'); thead.append(trh); const tbody = node('tbody'); table.append(thead, tbody); scroll.append(table);
    wrapper.append(preview, totals, scroll); parentForm.append(wrapper);
    const edgeNodes = [], angleNodes = [];
    function saveDraft() { draft(scope).points = copy(pts); }
    function paint() {
      const details = polygonDetails(pts);
      totals.textContent = `Diện tích ${format(details.area)} m² · chu vi ${format(details.perimeter)} m · ${pts.length} đỉnh`;
      edgeNodes.forEach((cell, i) => { cell.textContent = format(details.edges[i]); });
      angleNodes.forEach((cell, i) => { cell.textContent = details.angles[i] == null ? '—' : `${format(details.angles[i], 1)}°`; });
      preview.replaceChildren();
      if (details.area == null) return;
      const numbers = pts.map(p => ({ x: Number(p.x), z: Number(p.z) }));
      if (numbers.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.z))) return;
      const xs = numbers.map(p => p.x), zs = numbers.map(p => p.z);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
      const scale = Math.min(236 / Math.max(.1, maxX - minX), 108 / Math.max(.1, maxZ - minZ));
      const screen = numbers.map(p => ({ x: 140 + (p.x - (minX + maxX) / 2) * scale, y: 75 + (p.z - (minZ + maxZ) / 2) * scale }));
      const shape = doc.createElementNS(SVG_NS, 'polygon'); shape.setAttribute('points', screen.map(p => `${p.x},${p.y}`).join(' ')); preview.append(shape);
      screen.forEach((p, i) => {
        const circle = doc.createElementNS(SVG_NS, 'circle'); circle.setAttribute('cx', p.x); circle.setAttribute('cy', p.y); circle.setAttribute('r', '3.5'); preview.append(circle);
        const text = doc.createElementNS(SVG_NS, 'text'); text.setAttribute('x', p.x + 7); text.setAttribute('y', p.y - 6); text.textContent = String(i + 1); preview.append(text);
      });
    }
    function buildRows() {
      tbody.replaceChildren(); edgeNodes.length = 0; angleNodes.length = 0;
      pts.forEach((p, i) => {
        const row = node('tr'); row.append(node('th', '', i + 1));
        for (const axis of ['x', 'z']) {
          const cell = node('td'); const input = node('input'); input.type = 'number'; input.step = 'any'; input.inputMode = 'decimal'; input.required = true; input.value = p[axis];
          input.id = id(`${scope}-vertex-${i}-${axis}`); input.setAttribute('aria-label', `Đỉnh ${i + 1} ${axis.toUpperCase()} (m)`); input.disabled = readOnly;
          input.addEventListener('input', () => { pts[i][axis] = input.value; saveDraft(); paint(); }); cell.append(input); row.append(cell);
        }
        const edge = node('td'), angle = node('td'); edgeNodes.push(edge); angleNodes.push(angle); row.append(edge, angle);
        const controls = node('td', 'dw-point-actions');
        controls.append(button('＋', () => {
          safeRun(() => {
            const next = pts[(i + 1) % pts.length];
            pts.splice(i + 1, 0, { x: (finite(p.x) + finite(next.x)) / 2, z: (finite(p.z) + finite(next.z)) / 2 });
            saveDraft(); buildRows(); paint();
          });
        }, { disabled: pts.length >= 64, title: `Thêm đỉnh giữa cạnh ${i + 1}` }),
        button('×', () => { pts.splice(i, 1); saveDraft(); buildRows(); paint(); }, { disabled: pts.length <= 3, title: `Xóa đỉnh ${i + 1}` }));
        row.append(controls); tbody.append(row);
      });
    }
    buildRows(); paint();
    return () => {
      const error = validateWorkspacePolygon(pts);
      if (error) throw new Error(error);
      return pts.map(p => ({ x: finite(p.x), z: finite(p.z) }));
    };
  }

  function renderGeometry() {
    const geometry = latest.geometry || {}, model = latest.designModel || {};
    heading(content, 'Nhà và mái', 'Nhập số đo thực tế. Tọa độ X/Z tính từ tâm nhà; độ dài dùng mét.');
    const house = form(content, 'geometry', f => dispatch({ type: 'set-geometry', patch: {
      houseW: number(f, 'houseW', 'Chiều rộng'), houseL: number(f, 'houseL', 'Chiều dài'),
      wallH: number(f, 'wallH', 'Cao tường'), roofType: value(f, 'roofType'),
    } }, 'geometry'));
    field(house, 'Rộng nhà (m)', 'houseW', geometry.houseW, { min: .1 });
    field(house, 'Dài nhà (m)', 'houseL', geometry.houseL, { min: .1 });
    field(house, 'Cao tường (m)', 'wallH', geometry.wallH, { min: .1 });
    field(house, 'Kiểu mái', 'roofType', geometry.roofType || 'bang', { options: ROOF_OPTIONS }); house.dwApply();

    heading(content, 'Hình mặt bằng', 'Mẫu là điểm bắt đầu; chỉnh đỉnh theo số đo rồi áp dụng. Đỉnh lõm có góc trong lớn hơn 180°.');
    const presets = node('div', 'dw-preset-row');
    for (const [kind, label] of [['rectangle', 'Chữ nhật'], ['l', 'Chữ L'], ['t', 'Chữ T'], ['trapezoid', 'Hình thang']]) {
      presets.append(button(label, () => safeRun(() => {
        draft('footprint').points = footprintPreset(kind, geometry.houseW, geometry.houseL);
        renderContent(true); showNotice('Mẫu đã điền vào bảng. Bấm Áp dụng hình nhà để thay bản vẽ.');
      }), { id: `footprint-preset-${kind}` }));
    }
    content.append(presets);
    let getPoints;
    const footprint = form(content, 'footprint', () => dispatch({ type: 'footprint', points: getPoints() }, 'footprint'), 'Áp dụng hình nhà');
    getPoints = pointsEditor(footprint, model.footprint || footprintPreset('rectangle', geometry.houseW || 9, geometry.houseL || 11), 'Hình mặt bằng nhà');
    footprint.dwApply();
    footprint.append(button('Về hình chữ nhật theo rộng × dài', () => dispatch({ type: 'footprint', points: null, preset: 'rectangle' }, 'footprint')));

    heading(content, 'Phân khu mái', 'Mỗi phân khu có đường bao, cao độ và hướng riêng. Chỉ bố trí sau khi kiểm đường bao.');
    const zones = Array.isArray(model.zones) ? model.zones : [];
    const current = listEditor(content, 'zone', zones, 'Phân khu mái');
    const key = current?.id || 'new'; const scope = `zone-${key}`;
    const seed = current || { id: draft(scope).id || newId('zone'), name: `Mái ${zones.length + 1}`, elevation: geometry.wallH ?? 3, pitchDeg: 0, azimuthDeg: 180,
      points: model.footprint || footprintPreset('rectangle', geometry.houseW || 9, geometry.houseL || 11) };
    draft(scope).id = seed.id;
    let zonePoints;
    const zoneForm = form(content, scope, f => {
      const item = { ...copy(seed), name: value(f, 'name').trim(), elevation: number(f, 'elevation'), pitchDeg: number(f, 'pitchDeg'), azimuthDeg: number(f, 'azimuthDeg'), points: zonePoints() };
      selections.zone = item.id; return dispatch({ type: 'set-zones', zones: replaceItem(zones, item) }, scope);
    }, current ? 'Cập nhật phân khu' : 'Thêm phân khu');
    field(zoneForm, 'Tên phân khu', 'name', seed.name, { type: 'text', wide: true });
    field(zoneForm, 'Cao độ (m)', 'elevation', seed.elevation);
    field(zoneForm, 'Góc dốc (°)', 'pitchDeg', seed.pitchDeg, { min: 0, max: 89 });
    field(zoneForm, 'Hướng (° Bắc = 0)', 'azimuthDeg', seed.azimuthDeg, { min: 0, max: 360 });
    zonePoints = pointsEditor(zoneForm, seed.points, 'Đường bao phân khu');
    const apply = zoneForm.dwApply(); apply.id = id('zone-apply');
    if (current) zoneForm.append(button('Xóa phân khu này', () => { selections.zone = ''; dispatch({ type: 'set-zones', zones: zones.filter(z => z.id !== current.id) }, scope); }, { danger: true, id: 'zone-delete' }));
  }

  function renderLayout() {
    const selected = latest.selectedString, panel = latest.selectedPanel;
    const settings = latest.workspaceSettings || latest.settings || {};
    heading(content, 'Đặt và chỉnh tấm', 'V chọn · G dời · D thêm · E tẩy · M đo. Escape trở về Chọn.');
    if (selected) {
      const scope = `string-${selected.id}`;
      const inspector = form(content, scope, f => dispatch({ type: 'set-string', id: selected.id, patch: {
        cx: number(f, 'cx'), cy: number(f, 'cy'), rot: number(f, 'rot'),
      } }, scope), 'Áp dụng vị trí chuỗi');
      inspector.append(note(`Chuỗi ${selected.id} · ${selected.slopeKey || 'mặt mái'} · hệ tọa độ mặt mái`, 'dw-wide'));
      field(inspector, 'Tọa độ U (m)', 'cx', selected.cx); field(inspector, 'Tọa độ V (m)', 'cy', selected.cy);
      field(inspector, 'Xoay trong mặt mái (°)', 'rot', selected.rot ?? 0, { step: .1 });
      const apply = inspector.dwApply(); apply.id = id('string-apply');
      const step = settings.nudgeStep ?? .1;
      actionRow(content, [['←', -1, 0], ['↑', 0, -1], ['↓', 0, 1], ['→', 1, 0]].map(([label, dx, dy]) => button(`${label} ${format(step)} m`, () => dispatch({ type: 'set-string', id: selected.id,
        patch: { cx: Number(selected.cx) + dx * step, cy: Number(selected.cy) + dy * step } }), { title: `Dời chuỗi ${format(step)} m theo trục mặt mái` })));
      const marginForm = form(content, 'string-edge', f => dispatch({ type: 'align-string', id: selected.id, edge: value(f, 'edge'), margin: number(f, 'margin') }, 'string-edge'), 'Căn theo mép mái');
      field(marginForm, 'Mép tham chiếu', 'edge', 'left', { options: [['left', 'Trái / U−'], ['right', 'Phải / U+'], ['top', 'Trên / V−'], ['bottom', 'Dưới / V+']] });
      field(marginForm, 'Khoảng hở tới mép (m)', 'margin', .3, { min: 0 }); marginForm.dwApply();
    } else content.append(note('Chọn một chuỗi trên mô hình hoặc trong danh sách để nhập tọa độ chính xác.', 'dw-empty'));

    if (panel) {
      heading(content, 'Tấm đang chọn', 'U/V dưới đây là độ lệch trong cụm tấm, trước khi xoay cụm.');
      const scope = `panel-${panel.placementId || `${panel.stringId}-${panel.slotIndex}`}`;
      const target = { placementId: panel.placementId || panel.id, stringId: panel.stringId, slotIndex: panel.slotIndex };
      const panelForm = form(content, scope, f => dispatch({ type: 'set-panel', ...target, patch: { u: number(f, 'u'), v: number(f, 'v'), rot: number(f, 'rot') } }, scope));
      field(panelForm, 'U trong cụm (m)', 'u', panel.u ?? 0); field(panelForm, 'V trong cụm (m)', 'v', panel.v ?? 0);
      field(panelForm, 'Xoay riêng tấm (°)', 'rot', panel.rot ?? 0);
      const apply = panelForm.dwApply(); apply.id = id('panel-apply');
      actionRow(content, [button('Nhân tấm', () => dispatch({ type: 'duplicate-panel', ...target }), { id: 'panel-duplicate' }),
        button('Bỏ tấm', () => dispatch({ type: 'delete-panel', ...target }), { danger: true, id: 'panel-delete' })]);
    }

    heading(content, 'Bắt điểm và bước dịch', 'Bắt điểm hỗ trợ nhập vị trí; vẫn cần tuân thủ mép mái, vật cản và giới hạn chuỗi.');
    const settingsForm = form(content, 'settings', f => dispatch({ type: 'workspace-settings', patch: {
      snapEnabled: value(f, 'snapEnabled'), snapStep: number(f, 'snapStep'), nudgeStep: number(f, 'nudgeStep'),
    } }, 'settings'));
    field(settingsForm, 'Bật bắt lưới', 'snapEnabled', settings.snapEnabled ?? true, { type: 'checkbox', wide: true });
    field(settingsForm, 'Bước bắt lưới (m)', 'snapStep', settings.snapStep ?? .05, { min: .001 });
    field(settingsForm, 'Bước dịch (m)', 'nudgeStep', settings.nudgeStep ?? .1, { min: .001 }); settingsForm.dwApply();
    if (latest.measurement) {
      const m = latest.measurement;
      content.append(note(`Đã đo: chiếu bằng ${format(m.planM)} m · trên mái ${format(m.surfaceM)} m · ΔX ${format(m.dx)} m · ΔZ ${format(m.dz)} m.`, 'dw-measurement'));
    }
    heading(content, 'Mạch điện và MPPT', 'Gán tấm vào mạch riêng với vị trí hình học. Chỉ chọn các tấm có trong mô hình.');
    const circuits = latest.circuits || latest.designModel?.circuits || [];
    const current = listEditor(content, 'circuit', circuits, 'Mạch điện');
    const scope = `circuit-${current?.id || 'new'}`;
    const seed = current || { id: draft(scope).id || newId('circuit'), name: `Mạch ${circuits.length + 1}`, mpptId: '', panelIds: [] };
    draft(scope).id = seed.id;
    const placements = latest.designModel?.panelPlacements || [];
    const circuitForm = form(content, scope, f => {
      selections.circuit = seed.id;
      return dispatch({ type: 'set-circuit', id: seed.id, patch: { name: value(f, 'name').trim(), mpptId: value(f, 'mpptId').trim(), panelIds: value(f, 'panelIds') || [] } }, scope);
    }, current ? 'Cập nhật mạch' : 'Thêm mạch');
    field(circuitForm, 'Tên mạch', 'name', seed.name, { type: 'text' });
    field(circuitForm, 'MPPT', 'mpptId', seed.mpptId || '', { type: 'text', required: false, placeholder: 'Ví dụ: MPPT-1' });
    field(circuitForm, 'Các tấm trong mạch (giữ Ctrl/⌘ để chọn)', 'panelIds', seed.panelIds, { options: placements.map(p => [p.id, p.name || `${p.id} · chuỗi ${p.stringId ?? '—'}`]), multiple: true, required: false, wide: true });
    if (!placements.length) circuitForm.append(note('Chưa có danh sách tấm. Bố trí tấm trên mái trước khi gán mạch.', 'dw-wide'));
    const circuitApply = circuitForm.dwApply(); circuitApply.id = id('circuit-apply');
  }

  function renderObstacles() {
    const model = latest.designModel || {}, items = model.obstacles || [];
    heading(content, 'Vật cản và vùng chừa', 'Một đối tượng có một ID. Tọa độ theo tâm nhà; Y là cao độ chân. Lề chừa đo từ biên vật cản.');
    const current = listEditor(content, 'obstacle', items, 'Vật cản');
    const scope = `obstacle-${current?.id || 'new'}`;
    const seed = current || { id: draft(scope).id || newId('obstacle'), name: `Vật cản ${items.length + 1}`, type: 'box', x: 0, z: 0,
      y: latest.geometry?.wallH ?? 3, width: 1, length: 1, height: 1, radius: .5, clearance: .3, blocksLight: true };
    draft(scope).id = seed.id;
    const obstacle = form(content, scope, f => {
      const item = { ...copy(seed), name: value(f, 'name').trim(), type: value(f, 'type'), blocksLight: value(f, 'blocksLight') };
      for (const key of ['x', 'z', 'y', 'width', 'length', 'height', 'radius', 'clearance']) item[key] = number(f, key);
      if (['hole', 'exclusion'].includes(item.type)) item.blocksLight = false;
      selections.obstacle = item.id;
      return dispatch({ type: 'set-obstacles', obstacles: replaceItem(items, item) }, scope);
    }, current ? 'Cập nhật vật cản' : 'Thêm vật cản');
    field(obstacle, 'Tên đối tượng', 'name', seed.name, { type: 'text', wide: true });
    field(obstacle, 'Loại', 'type', seed.type, { options: OBSTACLE_OPTIONS, wide: true });
    field(obstacle, 'X (m)', 'x', seed.x); field(obstacle, 'Z (m)', 'z', seed.z);
    field(obstacle, 'Cao độ chân Y (m)', 'y', seed.y ?? 0); field(obstacle, 'Cao H (m)', 'height', seed.height ?? 1, { min: 0 });
    field(obstacle, 'Rộng X (m)', 'width', seed.width ?? 1, { min: .001 }); field(obstacle, 'Dài Z (m)', 'length', seed.length ?? 1, { min: .001 });
    field(obstacle, 'Bán kính bồn/cây (m)', 'radius', seed.radius ?? .5, { min: .001 });
    field(obstacle, 'Lề chừa (m)', 'clearance', seed.clearance ?? 0, { min: 0 });
    field(obstacle, 'Có chắn sáng', 'blocksLight', seed.blocksLight ?? true, { type: 'checkbox', wide: true });
    obstacle.append(note('Khối hộp dùng rộng/dài; bồn trụ và tán cây dùng bán kính. Lỗ mở và vùng chừa không chắn sáng.', 'dw-wide'));
    const apply = obstacle.dwApply(); apply.id = id('obstacle-apply');
    if (current) obstacle.append(button('Xóa vật cản này', () => { selections.obstacle = ''; dispatch({ type: 'set-obstacles', obstacles: items.filter(item => item.id !== current.id) }, scope); }, { id: 'obstacle-delete', danger: true }));
  }

  function renderMembers() {
    const rack = latest.designModel?.rack || {};
    heading(content, 'Giàn tự động', 'Cấu hình giàn theo bố trí pin. Cấu kiện vẽ thêm bên dưới được quản lý độc lập.');
    content.append(note('Đổi khoảng cột hoặc tiết diện làm thay đổi khối lượng. Đối chiếu BoM và giá VCC trước khi chốt.', 'dw-caution'));
    const rackForm = form(content, 'rack', f => {
      const next = copy(rack);
      delete next.columnSpacingM; delete next.material;
      if (value(f, 'spacingEnabled')) next.columnSpacingM = number(f, 'columnSpacingM', 'Khoảng cột');
      if (value(f, 'material')) next.material = value(f, 'material');
      for (const sectionKey of ['columnSection', 'beamSection', 'railSection', 'braceSection']) {
        delete next[sectionKey];
        if (!value(f, `${sectionKey}_enabled`)) continue;
        const section = {};
        for (const dimension of ['width_mm', 'height_mm', 'thickness_mm']) {
          section[dimension] = number(f, `${sectionKey}_${dimension}`, 'Tiết diện');
        }
        if (section.thickness_mm * 2 >= Math.min(section.width_mm, section.height_mm)) {
          throw new Error('Bề dày tiết diện phải nhỏ hơn nửa cạnh hộp.');
        }
        next[sectionKey] = section;
      }
      return dispatch({ type: 'set-rack', rack: next }, 'rack');
    }, 'Áp dụng cấu hình giàn');
    const spacingEnabled = field(rackForm, 'Tùy chỉnh khoảng cột', 'spacingEnabled', rack.columnSpacingM != null, { type: 'checkbox', wide: true });
    const spacing = field(rackForm, 'Khoảng cột (m)', 'columnSpacingM', rack.columnSpacingM ?? 2, { min: .5, max: 6, disabled: !spacingEnabled.checked, required: spacingEnabled.checked });
    spacingEnabled.addEventListener('change', () => { spacing.disabled = readOnly || !spacingEnabled.checked; spacing.required = spacingEnabled.checked; });
    field(rackForm, 'Vật liệu giàn', 'material', rack.material || '', { options: [['', 'Giữ mặc định'], ['steel', 'Thép'], ['aluminium', 'Nhôm']], required: false });
    rackForm.append(note('Chưa bật tùy chỉnh: giữ tiết diện gốc, gồm cột D76. Số hộp gợi ý trong ô đang tắt chưa được áp dụng.', 'dw-wide'));
    for (const [sectionKey, label, defaults] of [
      ['columnSection', 'Cột', [75, 75, 2]], ['beamSection', 'Dầm', [40, 80, 1.8]],
      ['railSection', 'Rail / xà gồ', [30, 60, 1.4]], ['braceSection', 'Giằng', [30, 30, 1.2]],
    ]) {
      const enabled = field(rackForm, `Bật tiết diện hộp tùy chỉnh: ${label}`, `${sectionKey}_enabled`, Boolean(rack[sectionKey]), { type: 'checkbox', wide: true });
      const inputs = ['width_mm', 'height_mm', 'thickness_mm'].map((dimension, index) => field(rackForm,
        `${label} · ${['rộng', 'cao', 'dày'][index]} (mm)`, `${sectionKey}_${dimension}`, rack[sectionKey]?.[dimension] ?? defaults[index],
        { min: .1, disabled: !enabled.checked, required: enabled.checked }));
      enabled.addEventListener('change', () => inputs.forEach(input => { input.disabled = readOnly || !enabled.checked; input.required = enabled.checked; }));
    }
    const rackApply = rackForm.dwApply(); rackApply.id = id('rack-apply');
    rackForm.append(button('Giữ mặc định của app', () => dispatch({ type: 'set-rack', rack: {} }, 'rack'), { id: 'rack-defaults' }));

    const items = latest.designModel?.members || [];
    heading(content, 'Cấu kiện bổ sung', 'Nhập hai đầu A/B theo tọa độ nhà. Tiết diện nhập bằng mm; tọa độ bằng m.');
    content.append(note('Sơ bộ: hình học và khối lượng cấu kiện. Chưa thẩm định khả năng chịu lực hoặc liên kết thi công.', 'dw-caution'));
    const current = listEditor(content, 'member', items, 'Cấu kiện');
    const scope = `member-${current?.id || 'new'}`;
    const y = latest.geometry?.wallH ?? 3;
    const seed = current || { id: draft(scope).id || newId('member'), name: `Thanh ${items.length + 1}`, a: { x: 0, y, z: 0 }, b: { x: 1, y, z: 0 },
      section: { width_mm: 40, height_mm: 80, thickness_mm: 1.8 }, material: 'steel' };
    draft(scope).id = seed.id;
    const member = form(content, scope, f => {
      const a = {}, b = {};
      for (const axis of ['x', 'y', 'z']) { a[axis] = number(f, `a_${axis}`); b[axis] = number(f, `b_${axis}`); }
      if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < .001) throw new Error('Hai đầu cấu kiện phải khác nhau ít nhất 1 mm.');
      const section = {};
      for (const key of ['width_mm', 'height_mm', 'thickness_mm']) section[key] = number(f, key);
      if (section.thickness_mm * 2 >= Math.min(section.width_mm, section.height_mm)) throw new Error('Bề dày phải nhỏ hơn nửa cạnh tiết diện.');
      const item = { ...copy(seed), name: value(f, 'name').trim(), a, b, section, material: value(f, 'material') };
      selections.member = item.id;
      return dispatch({ type: 'set-members', members: replaceItem(items, item) }, scope);
    }, current ? 'Cập nhật cấu kiện' : 'Thêm cấu kiện');
    field(member, 'Tên cấu kiện', 'name', seed.name, { type: 'text', wide: true });
    for (const axis of ['x', 'y', 'z']) {
      field(member, `Đầu A · ${axis.toUpperCase()} (m)`, `a_${axis}`, seed.a?.[axis]);
      field(member, `Đầu B · ${axis.toUpperCase()} (m)`, `b_${axis}`, seed.b?.[axis]);
    }
    field(member, 'Rộng tiết diện (mm)', 'width_mm', seed.section?.width_mm, { min: .1 });
    field(member, 'Cao tiết diện (mm)', 'height_mm', seed.section?.height_mm, { min: .1 });
    field(member, 'Dày (mm)', 'thickness_mm', seed.section?.thickness_mm, { min: .1 });
    field(member, 'Vật liệu', 'material', seed.material || 'steel', { options: [['steel', 'Thép'], ['aluminium', 'Nhôm']] });
    const a = seed.a || {}, b = seed.b || {};
    if ([a.x, a.y, a.z, b.x, b.y, b.z].every(Number.isFinite)) {
      member.append(note(`Chiều dài đang áp dụng: ${format(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), 3)} m. Tiết diện trên form là tiết diện yêu cầu áp dụng.`, 'dw-wide'));
    }
    const apply = member.dwApply(); apply.id = id('member-apply');
    if (current) member.append(button('Xóa cấu kiện này', () => { selections.member = ''; dispatch({ type: 'set-members', members: items.filter(item => item.id !== current.id) }, scope); }, { id: 'member-delete', danger: true }));
  }

  function renderProjects() {
    const project = latest.projects && !Array.isArray(latest.projects) ? latest.projects : null;
    const list = latest.projectList || (Array.isArray(latest.projects) ? latest.projects : []);
    heading(content, 'Hồ sơ và phương án', 'Mỗi phương án giữ một bản vẽ riêng. So sánh chỉ hiển thị số liệu đã được tính và lưu cùng phương án.');
    if (list.length) {
      const label = node('label', 'dw-field'); label.append(node('span', '', 'Hồ sơ đã lưu'));
      const select = node('select'); select.id = id('project-open');
      for (const item of list) { const option = node('option', '', item.name || item.id); option.value = item.id; option.selected = item.id === project?.id; select.append(option); }
      select.disabled = readOnly;
      select.addEventListener('change', () => dispatch({ type: 'project-open', id: select.value })); label.append(select); content.append(label);
    }
    const variants = project?.variants || [];
    if (project) {
      content.append(note(`${project.name || 'Hồ sơ'} · phiên bản ${project.revision ?? '—'} · ${messageOf(project.syncStatus) || 'Lưu trên máy'}`, 'dw-project-state'));
      const label = node('label', 'dw-field'); label.append(node('span', '', 'Phương án đang mở'));
      const select = node('select'); select.id = id('project-select');
      for (const variant of variants) { const option = node('option', '', variant.name || variant.id); option.value = variant.id; option.selected = variant.id === project.activeVariantId; select.append(option); }
      select.disabled = readOnly || !variants.length; select.addEventListener('change', () => dispatch({ type: 'project-select', id: select.value })); label.append(select); content.append(label);
    }
    const names = form(content, 'project-name', () => {}, '');
    field(names, 'Tên hồ sơ / phương án mới', 'name', '', { type: 'text', required: false, wide: true, placeholder: 'Ví dụ: Có lưu trữ 10 kWh' });
    actionRow(names, [button('Tạo hồ sơ từ bản vẽ', () => dispatch({ type: 'project-new', name: value(names, 'name').trim() }, 'project-name'), { id: 'project-new' }),
      button('Nhân bản phương án', () => dispatch({ type: 'project-duplicate', name: value(names, 'name').trim() }, 'project-name'), { id: 'project-duplicate', disabled: !project })]);
    if (variants.length) {
      const scroll = node('div', 'dw-table-scroll');
      const table = node('table', 'dw-table dw-comparison'); table.id = id('project-comparison');
      table.append(node('caption', '', 'So sánh phương án'));
      const head = node('tr'); ['Phương án', 'Tấm', 'kWp', 'Mái (m²)', 'Bóng năm (%)', 'Thiết bị', 'Điện/năm (kWh)', 'Tự dùng/năm (kWh)', 'Vốn (đ)', 'Tiết kiệm/năm (đ)', 'Hoàn vốn (năm)', 'Nguồn năng lượng'].forEach(text => head.append(node('th', '', text)));
      const thead = node('thead'); thead.append(head); const tbody = node('tbody');
      for (const variant of variants) {
        const facts = variant.facts || {}; const row = node('tr');
        if (variant.id === project.activeVariantId) row.classList.add('dw-current-variant');
        row.append(node('th', '', `${variant.name || variant.id}${variant.id === project.activeVariantId ? ' · đang mở' : ''}`),
          node('td', '', format(facts.panels, 0)), node('td', '', format(facts.kwp)), node('td', '', format(facts.roofAreaM2)), node('td', '', format(facts.shadingAnnualLoss_pct)),
          node('td', '', facts.equipmentSummary || '—'),node('td', '', format(facts.generatedAnnualKwh,0)),node('td', '', format(facts.selfUsedAnnualKwh,0)),
          node('td', '', format(facts.investmentVnd,0)),node('td', '', format(facts.annualSavingsVnd,0)),node('td', '', format(facts.simplePaybackYears)),
          node('td', '', [facts.energySource,facts.energyAsOf].filter(Boolean).join(' · ')||'—'));
        tbody.append(row);
      }
      table.append(thead, tbody); scroll.append(table); content.append(scroll);
      content.append(note('“—” là chưa có số liệu lưu. Sản lượng và hoàn vốn là ước tính theo dữ liệu, tải và giá điện của từng phương án. Đối chiếu nguồn năng lượng trước khi so sánh.'));
    }
    heading(content, 'Lưu bản sao và xuất hồ sơ');
    actionRow(content, [button('Tải hồ sơ JSON', () => dispatch({ type: 'project-export' }), { id: 'project-export', allowReadOnly: true }),
      button('Mở file JSON', () => fileInput.click(), { id: 'project-import' })]);
    const fileInput = node('input'); fileInput.type = 'file'; fileInput.accept = '.json,.solar3d.json,application/json'; fileInput.hidden = true; fileInput.id = id('project-import-file');
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0]; if (!file) return;
      await dispatch({ type: 'project-import', file }); fileInput.value = '';
    }); content.append(fileInput);
    actionRow(content, [button('Xuất SVG', () => dispatch({ type: 'export-svg' }), { id: 'export-svg', allowReadOnly: true }),
      button('Bộ bản vẽ A3', () => dispatch({ type: 'print-a3' }), { id: 'print-a3', allowReadOnly: true })]);
    actionRow(content, [button('Kết nối lưu hồ sơ VCC', () => dispatch({ type: 'project-cloud-connect' }), { id: 'project-cloud-connect' }),
      button('Đồng bộ hồ sơ', () => dispatch({ type: 'project-sync' }), { id: 'project-sync', disabled: !project })]);
    const transfer = messageOf(latest.transferStatus);
    content.append(note(transfer || 'Bản lưu trên máy và bản đồng bộ là hai trạng thái riêng. Chỉ coi đã đồng bộ khi có xác nhận từ hệ thống.', 'dw-sync-state'));
    content.append(note('Kết nối mở tại VCC bằng quyền của chủ hồ sơ. Không nhập khóa quản trị vào trang vẽ.'));
  }

  function snapshotContentKey() {
    const model = latest.designModel || {};
    const sections = {
      geometry: [latest.geometry, model.footprint, model.zones],
      layout: [latest.selectedString, latest.selectedPanel, latest.workspaceSettings, latest.settings, latest.measurement, latest.circuits, model.circuits, model.panelPlacements],
      obstacles: [model.obstacles, latest.geometry?.wallH],
      members: [model.rack, model.members, latest.geometry?.wallH],
      projects: [latest.projects, latest.projectList, latest.transferStatus],
    };
    return `${tab}:${JSON.stringify(sections[tab])}`;
  }
  function renderContent(force = false) {
    if (disposed) return;
    for (const [key, control] of tabButtons) {
      const active = key === tab;
      control.setAttribute('aria-selected', String(active)); control.tabIndex = active ? 0 : -1;
      control.classList.toggle('is-active', active);
    }
    content.setAttribute('aria-labelledby', id(`tab-${tab}`));
    const nextKey = snapshotContentKey();
    if (!force && (contentKey === nextKey || content.contains(doc.activeElement))) return;
    const focusedId = content.contains(doc.activeElement) ? doc.activeElement.id : '';
    contentKey = nextKey;
    content.replaceChildren();
    if (readOnly) content.append(note('Bản chỉ đọc. Có thể xem, đo và xuất bản sao.', 'dw-caution'));
    ({ geometry: renderGeometry, layout: renderLayout, obstacles: renderObstacles, members: renderMembers, projects: renderProjects })[tab]();
    if (focusedId) doc.getElementById(focusedId)?.focus({ preventScroll: true });
  }
  function render(snapshot = getSnapshot(), force = false) {
    if (disposed) return;
    latest = snapshot || {};
    const selection = latest.selection;
    const selectionKey = selection?.id == null ? '' : `${selection.type}:${selection.id}`;
    if (selectionKey && selectionKey !== lastSelectionKey) {
      const nextTab = { obstacle: 'obstacles', member: 'members', zone: 'geometry', string: 'layout', panel: 'layout' }[selection.type];
      if (nextTab) {
        if (Object.hasOwn(selections, selection.type)) selections[selection.type] = String(selection.id);
        tab = nextTab; force = true;
      }
    }
    lastSelectionKey = selectionKey;
    const metrics = latest.metrics || {}, m = latest.measurement;
    summary.textContent = `${format(metrics.panels ?? metrics.totalPanels, 0)} tấm · ${format(metrics.kwp)} kWp`;
    const rev = latest.revision ?? latest.projects?.revision;
    revision.textContent = rev == null ? 'Bản nháp' : `r${rev}`;
    for (const [tool, control] of toolButtons) {
      const active = (latest.tool || 'select') === tool;
      control.setAttribute('aria-pressed', String(active)); control.classList.toggle('is-active', active);
    }
    const currentTool = TOOL_DEFINITIONS.find(([tool]) => tool === latest.tool) || TOOL_DEFINITIONS[0];
    toolHint.textContent = m && latest.tool === 'measure'
      ? `Chiếu bằng ${format(m.planM)} m · trên mái ${format(m.surfaceM)} m`
      : `${currentTool[3]} · Esc: Chọn`;
    root.classList.toggle('dw-has-draft', drafts.size > 0);
    renderContent(force);
  }
  listen(content, 'focusout', () => { queueMicrotask(() => { if (!disposed && !content.contains(doc.activeElement)) renderContent(); }); });
  listen(tabs, 'keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const keys = [...tabButtons.keys()]; let index = keys.indexOf(tab);
    if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = keys.length - 1;
    else index = (index + (event.key === 'ArrowLeft' ? -1 : 1) + keys.length) % keys.length;
    event.preventDefault(); tab = keys[index]; renderContent(true); tabButtons.get(tab).focus();
  });
  listen(doc, 'keydown', event => {
    if (disposed || isInteractionBlocked() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const target = event.target;
    if (target?.closest?.('input,textarea,select,[contenteditable="true"],[role="dialog"]')) return;
    if (['tourOverlay', 'polyModal'].some(modalId => {
      const modal = doc.getElementById(modalId);
      return modal && win?.getComputedStyle(modal).display !== 'none';
    })) return;
    const tool = event.key === 'Escape' ? 'select' : TOOL_DEFINITIONS.find(([, key]) => key.toLowerCase() === event.key.toLowerCase())?.[0];
    if (!tool || readOnly && !['select', 'measure'].includes(tool)) return;
    event.preventDefault(); dispatch({ type: 'tool', tool });
  });
  render(latest, true);
  return {
    render,
    dispose() {
      disposed = true; listeners.forEach(remove => remove()); root.remove(); toolbar.remove();
      if (!canvasWrap.querySelector('.dw-toolbar')) canvasWrap.classList.remove('dw-has-toolbar');
      if (!host.querySelector('.dw-workspace')) host.classList.remove('dw-host');
      drafts.clear();
    },
  };
}
