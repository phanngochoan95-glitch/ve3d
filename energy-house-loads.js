// Illustrative load groups, not surveyed circuits or appliance nameplate ratings.
// Shares sum to one. A partial supply is illustrated with this priority order;
// a motor is never shown running on a fractional allocation.
export const HOUSE_LOADS=Object.freeze([
  Object.freeze({id:'lamp',name:'Đèn',share:.06,asset:'lampRoundFloor'}),
  Object.freeze({id:'fridge',name:'Tủ lạnh',share:.22,asset:'kitchenFridgeLarge'}),
  Object.freeze({id:'fan',name:'Quạt',share:.08,asset:'ceilingFan'}),
  Object.freeze({id:'tv',name:'TV',share:.14,asset:'televisionModern'}),
  Object.freeze({id:'washer',name:'Máy giặt',share:.50,asset:'washer'}),
]);
export function allocateHouseLoads(flow){
  const requested=Math.max(0,Number.isFinite(flow?.config?.loadKw)?flow.config.loadKw:0);
  const served=Math.min(requested,Math.max(0,Number.isFinite(flow?.servedLoadKw)?flow.servedLoadKw:0));
  let remaining=served;
  const devices=HOUSE_LOADS.map(item=>{
    const demandKw=requested*item.share;
    const powered=demandKw>1e-8&&remaining+1e-8>=demandKw;
    const allocatedKw=powered?demandKw:0;remaining=Math.max(0,remaining-allocatedKw);
    return {...item,demandKw,allocatedKw,powered};
  });
  return {devices,poweredCount:devices.filter(item=>item.powered).length,total:devices.length,requestedKw:requested,servedKw:served,unallocatedKw:remaining};
}
