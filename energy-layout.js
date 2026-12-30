// Place callouts near their anchors while avoiding other callouts and controls.
export function placeEnergyTags(items, width, height, {top=54,bottom=78,gap=8}={}) {
  // Put callouts along the perimeter, with the left and right columns
  // ordered by projected height to avoid criss-crossing leader lines.
  const visible=items.filter(item=>item.visible);
  const maxHeight=Math.max(0,...visible.map(item=>item.height));
  const space=height-top-bottom;
  if(width>=320&&space>=Math.ceil(visible.length/2)*(maxHeight+gap)-gap){
    const ordered=[...visible].sort((a,b)=>a.x-b.x);
    const result=new Map();
    const split=Math.ceil(ordered.length/2);
    for(const [side,column] of [ordered.slice(0,split),ordered.slice(split)].entries()){
      const sorted=column.sort((a,b)=>a.y-b.y);
      let y=top;
      for(const [i,item] of sorted.entries()){
        const roomForRest=(sorted.length-i-1)*(maxHeight+gap);
        const margin=Math.min(width*.037,24);
        const x=side?width-margin-item.width/2:margin+item.width/2;
        y=Math.min(height-bottom-roomForRest,Math.max(y+item.height,item.y+item.height/2));
        result.set(item.key,{...item,x,y});
        y+=gap;
      }
    }
    return items.map(item=>result.get(item.key)??item);
  }
  const placed=[];
  const clamp=(value,min,max)=>Math.max(min,Math.min(Math.max(min,max),value));
  for(const item of items){
    if(!item.visible){placed.push({...item});continue;}
    const minX=item.width/2+8,maxX=width-item.width/2-8;
    const minY=top+item.height,maxY=height-bottom;
    let best=null,bestScore=Infinity;
    for(const dx of [0,-1,1,-2,2])for(const dy of [0,-1,1,-2,2]){
      const x=clamp(item.x+dx*(item.width+gap),minX,maxX);
      const y=clamp(item.y+dy*(item.height+gap),minY,maxY);
      let score=(x-item.x)**2+(y-item.y)**2;
      for(const other of placed){
        if(!other.visible)continue;
        const overlapX=Math.max(0,Math.min(x+item.width/2+gap/2,other.x+other.width/2+gap/2)-Math.max(x-item.width/2-gap/2,other.x-other.width/2-gap/2));
        const overlapY=Math.max(0,Math.min(y+gap/2,other.y+gap/2)-Math.max(y-item.height-gap/2,other.y-other.height-gap/2));
        score+=overlapX*overlapY*100000;
      }
      if(score<bestScore){best={...item,x,y};bestScore=score;}
    }
    placed.push(best);
  }
  return placed;
}
