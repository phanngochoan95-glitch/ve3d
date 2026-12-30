// Owner capability stays in a header. Never put it in API query strings or a
// customer/public share link. Workspace creation uses VCC's existing admin UI.
export function createVccProjectCloud({ apiOrigin, workspaceId, ownerToken, fetchImpl = fetch } = {}) {
  const url = new URL(apiOrigin);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== apiOrigin || !/^[a-f0-9]{32}$/.test(workspaceId || '') || !/^[A-Za-z0-9_-]{43}$/.test(ownerToken || '')) throw Error('Thông tin kết nối kho dự án không hợp lệ.');
  const base = apiOrigin + '/api/design-projects/workspaces/' + workspaceId;
  async function request(path = '', options = {}) {
    let response;
    try { response = await fetchImpl(base + path, { ...options, cache: 'no-store', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json', 'X-Design-Project-Token': ownerToken } }); }
    catch { throw Object.assign(Error('Không kết nối được kho dự án. Bản trên máy được giữ nguyên.'), { code: 'CLOUD_FAILED' }); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 404 && data.detail?.code === 'PROJECT_NOT_FOUND') return null;
      const detail = data.detail;
      throw Object.assign(Error((typeof detail === 'string' ? detail : detail?.message) || 'Kho dự án chưa xác nhận dữ liệu.'), { code: detail?.code || (response.status === 409 ? 'PROJECT_CONFLICT' : 'CLOUD_FAILED') });
    }
    return data;
  }
  const path = projectId => { if (!/^[A-Za-z0-9_-]{1,100}$/.test(projectId || '')) throw Error('Mã dự án không hợp lệ.'); return '/projects/' + projectId; };
  return Object.freeze({
    async read({ projectId }) { return request(path(projectId)); },
    async write({ project, expectedVersion }) { return request(path(project.id), { method: 'PUT', body: JSON.stringify({ project, expectedVersion }) }); },
    async list() { return (await request()).projects; },
  });
}
