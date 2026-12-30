// Correlate acknowledgements with exactly one immutable scene transfer.
// A posted message is only pending. A receiver must explicitly acknowledge it.
const ranks = { pending: 0, received: 1, calculated: 2, frozen: 3 };
const clone = value => JSON.parse(JSON.stringify(value));
const frozen = value => { if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) frozen(v); }); } return value; };

export function createTransferSession({ send, origin, source, idFactory = () => crypto.randomUUID(), clock = () => Date.now(), timeoutMs = 20000, onChange = () => {}, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  if (typeof send !== 'function' || typeof origin !== 'string' || !/^https?:\/\//.test(origin) || !source) throw Error('Transfer requires send, an exact origin and the receiving window.');
  const parsed = new URL(origin);
  if (parsed.origin !== origin) throw Error('Use an exact origin without path.');
  let active = null, peer = null, timer = null, disposed = false, generation = 0;
  const state = () => active ? frozen(clone(active)) : null;
  function stopTimer() { if (timer !== null) { clearTimer(timer); timer = null; } }
  function publish() { const result = state(); try { onChange(result); } catch { /* UI observers cannot fail transport. */ } return result; }
  function timeout() {
    stopTimer();
    if (!active || !['pending', 'received'].includes(active.status)) return;
    active = { ...active, previousStatus: active.status, status: 'error', code: 'TRANSFER_TIMEOUT', message: 'Ứng dụng báo giá chưa xác nhận xong. Thiết kế được giữ; bấm chuyển lại để thử.', updatedAt: clock() }; publish();
  }
  function schedule() {
    stopTimer();
    if (!active || !['pending', 'received'].includes(active.status)) return;
    const wait = typeof timeoutMs === 'number' ? timeoutMs : timeoutMs[active.status];
    const scheduledGeneration = ++generation;
    timer = setTimer(() => { if (scheduledGeneration === generation) timeout(); }, Number.isFinite(wait) && wait > 0 ? wait : 20000);
  }
  return Object.freeze({
    start(payload, options = {}) {
      if (disposed) throw Error('Transfer session is disposed.');
      const hash = options.hash ?? payload?.snapshotSceneHash, id = options.id ?? idFactory();
      if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/i.test(hash) || typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw Error('Transfer requires a valid scene hash and transfer id.');
      const message = clone(payload);
      if (message.snapshotSceneHash && message.snapshotSceneHash !== hash) throw Error('Payload hash does not match the transfer.');
      const target = options.source ?? (typeof source === 'function' ? source() : source);
      if (!target) throw Error('The receiving window is unavailable.');
      stopTimer(); generation++; peer = target;
      active = { transferId: id, snapshotSceneHash: hash, status: 'pending', startedAt: clock(), updatedAt: clock(), message: 'Đã gửi; đang chờ ứng dụng báo giá xác nhận nhận dữ liệu.' };
      publish(); schedule();
      try { send({ ...message, transferId: id, snapshotSceneHash: hash }, origin); }
      catch (error) { stopTimer(); active = { ...active, status: 'error', code: 'TRANSFER_SEND_FAILED', message: error.message || 'Không gửi được dữ liệu.', updatedAt: clock() }; publish(); }
      return state();
    },
    handleMessage(event) {
      const data = event?.data;
      if (disposed || !active || ['error', 'frozen'].includes(active.status) || event.origin !== origin || event.source !== peer
        || data?.type !== 'VCC_3D_ACK' || data.schemaVersion !== 1 || data.transferId !== active.transferId || data.snapshotSceneHash !== active.snapshotSceneHash
        || !['received', 'calculated', 'frozen', 'error'].includes(data.status)) return false;
      if (data.status !== 'error' && ranks[data.status] <= ranks[active.status]) return false;
      // Every successful stage names this exact id/hash; a faster receiver may
      // send calculated before a separately scheduled received notification.
      active = { ...active, status: data.status, updatedAt: clock(), message: typeof data.message === 'string' ? data.message.slice(0, 2000) : ({ received: 'Ứng dụng báo giá đã nhận thiết kế.', calculated: 'Đã tính báo giá theo thiết kế này.', frozen: 'Đã chốt thiết kế này.', error: 'Ứng dụng báo giá từ chối thiết kế.' })[data.status] };
      if (typeof data.quoteId === 'string') active.quoteId = data.quoteId.slice(0, 200);
      if (data.status === 'error') active.code = typeof data.code === 'string' ? data.code.slice(0, 100) : 'TRANSFER_REJECTED';
      schedule(); publish(); return true;
    },
    getState: state,
    cancel(message = 'Đã dừng chờ chuyển thiết kế.') { stopTimer(); generation++; if (active) { active = { ...active, status: 'error', code: 'TRANSFER_CANCELLED', message, updatedAt: clock() }; publish(); } return state(); },
    dispose() { stopTimer(); generation++; disposed = true; peer = null; },
  });
}
