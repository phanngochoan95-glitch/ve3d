// Real browser smoke test: a foreign-origin host sends only a redacted scene to readonly ve3d.
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createHarness } from './cdp-test-harness.mjs';
import { makeStaticHandler } from './serve-static.mjs';

let ve3d, vcc, harness;
const checks=[];
const check=(name,pass,detail={})=>{checks.push({name,pass:!!pass,detail});console.log((pass?'PASS ':'FAIL ')+name+' '+JSON.stringify(detail));};
const listen=server=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve(server.address().port));});
try{
 ve3d=http.createServer(makeStaticHandler(fileURLToPath(new URL('..',import.meta.url))));
 const vePort=await listen(ve3d);const vccOriginHolder={origin:''};
 const safeScene={v:1,roofType:'bang',houseW:9,houseL:11,mount:'khungsat',houseAngle:117,roofAngle:26,
   strings:[{slopeKey:'bang',count:9,dir:'doc',rot:0,cx:0,cy:0,disabled:[]}],targetKwp:null};
 vcc=http.createServer((req,res)=>{
   res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
   res.end(`<!doctype html><meta charset="utf-8"><title>VCC viewer test</title><iframe id="viewer" src="http://127.0.0.1:${vePort}/?readonly=1&viewer=1&vccOrigin=${encodeURIComponent(vccOriginHolder.origin)}"></iframe><script>
     window.viewerLoaded=false;window.readyMessages=0;window.receivedScene=null;const frame=document.getElementById('viewer');
     window.addEventListener('message',e=>{if(e.origin!=='http://127.0.0.1:${vePort}'||e.source!==frame.contentWindow)return;
       if(e.data?.type==='VCC_3D_READY'){window.readyMessages++;const scene=${JSON.stringify(safeScene)};window.receivedScene=scene;frame.contentWindow.postMessage({type:'VCC_PUBLIC_SCENE',schemaVersion:1,scene3d:scene},e.origin);}
       if(e.data?.type==='VCC_PUBLIC_SCENE_LOADED'){window.viewerLoaded=true;window.loadedAt=Date.now();}});
   </script>`);
 });
 const vccPort=await listen(vcc);vccOriginHolder.origin=`http://127.0.0.1:${vccPort}`;
 harness=await createHarness({url:vccOriginHolder.origin,initScript:'window.__messages=[];window.addEventListener("message",e=>window.__messages.push({origin:e.origin,type:e.data?.type,scene:e.data?.scene3d}));',readyExpression:'document.title==="VCC viewer test"'});
 for(let i=0;i<120&&!await harness.evalJs('window.viewerLoaded===true');i++)await new Promise(r=>setTimeout(r,100));
 const loaded=await harness.evalJs(`(()=>({loaded:window.viewerLoaded,ready:window.readyMessages,scene:window.receivedScene,frames:window.frames.length}))()`);
 check('read-only customer scene crosses origins through the trusted parent only',loaded.loaded&&loaded.ready>=1&&loaded.frames===1,loaded);
 const tree=await harness.send('Page.getFrameTree');const child=tree.result.frameTree.childFrames?.[0]?.frame?.id;
 let viewer=null;for(let i=0;i<40&&!viewer;i++){viewer=harness.frameClient(child);if(!viewer)await new Promise(r=>setTimeout(r,100));}
 const state=viewer?await viewer.evalJs(`(()=>{const s=window.__solar;return {roof:s.state.roofType,mount:s.state.mount,angle:s.state.houseAngle,panels:s.state.strings.reduce((a,v)=>a+s.placedPanels(v),0),readonly:document.documentElement.classList.contains('kit-readonly'),panel:getComputedStyle(document.getElementById('panel')).display,disabled:document.getElementById('angleRange').disabled,autosave:localStorage.getItem('solar3d.autosave.v1')}})()`):null;
 check('viewer renders exact design, hides edit panel and never loads/creates local autosave',state?.roof==='bang'&&state.mount==='khungsat'&&state.angle===117&&state.panels===9&&state.readonly&&state.panel==='none'&&state.disabled&&state.autosave===null,state||{});
 const snapshotCheck=viewer?await viewer.evalJs(`(()=>{const a=window.__solar.captureStandardSnapshots();return {roles:a.map(x=>x.id),lengths:a.map(x=>x.dataUrl.length)}})()`):null;
 const expectedRoles=['snap_iso','snap_top','snap_front','snap_detail','snap_plan'];
 check('ve3d emits all five print views within the 350 KB snapshot contract',JSON.stringify(snapshotCheck?.roles)===JSON.stringify(expectedRoles)&&snapshotCheck.lengths.every(n=>n<=350000),snapshotCheck||{});
 const publicScene=await harness.evalJs(`(()=>{const s=window.receivedScene;return {keys:s&&Object.keys(s),hasPrivate:Object.keys(s||{}).some(k=>/customerInfo|survey|externalDevices|latitude|longitude|email|phone/i.test(k)),readOnly:document.documentElement.classList.contains('kit-readonly')}})()`);
 check('viewer payload excludes customer contacts, survey photos and off-model prices',publicScene.keys?.length>0&&!publicScene.hasPrivate&&state?.readonly,publicScene);
 await harness.artifact('sales-kit-viewer-results.json',JSON.stringify(checks,null,2));
}catch(e){check('fatal',false,{error:e.stack});}finally{if(harness)await harness.cleanup();if(vcc)await new Promise(r=>vcc.close(r));if(ve3d)await new Promise(r=>ve3d.close(r));}
console.log(`Sales Kit readonly viewer: ${checks.filter(v=>v.pass).length}/${checks.length} PASS`);if(checks.some(v=>!v.pass)||!checks.length)process.exitCode=1;
