// V1.16 UI regression: node tools/test-v116.mjs [--root=SNAPSHOT] [--output=DIR]
// Shared harness uses dynamic ports and an isolated Chrome profile; artifacts stay in TEMP.
import { createHarness } from './cdp-test-harness.mjs';

let harness;
const results = [];
const check = (name, pass, detail) => {
  results.push({ name, pass: !!pass, detail });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(detail));
};
const run = async (name, task) => {
  try { await task(); } catch (error) { check(name, false, { error: error.message }); }
};
try {
  harness = await createHarness({ initScript: `try { localStorage.setItem('solar3d.tour_done_v1', '1'); } catch {}` });
  const { evalJs } = harness;
  await run('C1 compass presets', async () => {
    const buttons = await evalJs(`Array.from(document.querySelectorAll('#dirPresetsRow .dir-btn'), button => ({
      angle: Number(button.dataset.angle), label: button.textContent.trim()
    }))`);
    check('C1 five named compass presets are available', buttons.length === 5
      && JSON.stringify(buttons.map(button => button.angle).sort((a, b) => a - b)) === JSON.stringify([0, 90, 135, 180, 270])
      && buttons.every(button => button.label.includes(button.angle + '°')), buttons);
  });
  for (const [angle, label] of [[180, 'Nam'], [135, 'Đông Nam']]) {
    await run('C2 compass click ' + angle, async () => {
      const state = await evalJs(`(() => {
        const button = document.querySelector('#dirPresetsRow .dir-btn[data-angle="${angle}"]');
        if (!button) throw new Error('Compass preset missing');
        button.click();
        return { angle: window.__solar.state.houseAngle, range: document.getElementById('angleRange').value,
          label: document.getElementById('angleVal').textContent,
          active: Array.from(document.querySelectorAll('#dirPresetsRow .dir-btn.active'), item => Number(item.dataset.angle)) };
      })()`);
      check(`C2 ${label} preset synchronizes state, label, slider and selection`, state.angle === angle
        && Number(state.range) === angle && state.label.includes(angle + '°') && state.label.includes(label)
        && state.active.length === 1 && state.active[0] === angle, state);
    });
  }
  await run('L1 VCC controls', async () => {
    const controls = await evalJs(`(() => {
      const top = document.getElementById('linkBaoGiaTop'), button = document.getElementById('linkBaoGiaBtn');
      return { topTag: top?.tagName, buttonTag: button?.tagName, href: top?.getAttribute('href'),
        target: top?.target, rel: top?.rel, topHandler: typeof top?.onclick, buttonHandler: typeof button?.onclick,
        buttonText: button?.textContent.trim() };
    })()`);
    const href = new URL(controls.href);
    check('L1 VCC top link retains its destination and safe new-tab attributes', controls.topTag === 'A'
      && href.origin === 'https://baogiacvcc.onrender.com' && href.hash === '#/builder'
      && controls.target === '_blank' && controls.rel.includes('noopener') && controls.rel.includes('noreferrer'), controls);
    check('L2 both VCC controls have transfer handlers without opening an external page', controls.buttonTag === 'BUTTON'
      && controls.topHandler === 'function' && controls.buttonHandler === 'function' && controls.buttonText.includes('VCC'), controls);
  });
  await run('T1 direction overlay toggle', async () => {
    const toggle = await evalJs(`(() => {
      const button = document.getElementById('overlayToggleBtn'), overlay = document.getElementById('houseDirOverlay');
      if (!button || !overlay) throw new Error('Direction overlay controls missing');
      const before = overlay.classList.contains('collapsed');
      button.click();
      const after = overlay.classList.contains('collapsed'), afterLabel = button.textContent;
      button.click();
      return { before, after, restored: overlay.classList.contains('collapsed'), afterLabel, restoredLabel: button.textContent };
    })()`);
    check('T1 two toggle clicks collapse and restore the direction overlay', toggle.after !== toggle.before
      && toggle.restored === toggle.before && toggle.afterLabel !== toggle.restoredLabel, toggle);
  });
  check('E1 no uncaught browser errors', harness.runtimeErrors.length === 0, harness.runtimeErrors);
  await harness.shot('v116.png');
  await harness.artifact('v116-results.json', JSON.stringify(results, null, 2));
  console.log(`V1.16: ${results.filter(result => result.pass).length}/${results.length} PASS`);
  if (results.some(result => !result.pass)) process.exitCode = 1;
} catch (error) {
  console.error('TEST ERROR:', error.stack || error);
  process.exitCode = 1;
} finally {
  await harness?.cleanup();
}
