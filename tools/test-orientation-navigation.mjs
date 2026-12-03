// Regression: partial arrays can change orientation; malformed shared fragments are removed without reload.
// node tools/test-orientation-navigation.mjs [--root=SNAPSHOT] [--output=DIR]
import { createHarness } from './cdp-test-harness.mjs';
import { probeExpression, scenarioExpression } from './geometry-test-probe.mjs';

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
  harness = await createHarness({ initScript: `(() => {
    try { localStorage.setItem('solar3d.tour_done_v1', '1'); } catch {}
    if (new URLSearchParams(location.search).has('blockAuto')) {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key === 'solar3d.autosave.v1') throw new DOMException('Test blocked autosave', 'SecurityError');
        return setItem.call(this, key, value);
      };
    }
  })();` });
  const { evalJs, send } = harness;
  const frames = () => evalJs('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  const angle = async value => {
    await evalJs(`(()=>{const e=document.getElementById('angleRange');e.value=${JSON.stringify(String(value))};
      e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    await frames();
  };
  const direction = async value => {
    await evalJs(`document.querySelector('#dirOptions [data-v="${value}"]').click();true`);
    await frames();
    const state = await evalJs(`(()=>{const s=window.__solar.state.strings[0];return {dir:s.dir,count:s.count,disabled:s.disabled};})()`);
    const geometry = await evalJs(probeExpression);
    return { ...state, panels: geometry.panels, placed: geometry.placed, badCorners: geometry.badCorners, nonFinite: geometry.nonFinite };
  };
  const selectFirst = () => evalJs(`(()=>{const S=window.__solar;S.state.selectedId=S.state.strings[0].id;S.refreshAll();return true;})()`);
  for (const [value, expected] of [[92, 32], [124, 18]]) {
    await run('A1 auto direction improves partial capacity at ' + value, async () => {
      await evalJs(scenarioExpression({ roofType: 'bang', mount: 'khungsat', houseW: 10, houseL: 12.5,
        houseAngle: 0, strings: [{ slopeKey: 'bang', count: 36, dir: 'doc', rot: 0, cx: 0, cy: 0, disabled: [] }] }, false));
      await selectFirst();
      const start = await evalJs(probeExpression);
      await angle(value);
      const state = await evalJs(`(()=>{const S=window.__solar,s=S.state.strings[0];return {dir:s.dir,count:s.count,
        active:document.querySelector('#dirOptions .opt.active')?.dataset.v,list:document.getElementById('stringList').textContent,
        notice:document.getElementById('notice').textContent};})()`);
      const m = await evalJs(probeExpression);
      check('A1 auto uses better partial orientation at ' + value, start.panels === 36 && state.dir === 'ngang'
        && state.count === 36 && m.panels === expected && m.placed === expected && m.panels < state.count
        && m.badCorners === 0 && m.nonFinite === 0 && state.active === 'ngang' && state.list.includes('(ngang)')
        && !state.notice.includes('giữ đủ 36'), { ...state, panels: m.panels, badCorners: m.badCorners });
      await angle(90);
      const restored = await evalJs(probeExpression);
      check('A2 auto path ' + value + ' to90 restores36 without rebuilding array', restored.panels === 36
        && restored.placed === 36 && restored.badCorners === 0
        && await evalJs('window.__solar.state.strings.length===1&&window.__solar.state.strings[0].count===36'),
      { panels: restored.panels, placed: restored.placed, badCorners: restored.badCorners });
    });
  }
  await run('A3 automatic direction never picks worse or tied capacity', async () => {
    await evalJs(scenarioExpression({ roofType: 'bang', mount: 'khungsat', houseW: 4, houseL: 30,
      houseAngle: 0, strings: [{ slopeKey: 'bang', count: 36, dir: 'doc', rot: 0, cx: 0, cy: 0, disabled: [] }] }, false));
    await selectFirst();
    await angle(92);
    const better = await evalJs('({dir:window.__solar.state.strings[0].dir,placed:window.__solar.placedPanels(window.__solar.state.strings[0])})');
    await angle(124);
    const tie = await evalJs(`(()=>{const S=window.__solar;for(let i=0;i<3;i++)S.buildHouse();return {dir:S.state.strings[0].dir,
      placed:S.placedPanels(S.state.strings[0]),count:S.state.strings[0].count};})()`);
    const m = await evalJs(probeExpression);
    check('A3 current direction wins over worse capacity and ties stay stable', better.dir === 'doc' && better.placed === 25
      && tie.dir === 'doc' && tie.placed === 2 && tie.count === 36 && m.panels === 2 && m.badCorners === 0,
    { better, tie, badCorners: m.badCorners });
  });
  await run('A4 disabled metadata outside temporary capacity prevents auto remapping', async () => {
    await evalJs(scenarioExpression({ roofType: 'bang', mount: 'khungsat', houseW: 4, houseL: 30,
      houseAngle: 0, strings: [{ slopeKey: 'bang', count: 36, dir: 'doc', rot: 0, cx: 0, cy: 0, disabled: [35] }] }, false));
    await selectFirst();
    await angle(90);
    const partial = await evalJs(`(()=>{const S=window.__solar,s=S.state.strings[0];return {dir:s.dir,count:s.count,
      disabled:s.disabled,placed:S.placedPanels(s)};})()`);
    await angle(0);
    const m = await evalJs(probeExpression);
    check('A4 hidden disabled ID keeps original layout and recovers35 active panels', partial.dir === 'doc' && partial.count === 36
      && partial.disabled.includes(35) && partial.placed === 25 && m.panels === 35 && m.badCorners === 0,
    { partial, panels: m.panels, badCorners: m.badCorners });
  });
  await run('O1 arbitrary-angle direction changes retain requested count', async () => {
    await evalJs(scenarioExpression({ roofType: 'bang', mount: 'khungsat', houseW: 10.5, houseL: 11,
      houseAngle: 90, strings: [{ slopeKey: 'bang', count: 36, dir: 'ngang', rot: 0, cx: 0, cy: 0, disabled: [] }] }, false));
    await selectFirst();
    const before = await evalJs(probeExpression);
    check('O1 fixture starts with all 36 panels at 90deg', before.panels === 36 && before.badCorners === 0,
      { panels: before.panels, badCorners: before.badCorners });
    for (const value of [92, 124, 0, 90]) {
      await angle(value);
      for (const dir of ['doc', 'ngang']) {
        const m = await direction(dir);
        check(`O2 direction=${dir} at houseAngle=${value}`, m.dir === dir && m.count === 36 && m.placed > 0
          && (![92, 124].includes(value) || m.placed < 36)
          && m.panels === m.placed && m.badCorners === 0 && m.nonFinite === 0, m);
      }
    }
    const after = await evalJs(probeExpression);
    check('O3 returning to 90deg restores all 36 without re-adding array', after.panels === 36 && after.placed === 36
      && after.badCorners === 0 && await evalJs('window.__solar.state.strings.length===1'),
    { panels: after.panels, placed: after.placed, badCorners: after.badCorners });
  });
  await run('O4 disabled panel IDs survive partial orientation changes', async () => {
    await evalJs(scenarioExpression({ roofType: 'bang', mount: 'khungsat', houseW: 10.5, houseL: 11,
      houseAngle: 90, strings: [{ slopeKey: 'bang', count: 36, dir: 'ngang', rot: 0, cx: 0, cy: 0, disabled: [35] }] }, false));
    await selectFirst();
    await angle(124);
    const during = await direction('doc');
    await direction('ngang');
    await angle(90);
    const after = await evalJs(probeExpression);
    const metadata = await evalJs('window.__solar.collectState().strings[0]');
    check('O4 disabled panel35 retained while outside temporary capacity', during.dir === 'doc' && during.count === 36
      && during.disabled.includes(35) && metadata.disabled.includes(35) && after.panels === 35 && after.badCorners === 0,
    { during, after: { panels: after.panels, badCorners: after.badCorners }, disabled: metadata.disabled });
  });
  await run('O5 direction change still rejects collisions', async () => {
    await evalJs(scenarioExpression({ roofType: 'bang', mount: 'apmai',
      strings: [{ slopeKey: 'bang', count: 1, dir: 'doc', rot: 0, cx: 0, cy: 0, disabled: [] },
        { slopeKey: 'bang', count: 1, dir: 'doc', rot: 0, cx: 1.5, cy: 0, disabled: [] }] }, false));
    await selectFirst();
    const before = await evalJs('JSON.stringify(window.__solar.collectState().strings)');
    const m = await direction('ngang');
    const unchanged = before === await evalJs('JSON.stringify(window.__solar.collectState().strings)');
    check('O5 colliding orientation is rejected without moving arrays', m.dir === 'doc' && unchanged && m.panels === 2 && m.badCorners === 0, { ...m, unchanged });
  });
  await run('O6 direction change still rejects zero capacity', async () => {
    await evalJs(scenarioExpression({ roofType: 'ton', mount: 'apmai', houseW: 4, houseL: 4, roofAngle: 10,
      strings: [{ slopeKey: 'trai', count: 1, dir: 'ngang', rot: 0, cx: 0, cy: 0, disabled: [] }] }, false));
    await selectFirst();
    const capacity = await evalJs(`window.__solar.layoutSlots(1,'doc',window.__solar.getSlopes().find(s=>s.key==='trai')).capacity`);
    const before = await evalJs('JSON.stringify(window.__solar.collectState().strings)');
    const m = await direction('doc');
    const unchanged = before === await evalJs('JSON.stringify(window.__solar.collectState().strings)');
    check('O6 empty candidate is rejected without losing current panel', capacity === 0 && m.dir === 'ngang' && unchanged && m.panels === 1 && m.badCorners === 0,
      { ...m, capacity, unchanged });
  });

  // Let pending history/autosave settle before asserting that fragment-only navigation does not write it.
  await evalJs('new Promise(resolve=>setTimeout(resolve,550))');
  await evalJs(`(()=>{history.replaceState({test:'same-document'},'',location.pathname+'?keep=orientation-test');
    window.__navigationSentinel={token:'same-document'};
    window.__navigationBefore={scene:JSON.stringify(window.__solar.collectState()),auto:localStorage.getItem('solar3d.autosave.v1'),
      timeOrigin:performance.timeOrigin,path:location.pathname,search:location.search};return true;})()`);
  const preserved = () => evalJs(`(()=>{const b=window.__navigationBefore;return {hash:location.hash,
    sameScene:JSON.stringify(window.__solar.collectState())===b.scene,
    sameAuto:localStorage.getItem('solar3d.autosave.v1')===b.auto,
    sameDocument:window.__navigationSentinel?.token==='same-document'&&performance.timeOrigin===b.timeOrigin,
    samePath:location.pathname===b.path&&location.search===b.search,state:history.state};})()`);
  for (const [label, fragment] of [
    ['malformed URI', '#d=%E0%A4%A'], ['invalid JSON', '#d=%7B'], ['null', '#d=null'],
    ['array', '#d=%5B%5D'], ['empty object', '#d=%7B%7D'], ['empty payload', '#d='],
  ]) {
    await run('N1 ' + label, async () => {
      await evalJs(`new Promise(resolve=>{window.addEventListener('hashchange',()=>setTimeout(resolve,0),{once:true});
        location.hash=${JSON.stringify(fragment)};history.replaceState({test:'same-document'},'',location.href);})`);
      const m = await preserved();
      check('N1 same-tab removes ' + label, m.hash === '' && m.sameScene && m.sameAuto && m.sameDocument
        && m.samePath && m.state?.test === 'same-document', m);
    });
  }
  await run('N2 non-scene and valid fragments remain unchanged', async () => {
    const differentScene = await evalJs(`(()=>{const S=window.__solar;
      return '#d='+encodeURIComponent(JSON.stringify({...S.collectState(),houseW:S.state.houseW===13?14:13}));})()`);
    for (const fragment of ['#notes', differentScene]) {
      await evalJs(`new Promise(resolve=>{window.addEventListener('hashchange',()=>setTimeout(resolve,0),{once:true});location.hash=${JSON.stringify(fragment)};})`);
      const m = await preserved();
      check('N2 preserves ' + (fragment === '#notes' ? 'ordinary fragment' : 'valid scene fragment'), m.hash === fragment
        && m.sameScene && m.sameAuto && m.sameDocument && m.samePath,
      { ...m, hash: m.hash.startsWith('#d=') ? '#d=<valid scene>' : m.hash });
    }
  });
  await run('N3 Back/Forward validates malformed history entry without reload', async () => {
    await evalJs(`(()=>{history.replaceState({step:'base'},'',location.pathname+location.search);
      history.pushState({step:'invalid'},'','#d=%E0%A4%A');history.pushState({step:'next'},'','#notes');return true;})()`);
    await evalJs(`new Promise(resolve=>{window.addEventListener('popstate',()=>setTimeout(resolve,0),{once:true});history.back();})`);
    const back = await preserved();
    check('N3 Back sanitizes invalid entry and preserves its history.state', back.hash === '' && back.state?.step === 'invalid'
      && back.sameScene && back.sameAuto && back.sameDocument && back.samePath, back);
    await evalJs(`new Promise(resolve=>{window.addEventListener('popstate',()=>setTimeout(resolve,0),{once:true});history.forward();})`);
    const forward = await preserved();
    check('N3 Forward retains ordinary fragment and scene', forward.hash === '#notes' && forward.state?.step === 'next'
      && forward.sameScene && forward.sameAuto && forward.sameDocument && forward.samePath, forward);
  });
  await run('N4 Copy then edit still drops stale share snapshot', async () => {
    const copied = await evalJs(`(()=>{document.getElementById('shareBtn').click();return location.hash.startsWith('#d=');})()`);
    await angle(91);
    check('N4 copy snapshot removed immediately after edit', copied && await evalJs('location.hash===""'), { copied, hash: await evalJs('location.hash') });
  });

  const navigate = async url => {
    const previous = await evalJs('performance.timeOrigin');
    await send('Page.navigate', { url });
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      try { if (await evalJs(`performance.timeOrigin!==${previous}&&document.readyState==='complete'&&!!window.__solar`)) return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 80));
    }
    throw new Error('Navigation did not finish');
  };
  await run('N5 legacy valid scene still restores at boot', async () => {
    const scene = { roofType: 'bang', houseW: 13, houseL: 12, mount: 'apmai', strings: [] };
    const url = new URL(harness.url); url.search = '?case=validboot'; url.hash = 'd=' + encodeURIComponent(JSON.stringify(scene));
    await navigate(url.toString());
    const m = await evalJs(`(()=>{const auto=JSON.parse(localStorage.getItem('solar3d.autosave.v1'));return {
      w:window.__solar.state.houseW,l:window.__solar.state.houseL,roof:window.__solar.state.roofType,
      hash:location.hash,autoW:auto.houseW,autoL:auto.houseL};})()`);
    check('N5 valid legacy scene restores before saved hash is removed', m.w === 13 && m.l === 12 && m.roof === 'bang'
      && m.hash === '' && m.autoW === 13 && m.autoL === 12, m);
  });
  for (const [index, fragment] of ['#d=%E0%A4%A', '#d=%7B%7D', '#d='].entries()) {
    await run('N6 invalid boot fragment falls back to autosave', async () => {
      // The previous document may still have its initial debounced autosave pending.
      await evalJs('new Promise(resolve=>setTimeout(resolve,550))');
      await evalJs(`localStorage.setItem('solar3d.autosave.v1',JSON.stringify({...window.__solar.collectState(),houseW:14}));true`);
      const url = new URL(harness.url); url.search = '?case=invalidboot&test=' + index; url.hash = fragment;
      await navigate(url.toString());
      const m = await evalJs('({w:window.__solar.state.houseW,hash:location.hash,search:location.search})');
      check('N6 invalid boot ' + fragment + ' removed; autosave restored', m.w === 14 && m.hash === '' && m.search === url.search, m);
    });
  }
  await run('N7 valid boot keeps rescue hash when autosave is blocked', async () => {
    await evalJs('new Promise(resolve=>setTimeout(resolve,550))');
    const scene = { roofType: 'bang', houseW: 15, houseL: 12, mount: 'apmai', strings: [] };
    const url = new URL(harness.url); url.search = '?case=validblocked&blockAuto=1';
    url.hash = 'd=' + encodeURIComponent(JSON.stringify(scene));
    await navigate(url.toString());
    await evalJs('new Promise(resolve=>setTimeout(resolve,550))');
    const m = await evalJs('({w:window.__solar.state.houseW,l:window.__solar.state.houseL,hash:location.hash})');
    check('N7 blocked autosave preserves restored scene and rescue hash', m.w === 15 && m.l === 12 && m.hash === url.hash,
      { ...m, hash: m.hash.startsWith('#d=') ? '#d=<rescue>' : m.hash });
    await evalJs(`(()=>{history.replaceState({blocked:true},'',location.href);window.__blockedBefore={
      scene:JSON.stringify(window.__solar.collectState()),auto:localStorage.getItem('solar3d.autosave.v1'),origin:performance.timeOrigin};return true;})()`);
    await evalJs(`new Promise(resolve=>{window.addEventListener('hashchange',()=>setTimeout(resolve,0),{once:true});
      location.hash='#d=%7B';history.replaceState({blocked:true},'',location.href);})`);
    const after = await evalJs(`(()=>{const b=window.__blockedBefore;return {hash:location.hash,query:location.search,
      sameScene:JSON.stringify(window.__solar.collectState())===b.scene,sameAuto:localStorage.getItem('solar3d.autosave.v1')===b.auto,
      sameDocument:performance.timeOrigin===b.origin,state:history.state};})()`);
    check('N8 invalid same-tab hash removed even when autosave is blocked', after.hash === '' && after.query === url.search
      && after.sameScene && after.sameAuto && after.sameDocument && after.state?.blocked === true, after);
  });
  await run('N9 history replacement failure leaves scene and permits retry', async () => {
    await evalJs(`(()=>{document.getElementById('notice').textContent='';window.__retryBefore={
      scene:JSON.stringify(window.__solar.collectState()),origin:performance.timeOrigin};window.__nativeReplace=history.replaceState;
      history.replaceState=function(){throw new DOMException('Test blocked history','SecurityError')};return true;})()`);
    try {
      await evalJs(`new Promise(resolve=>{window.addEventListener('hashchange',()=>setTimeout(resolve,0),{once:true});location.hash='#d=%E0%A4%A';})`);
      const m = await evalJs(`(()=>{const b=window.__retryBefore;return {hash:location.hash,
        sameScene:JSON.stringify(window.__solar.collectState())===b.scene,sameDocument:performance.timeOrigin===b.origin,
        notice:document.getElementById('notice').textContent};})()`);
      check('N9 failed replaceState does not claim removal or change scene', m.hash === '#d=%E0%A4%A' && m.sameScene
        && m.sameDocument && !m.notice.includes('đã bỏ'), m);
    } finally {
      await evalJs(`(()=>{history.replaceState=window.__nativeReplace;delete window.__nativeReplace;
        window.dispatchEvent(new HashChangeEvent('hashchange'));return true;})()`);
    }
    check('N9 retry removes invalid fragment after history permission returns', await evalJs('location.hash===""'), { hash: await evalJs('location.hash') });
  });
  check('E1 no uncaught browser errors', harness.runtimeErrors.length === 0, harness.runtimeErrors);
  await harness.artifact('orientation-navigation-results.json', JSON.stringify(results, null, 2));
  console.log(`Orientation/navigation: ${results.filter(r => r.pass).length}/${results.length} PASS`);
  if (results.some(r => !r.pass)) process.exitCode = 1;
} catch (error) {
  console.error('TEST ERROR:', error.stack || error);
  process.exitCode = 1;
} finally {
  await harness?.cleanup();
}
