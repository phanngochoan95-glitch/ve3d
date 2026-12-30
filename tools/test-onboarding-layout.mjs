// Rendered first-launch regression. Uses an isolated browser and actual pointer input.
// node tools/test-onboarding-layout.mjs --output=DIR [--url=https://ve3d.onrender.com/]
import { createHarness } from './cdp-test-harness.mjs';

const results = [];
let harness;
const check = (name, pass, detail) => {
  results.push({ name, pass: !!pass, detail });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(detail));
};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const probe = `(() => {
  const rect = id => document.getElementById(id).getBoundingClientRect().toJSON();
  const card = rect('tourCard'), highlight = rect('tourHighlight');
  const targetId = ['roofOptions', 'autoBtn', 'saveBtn'][Number(document.getElementById('tourStep').textContent.match(/\\d+/)?.[0]) - 1];
  const target = rect(targetId), panel = rect('panel');
  const inside = r => r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
  const button = id => {
    const el = document.getElementById(id), r = el.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { id, rect: r.toJSON(), at: at?.id || at?.tagName, clickable: inside(r) && el.contains(at) };
  };
  const buttons = ['tourSkip','tourNext'].map(button);
  return { step: document.getElementById('tourStep').textContent, viewport: [innerWidth, innerHeight], card, target, highlight, panel,
    inside: inside(card), buttons: buttons.every(b=>b.clickable), buttonDetails: buttons, pageStill: scrollX===0 && scrollY===0,
    follows: Math.abs(highlight.left - Math.max(0, target.left - 6)) <= 2 &&
      Math.abs(highlight.top - Math.max(0, panel.top, target.top - 6)) <= 2 &&
      Math.abs(highlight.right - Math.min(innerWidth, target.right + 6)) <= 2 &&
      Math.abs(highlight.bottom - Math.min(innerHeight, panel.bottom, target.bottom + 6)) <= 2 };
})()`;

