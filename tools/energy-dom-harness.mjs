// Synthetic DOM integration only: executes the real app module and Three.js
// geometry with a no-op renderer. No browser, CSS layout, GPU or pixels tested.
// Optional test dependency, outside the application: happy-dom@21.0.4.
import {registerHooks} from 'node:module';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

export async function bootEnergyDOM() {
  const dependency=process.env.SOLAR3D_DOM_PATH||path.join(process.env.LOCALAPPDATA||'', 'Solar3D-Energy-Checks/node_modules/happy-dom/lib/index.js');
  const {Window}=await import(pathToFileURL(dependency).href);
  const window=new Window({url:'http://127.0.0.1:8148/?roof=ton&panels=9&kwp=5.58&pvModel=longi-620',width:1280,height:900,
    settings:{enableJavaScriptEvaluation:false,disableJavaScriptFileLoading:true,disableCSSFileLoading:true,
      enableCSSFileLoading:false,enableImageFileLoading:false,enableIframePageLoading:false}});
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const source=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].find(m=>/type="module"/.test(m[1]))?.[2];
  assert.ok(source,'real inline application module missing');
  window.document.write(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,''));
  window.localStorage.setItem('solar3d.tour_done_v1','1');
  window.localStorage.setItem('solar3d.onboard_dismissed_v1','1');
  // The isolated fixture accepts its own geometry changes; no user dialog runs.
  window.confirm=()=>true;
  for(const name of ['document','location','localStorage','history','MutationObserver','ResizeObserver','HTMLElement','HTMLCanvasElement','Event','MouseEvent','KeyboardEvent','PointerEvent','ProgressEvent'])globalThis[name]=name==='document'?window.document:window[name];
  globalThis.window=window;globalThis.self=globalThis;
  Object.defineProperty(globalThis,'navigator',{value:window.navigator,configurable:true});
  globalThis.matchMedia=window.matchMedia.bind(window);
  globalThis.getComputedStyle=window.getComputedStyle.bind(window);
  globalThis.devicePixelRatio=1;
  const pending=new Set(),nativeSetTimeout=globalThis.setTimeout,nativeClearTimeout=globalThis.clearTimeout;
  globalThis.setTimeout=(fn,delay,...args)=>{const timer=nativeSetTimeout(()=>{pending.delete(timer);fn(...args);},delay);timer.unref?.();pending.add(timer);return timer;};
  globalThis.clearTimeout=timer=>{pending.delete(timer);nativeClearTimeout(timer);};
  globalThis.requestAnimationFrame=fn=>setTimeout(()=>fn(performance.now()),0);
  globalThis.cancelAnimationFrame=globalThis.clearTimeout;
  const rect={x:0,y:0,left:0,top:0,width:1000,height:600,right:1000,bottom:600,toJSON(){return this;}};
  window.HTMLElement.prototype.getBoundingClientRect=function(){return {...rect};};
  for(const key of ['clientWidth','offsetWidth'])Object.defineProperty(window.HTMLElement.prototype,key,{get(){return 1000;},configurable:true});
  for(const key of ['clientHeight','offsetHeight'])Object.defineProperty(window.HTMLElement.prototype,key,{get(){return 600;},configurable:true});
  const context=new Proxy({measureText:text=>({width:String(text).length*6}),createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},
    {get:(obj,key)=>key in obj?obj[key]:()=>{}});
  window.HTMLCanvasElement.prototype.getContext=()=>context;
  window.HTMLCanvasElement.prototype.setPointerCapture=function(){};
  window.HTMLCanvasElement.prototype.releasePointerCapture=function(){};
  window.HTMLCanvasElement.prototype.hasPointerCapture=()=>false;
  globalThis.createImageBitmap=async blob=>{
    const bytes=Buffer.from(await blob.arrayBuffer());assert.equal(bytes.subarray(1,4).toString(),'PNG');
    return {width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),close(){}};
  };
  const nativeFetch=globalThis.fetch;
  globalThis.fetch=async(input,options)=>{
    const url=typeof input==='string'?input:input.url;
    if(url?.startsWith('file:')){const bytes=await readFile(new URL(url));return new Response(bytes,{headers:{'content-length':String(bytes.length)}});}
    return nativeFetch(input,options);
  };
  const threeURL=new URL('../vendor/three/three.module.js',import.meta.url).href;
  const moduleURL=new URL('../energy-dom-app-fixture.mjs',import.meta.url).href;
  const fakeThree='solar3d:dom-three';
  registerHooks({
    resolve(specifier,context,next){
      if(specifier==='three')return {url:fakeThree,shortCircuit:true};
      if(specifier.startsWith('three/addons/'))return next(new URL('../vendor/three/addons/'+specifier.slice(13),import.meta.url).href,context);
      if(specifier===moduleURL)return {url:moduleURL,shortCircuit:true};
      return next(specifier,context);
    },
    load(url,context,next){
      if(url===moduleURL)return {format:'module',source,shortCircuit:true};
      if(url===fakeThree)return {format:'module',shortCircuit:true,source:`
        export * from ${JSON.stringify(threeURL)};
        export class WebGLRenderer {
          constructor(){this.domElement=document.createElement('canvas');this.shadowMap={};this.info={memory:{geometries:0,textures:0}};this.clippingPlanes=[];this.localClippingEnabled=false;this.toneMapping=0;this.toneMappingExposure=1;this.ratio=1;}
          setPixelRatio(r){this.ratio=r;} getPixelRatio(){return this.ratio;}
          setSize(w,h){this.domElement.width=w;this.domElement.height=h;}
          getSize(v){return v.set(this.domElement.width,this.domElement.height);}
          setAnimationLoop(fn){this.loop=fn;}
          render(scene,camera){scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);}
          dispose(){} forceContextLoss(){}
        }`};
      return next(url,context);
    }
  });
  const waitFor=async(predicate,label,timeout=12000)=>{
    const until=Date.now()+timeout;
    while(!predicate()){assert.ok(Date.now()<until,`timed out: ${label}`);await new Promise(resolve=>nativeSetTimeout(resolve,15));}
  };
  const errors=[];window.addEventListener('error',event=>errors.push(event.error?.stack||event.message));
  await import(moduleURL);
  await waitFor(()=>window.__solar?.design&&window.__solar?.energy,'both runtimes boot');
  const api=window.__solar;
  api.renderer.loop?.();
  return {window,document:window.document,api,errors,html,waitFor,
    async close(){api.energy.close();for(const timer of pending)nativeClearTimeout(timer);globalThis.setTimeout=nativeSetTimeout;globalThis.clearTimeout=nativeClearTimeout;globalThis.fetch=nativeFetch;await window.happyDOM.close();}};
}
