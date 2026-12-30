// Functional single-line topology, separate from the illustrative power balance.
// A hybrid supplies the displayed priority loads through its EPS board. Its GRID
// cable is bidirectional; it is never the EPS output or the battery DC cable.
export const ENERGY_CONNECTIONS=Object.freeze([
  {id:'pv',from:'pv',to:'dc',color:0xe6a52b},
  {id:'dc',from:'dc',to:'inverter',color:0xe6a52b},
  {id:'ac',from:'inverter',to:'bus',color:0x218a73},
  {id:'battery',from:'inverter',to:'battery',color:0x8560b1},
  {id:'load',from:'bus',to:'main',color:0x218a73},
  {id:'grid',from:'bus',to:'grid',color:0x4774bd},
  {id:'eps',from:'inverter',to:'eps',color:0x279f97},
  {id:'eps-load',from:'eps',to:'main',color:0x279f97},
  {id:'house-load',from:'main',to:'load',color:0x218a73},
].map(Object.freeze));

export function energyWiringState(flow){
  const hybrid=flow.config.topology==='hybrid';
  const visible=new Set(ENERGY_CONNECTIONS.filter(edge=>hybrid?edge.id!=='load':!['eps','eps-load','battery'].includes(edge.id)).map(edge=>edge.id));
  if(!flow.config.batteryEnabled)visible.delete('battery');
  const powers={pv:flow.pvKw,dc:flow.pvKw,ac:hybrid?flow.gridFlowKw:flow.inverterToBusKw,battery:flow.batteryFlowKw,load:hybrid?0:flow.servedLoadKw,grid:flow.gridFlowKw,eps:hybrid?flow.servedLoadKw:0,'eps-load':hybrid?flow.servedLoadKw:0,'house-load':flow.servedLoadKw};
  return {hybrid,visible,powers,busKw:hybrid?Math.abs(flow.gridFlowKw):flow.inverterToBusKw+flow.gridImportKw};
}
