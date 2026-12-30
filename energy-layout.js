// Place callouts near their anchors while avoiding other callouts and controls.
export function placeEnergyTags(items, width, height, {top=54,bottom=78,gap=8}={}) {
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