try {
  harness = await createHarness({ initScript: '/* Start in the disposable profile without changing stored preferences. */' });
  const { send, evalJs } = harness;
  const until = async (test, label) => {
    const end = Date.now() + 12000;
    while (Date.now() < end) {
      try { if (await test()) return; } catch {}
      await pause(80);
    }
    throw new Error('Timed out waiting for ' + label);
  };
  const click = async id => {
    const point = await evalJs(`(() => {const r=document.getElementById(${JSON.stringify(id)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
  };
  const key = async (key, code, virtual, modifiers = 0) => {
    for (const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: virtual, nativeVirtualKeyCode: virtual, modifiers,
      ...(key === 'Enter' && type === 'keyDown' ? { text: '\r', unmodifiedText: '\r' } : {}) });
  };
  // The profile is disposable. Only this one preference is changed between cases.
  const init = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.removeItem('solar3d.tour_done_v1'); } catch {}`,
  });
  const fresh = async (width, height, reduced = false) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
    const prior = await evalJs('performance.timeOrigin');
    await send('Page.reload');
    await until(() => evalJs(`performance.timeOrigin!==${prior}&&!!window.__solar&&getComputedStyle(document.getElementById('tourOverlay')).display!=='none'`), 'automatic first-launch guide');
    await pause(1200); // Observe the final position after the previous smooth-scroll implementation settles.
  };
  const cases = [
    ['desktop',1280,720], ['in-app',730,877], ['mobile',390,844],
    ['narrow',320,568], ['landscape',844,390], ['reduced-motion',390,844,true],
  ];
  for (const [name,width,height,reduced] of cases) {
    await fresh(width,height,reduced);
    const sceneBefore = await evalJs('JSON.stringify(window.__solar.collectState())');
    for (let step = 1; step <= 3; step++) {
      const geometry = await evalJs(probe);
      check(name + ' step ' + step + ' visible, clickable and aligned',
        geometry.step === `BƯỚC ${step}/3` && geometry.inside && geometry.buttons && geometry.follows && geometry.pageStill, geometry);
      if (step === 1 || step === 3) await harness.shot(name + '-step-' + step + '.png');
      if (geometry.buttons) await click('tourNext');
      else {
        // Continue diagnosis through the keyboard when the broken UI is off-screen.
        await evalJs(`document.getElementById('tourNext').focus({preventScroll:true})`);
        await key('Enter','Enter',13);
      }
      await pause(1000);
    }
    const end = await evalJs(`({closed:getComputedStyle(document.getElementById('tourOverlay')).display==='none',stored:localStorage.getItem('solar3d.tour_done_v1'),same:JSON.stringify(window.__solar.collectState())===${JSON.stringify(sceneBefore)}})`);
    check(name + ' completes without changing the design', end.closed && end.stored === '1' && end.same, end);
  }
  await evalJs(`document.getElementById('surveyStart').click()`);
  await pause(650);
  await fresh(730,877);
  check('restored survey is present in the first-launch reproduction',await evalJs(`!!window.__solar.state.survey`));
  for(let step=1;step<=3;step++) {
    const geometry=await evalJs(probe);
    check('restored survey step '+step+' stays visible and clickable',geometry.step===`BƯỚC ${step}/3` && geometry.inside && geometry.buttons && geometry.follows && geometry.pageStill,geometry);
    await harness.shot('survey-step-'+step+'.png');
    if(geometry.buttons)await click('tourNext');
    else {await evalJs(`document.getElementById('tourNext').focus({preventScroll:true})`);await key('Enter','Enter',13);}
    await pause(500);
  }
  await fresh(1280,720);
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  await pause(650);
  let geometry = await evalJs(probe);
  check('open guide follows desktop to mobile resize',geometry.inside && geometry.buttons && geometry.follows,geometry);
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  await pause(650);
  geometry = await evalJs(probe);
  check('open guide follows mobile to desktop resize',geometry.inside && geometry.buttons && geometry.follows,geometry);

  await evalJs(`document.getElementById('panel').scrollTop+=90`);
  await pause(150);
  geometry = await evalJs(probe);
  check('spotlight follows panel scroll',geometry.inside && geometry.buttons && geometry.follows,geometry);
  await evalJs(`document.getElementById('tourNext').focus({preventScroll:true})`);
  await key('Tab','Tab',9);
  check('Tab stays inside guide',await evalJs(`document.activeElement.id==='tourSkip'`));
  await key('Tab','Tab',9,8);
  check('Shift+Tab stays inside guide',await evalJs(`document.activeElement.id==='tourNext'`));
  await key('Escape','Escape',27);
  check('Escape closes guide',await evalJs(`getComputedStyle(document.getElementById('tourOverlay')).display==='none'`));

  await fresh(390,844);
  geometry = await evalJs(probe);
  if (geometry.buttons) await click('tourSkip');
  check('Skip is clickable and saves dismissal',geometry.buttons && await evalJs(`getComputedStyle(document.getElementById('tourOverlay')).display==='none'&&localStorage.getItem('solar3d.tour_done_v1')==='1'`));
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.result.identifier});
  const prior = await evalJs('performance.timeOrigin');
  await send('Page.reload');
  await until(()=>evalJs(`performance.timeOrigin!==${prior}&&!!window.__solar`),'returning visit');
  await pause(1300);
  check('returning visitor does not see the guide again',await evalJs(`getComputedStyle(document.getElementById('tourOverlay')).display==='none'`));
  check('no uncaught browser errors',harness.runtimeErrors.length===0,harness.runtimeErrors);
} catch (error) {
  check('runner completed',false,{error:error.stack||error.message});
} finally {
  if (harness) {
    await harness.artifact('onboarding-results.json',JSON.stringify(results,null,2));
    await harness.cleanup();
  }
  console.log(`Onboarding layout ${results.filter(r=>r.pass).length}/${results.length} PASS`);
  if (results.some(r=>!r.pass)) process.exitCode=1;
}
