// Capabilities from VCC are used only against the configured, trusted backend.
export const kitReadOnly = new URLSearchParams(location.search).get('readonly') === '1';

export async function stampDesign(payload) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload.scene3d));
  return { ...payload, snapshotSceneHash: [...new Uint8Array(hash)].map(v => v.toString(16).padStart(2, '0')).join('') };
}

export async function bootKitViewer({ origin, apply, refresh, camera, resize, notify }) {
  document.documentElement.classList.add('kit-readonly');
  const style = document.createElement('style');
  style.textContent = '.kit-readonly #panel,.kit-readonly #fab,.kit-readonly #backdrop,.kit-readonly #houseDirOverlay,.kit-readonly #tourOverlay{display:none!important}.kit-readonly #canvasWrap{width:100%;height:100%;bottom:0!important}.kit-readonly #app{display:block}.kit-readonly #hint{max-width:85%;white-space:normal}';
  document.head.append(style);
  document.querySelectorAll('input,select,textarea,button').forEach(el => { el.disabled = true; });
  const hint = document.getElementById('hint');
  hint.textContent = 'Đang mở thiết kế đã chốt…';
  resize();
  try {
    const data = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { window.removeEventListener('message', receive); reject(Error('Liên kết thiết kế chưa được xác thực hoặc đã hết hạn.')); }, 20000);
      const receive = event => {
        if (event.origin !== origin || event.source !== window.parent || event.data?.type !== 'VCC_PUBLIC_SCENE'
          || event.data.schemaVersion !== 1 || !event.data.scene3d || typeof event.data.scene3d !== 'object') return;
        clearTimeout(timer); window.removeEventListener('message', receive); resolve(event.data);
      };
      window.addEventListener('message', receive);
      window.parent.postMessage({ type: 'VCC_3D_READY', schemaVersion: 1 }, origin);
    });
    if (!apply(data.scene3d)) throw Error(document.getElementById('notice')?.textContent || 'Không khôi phục được scene đã chốt.');
    refresh(); camera('iso'); resize();
    hint.textContent = 'Bản chỉ đọc · Thiết kế đã chốt · Kéo để xoay góc nhìn, cuộn để phóng to.';
    window.parent.postMessage({ type: 'VCC_PUBLIC_SCENE_LOADED', schemaVersion: 1 }, origin);
    return true;
  } catch (error) {
    // Do not display a default/autosaved design as if it were the published one.
    document.querySelector('#canvasWrap canvas')?.setAttribute('hidden', '');
    hint.textContent = error.message;
    hint.setAttribute('role', 'alert');
    notify(error.message, 'warn');
    return false;
  }
}
