// Run inside the actual local editor through CUA's documented CDP capability:
// await (await import('/tools/test-design-delivery-runtime.mjs')).runDeliveryRuntimeChecks()
// Requires the labelled UI demo (two A/B variants). Reload afterwards to remove
// the mock transfer status. No VCC endpoint or receiving application is contacted.
import {normalizeDelivery,equipmentIssues,validateTransferPanel} from '../design-delivery.js';
import {stampDesign} from '../sales-kit-bridge.js';
import {createProjectStore} from '../design-projects.js';

export async function runDeliveryRuntimeChecks(S=window.__solar){
  const checks=[];
  const check=(name,pass,detail={})=>checks.push({name,pass:!!pass,detail});
  const base=S.collectState(),encoded=JSON.stringify(base),delivery=normalizeDelivery(base.designModel.meta.delivery);
  if(!delivery.customer.name.includes('DEMO'))throw Error('Open the labelled demo before running this suite.');
  let payload;
  try{
    check('editor boots with the design runtime',!!S.design&&!!S.renderer);
    check('UI demo has two independently positioned equipment objects',delivery.equipment.length===2&&new Set(delivery.equipment.map(i=>i.id)).size===2);
    check('equipment dimensions and entered gaps are consistent',!equipmentIssues(delivery).some(i=>i.severity==='error'));
    check('scene JSON roundtrip preserves equipment and energy inputs',S.applyState(JSON.parse(encoded))&&JSON.stringify(S.collectState())===encoded);
    for(const [name,mutate]of[
      ['missing equipment dimension',d=>d.equipment[0].width=null],
      ['duplicate equipment identity',d=>d.equipment.push({...d.equipment[0]})],
      ['energy input without its reference',d=>d.energy.source=''],
      ['nonfinite investment',d=>d.finance.investmentVnd=NaN],
      ['unsupported nested data type',d=>d.wall=false]
    ]){
      const scene=structuredClone(base);mutate(scene.designModel.meta.delivery);
      check('invalid import is atomic: '+name,!S.applyState(scene)&&JSON.stringify(S.collectState())===encoded);
    }
    const pos=S.camera.position.toArray(),target=S.controls.target.toArray(),size=[S.renderer.domElement.width,S.renderer.domElement.height],ratio=S.renderer.getPixelRatio();
    const dimensions=S.roofDimGroups().map(g=>g.visible),sunPath=S.sunPathGroup().visible;
    const snaps=S.captureStandardSnapshots({watermark:false,cleanMeasurements:true,onlyPrimary:true});
    check('report capture returns one high resolution image',snaps.length===1&&/^data:image\/(?:jpeg|png);base64,/.test(snaps[0].dataUrl));
    check('report capture restores camera and renderer',JSON.stringify(pos)===JSON.stringify(S.camera.position.toArray())&&JSON.stringify(target)===JSON.stringify(S.controls.target.toArray())&&JSON.stringify(size)===JSON.stringify([S.renderer.domElement.width,S.renderer.domElement.height])&&ratio===S.renderer.getPixelRatio());
    check('report capture restores measurement and sun overlays',JSON.stringify(dimensions)===JSON.stringify(S.roofDimGroups().map(g=>g.visible))&&sunPath===S.sunPathGroup().visible);
    const next=structuredClone(base);next.panelSpec={...S.getPanelSpec(),brand:'LOCAL TEST',model:'640 W runtime fixture',watt_wp:640,confirmed:true};
    if(!S.applyState(next))throw Error('640 W fixture rejected');
    payload=S.prepareBaoGiaPayload();
    check('actual payload capacity follows the confirmed 640 W spec',payload.panelSpec.watt_wp===640&&Math.abs(payload.kwp-payload.panels*.64)<.005001,{panels:payload.panels,kwp:payload.kwp});
    check('VCC envelope retains exact equipment and energy snapshot',JSON.stringify(payload.equipmentLayout.equipment)===JSON.stringify(delivery.equipment)&&payload.equipmentBOM.length===2&&JSON.stringify(JSON.parse(payload.scene3d).designModel.meta.delivery)===JSON.stringify(delivery)&&payload.equipmentPricingStatus==='unmapped');
  }finally{S.applyState(base);S.saveAuto();S.design.render(false);}
  // Hash asynchronously only after the original editor scene has been restored.
  const stamped=await stampDesign(payload),sent=[],peer={postMessage:(data,origin)=>sent.push({data,origin})},origin=location.origin;
  const started=S.design.sendTransfer(peer,origin,stamped);
  check('640 W reaches mock transport and remains pending until ACK',sent.length===1&&sent[0].data.panelSpec.watt_wp===640&&started.status==='pending');
  let rejected=false;try{S.design.sendTransfer(peer,origin,{...stamped,kwp:stamped.kwp+.02});}catch{rejected=true;}
  check('inconsistent capacity is rejected before a second post',rejected&&sent.length===1);
  const ack={type:'VCC_3D_ACK',schemaVersion:1,transferId:started.transferId,snapshotSceneHash:started.snapshotSceneHash,status:'error',message:'Kết thúc kiểm thử transport giả lập; chưa kết nối VCC.'};
  check('a stale hash cannot acknowledge the actual transfer',!S.design.handleMessage({source:peer,origin,data:{...ack,snapshotSceneHash:'0'.repeat(64)}})&&S.design.getSnapshot().transferStatus.status==='pending');
  check('mock rejection is reported without a false calculation/chốt status',S.design.handleMessage({source:peer,origin,data:ack})&&S.design.getSnapshot().transferStatus.status==='error');
  check('all transport checks preserve the actual editor snapshot',JSON.stringify(S.collectState())===encoded);
  const projectId=S.design.getSnapshot().projects.id,store=createProjectStore({storage:localStorage}),bundle=store.export(projectId);
  const variants=bundle.project.variants;
  check('A/B persisted snapshots retain independent equipment counts',variants.length===2&&variants[0].scene.designModel.meta.delivery.equipment.length===2&&variants[1].scene.designModel.meta.delivery.equipment.length===1);
  const memory=new Map(),copyStore=createProjectStore({storage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}}),copy=copyStore.import(JSON.stringify(bundle));
  check('portable project JSON restores equipment and assumptions for both variants',copy.variants.length===2&&copy.variants[0].scene.designModel.meta.delivery.energy.specificYield===1400&&copy.variants[1].scene.designModel.meta.delivery.finance.investmentVnd===60000000);
  return{passed:checks.filter(c=>c.pass).length,total:checks.length,checks,bundle,reloadAfterwards:true,realVccContacted:false};
}
