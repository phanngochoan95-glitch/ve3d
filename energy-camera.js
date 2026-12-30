// Frame the actual silhouette in camera space. A single world-space box
// includes empty space above the service strip and can dwarf a small house.
export function createHouseCamera(api,house,{hx,hz,scale,roofY,points}) {
  const {camera,controls,THREE:T,houseGroup}=api;
  const {houseW:W,houseL:L,wallH:H}=api.state;
  const up=new T.Vector3(0,1,0);
  const angles={
    tv:[.11,.25,1],fan:[-.32,.84,1],lamp:[-.53,.34,1],
    fridge:[-.38,.35,1],washer:[-.34,.32,1],
  };
  const local=(x,y,z)=>new T.Vector3(x,y,z).applyMatrix4(houseGroup.matrixWorld);
  const saved={
    minDistance:controls.minDistance,maxDistance:controls.maxDistance,
    far:camera.far,near:camera.near,
  };
  controls.minDistance=.42;
  controls.maxDistance=Math.max(160,18*(W+L));
  camera.far=Math.max(saved.far,controls.maxDistance*3);
  camera.near=.045;
  function fit(interior,device,keepBearing=false) {
    const focus=house.appliancePoint(device);
    const outward=keepBearing?camera.position.clone().sub(controls.target):
      new T.Vector3(...(focus?angles[device]:
        interior?[-.49,.96,1.23]:[-.66,1.12,1.34])).transformDirection(houseGroup.matrixWorld);
    outward.normalize();
    const right=new T.Vector3().crossVectors(up,outward).normalize();
    const vertical=new T.Vector3().crossVectors(outward,right);
    const aspect=Math.max(.1,camera.aspect);
    const compact=api.renderer.domElement.clientWidth<=635;
    camera.fov=focus?39:30;
    camera.updateProjectionMatrix();
    const tangent=Math.tan(camera.fov*Math.PI/360);
    let center,distance;
    if(focus) {
      const model=house.room.getObjectByName('house-device-'+device);
      const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3());
      center=box.getCenter(new T.Vector3());
      const radius=Math.max(size.x,size.z,size.y);
      const span=Math.max(size.y*1.55,size.x*1.14,size.z);
      distance=.42*size.z+Math.max(span/(compact?1.33:1.78),radius*.68/aspect)/tangent;
    } else {
      const samples=[];
      const skirt=interior?0:api.roofOverhang?.()??.4;
      for(const x of [-1,1])for(const z of [-1,1]) {
        samples.push(local(x*W/2,0,z*L/2),local(x*(W/2+skirt),H,z*(L/2+skirt)));
        if(!interior) {
          samples.push(local(x*W/2,roofY+.28,z*L/2));
          samples.push(new T.Vector3(x*(hx+2.9*scale),-.4*scale,z*(hz+2.95*scale)+1.32*scale));
        }
      }
      if(!interior) {
        samples.push(points.grid.clone().add(new T.Vector3(2.3,1.5,-.8).multiplyScalar(scale)));
        for (const key of ['battery','inverter','bus','eps','grid'])samples.push(points[key].clone());
        if(!house.opened) {
          const box=new T.Box3().setFromObject(houseGroup);
          if(!box.isEmpty())for(const x of [box.min.x,box.max.x])for(const z of [box.min.z,box.max.z])
            samples.push(new T.Vector3(x,box.max.y,z));
        }
      }
      // Solve the four side planes in the view basis. Allow the target to
      // shift, so the near corner of the plinth has the same margin as the roof.
      const marginX=interior?.935:.91,marginY=compact?.735:interior?.835:.84;
      const tx=tangent*aspect*marginX,ty=tangent*marginY;
      const edge=(axis,factor)=>Math.max(...samples.map(point=>point.dot(outward)+point.dot(axis)/factor));
      const R=edge(right,tx),left=edge(right,-tx),top=edge(vertical,ty),bottom=edge(vertical,-ty);
      const depth=local(0,H*.41,0).dot(outward);
      center=outward.clone().multiplyScalar(depth).addScaledVector(right,(R-left)*tx/2)
        .addScaledVector(vertical,(top-bottom)*ty/2);
      distance=Math.max((R+left)/2,(top+bottom)/2)-depth;
      if(compact)center.addScaledVector(vertical,-distance*tangent*.018);
    }
    controls.dispatchEvent({type:'start'});
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(outward,distance);
    controls.update();
    camera.updateMatrixWorld(true);
  }
  function restore() {
    for(const key of ['minDistance','maxDistance']){
      if(saved[key]===undefined)delete controls[key];
      else controls[key]=saved[key];
    }
    camera.near=saved.near;camera.far=saved.far;
  }
  return {fit,restore};
}
