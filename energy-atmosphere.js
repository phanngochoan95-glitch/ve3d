// An unlit, full-frame background also renders into the exported PNG. The
// horizon and the sky stay distant when the viewer orbits the scale model.
const SKY = {
  sun:   [0x9bd4e4, 0xfff1c8, 0x9dbfc0, 0xbdd0c4, 0xf4efde],
  cloud: [0x97afc9, 0xe6eff0, 0x91a9b4, 0xb1c3c7, 0xd9e4e8],
  rain:  [0x344e6d, 0xc2d4de, 0x536e86, 0x718c9d, 0x9bb3be],
  night: [0x0d1836, 0x4a5281, 0x263956, 0x1c324e, 0x101e36],
};

export function createAtmosphere(T, parent, camera) {
  const colors = SKY.sun.map(value => new T.Color(value));
  const uniforms = {
    zenith:{value:colors[0]}, horizon:{value:colors[1]}, hills:{value:colors[2]},
    shore:{value:colors[3]}, ground:{value:colors[4]}, aspect:{value:1},
    night:{value:0}, rain:{value:0}, grid:{value:1}, overcast:{value:0}, clock:{value:0},
  };
  const material = new T.ShaderMaterial({
    uniforms, depthTest:false, depthWrite:false, toneMapped:false,
    vertexShader:`
      varying vec2 p;
      void main(){p=uv;gl_Position=vec4(position.xy,0.999,1.0);}
    `,
    fragmentShader:`
      varying vec2 p;
      uniform vec3 zenith, horizon, hills, shore, ground;
      uniform float aspect, night, rain, grid, overcast, clock;
      float hash(vec2 q) {
        vec3 a=fract(q.xyx*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float softNoise(vec2 q) {
        vec2 i=floor(q), t=fract(q);
        t=t*t*(3.-2.*t);
        return mix(mix(hash(i),hash(i+vec2(1,0)),t.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),t.x),t.y);
      }
      float cloud(vec2 q) {
        return .56*softNoise(q)+.28*softNoise(q*2.15)+.16*softNoise(q*4.2);
      }
      void main() {
        vec2 uv=vec2((p.x-.5)*aspect,p.y);
        float h=clamp((p.y-.48)/.52,0.,1.);
        vec3 col=mix(horizon,zenith,smoothstep(0.,1.06,h));
        vec2 q=uv*vec2(3.6,8.)+vec2(.009*clock,4.);
        float skyMist=cloud(q);
        float haze=smoothstep(.37,.75,skyMist)*smoothstep(.57,.94,p.y);
        col=mix(col,mix(vec3(1.),hills,.72*overcast+.25*night),haze*(.17+.25*overcast)*(1.-.91*night));
        vec2 st=uv*24.;
        vec2 star=fract(st)-vec2(.16+.68*hash(floor(st)),.16+.68*hash(floor(st)+23.));
        float br=hash(floor(st)+9.1);
        float dots=1.-smoothstep(.004,.014+br*br*.038,length(star));
        col+=vec3(.89,.92,1.)*dots*smoothstep(.52,1.,br)*night*(1.-.88*rain)*smoothstep(.68,.97,p.y);
        vec2 orb=vec2((p.x-.823)*aspect,p.y-.785);
        col+=mix(vec3(.25,.19,.076),vec3(.115,.114,.166),night)*exp(-13.*length(orb))*(1.-.36*overcast);
        if (rain>.5){
          float storm=cloud(q*.63+vec2(1.3,.04*clock));
          col=mix(col,mix(zenith,horizon,.35),smoothstep(.21,.82,storm)*smoothstep(.58,.94,p.y)*.62);
        }
        // Faded silhouettes of two ridges and a small town in the distance.
        float ridge=.627+.074*softNoise(vec2(uv.x*4.,7.))+.017*sin(uv.x*12.);
        col=mix(col,mix(hills,horizon,.29),1.-smoothstep(ridge-.002,ridge+.004,p.y));
        float rowX=uv.x*24.;
        float story=hash(vec2(floor(rowX),32.1));
        float roof=.567+step(.27,story)*(.034+.063*story);
        float block=(1.-smoothstep(roof-.001,roof+.002,p.y))*smoothstep(.01,.05,fract(rowX));
        col=mix(col,mix(hills,shore,.38),block*.84);
        vec2 win=vec2(rowX*4.,(p.y-.563)*95.);
        if(night>.5 && grid>.5 && block>.7 && p.y>.58 && hash(floor(win))>.72
             && abs(fract(win.x)-.5)<.20 && abs(fract(win.y)-.5)<.20) {
          col=mix(col,vec3(1.,.66,.27),.45);
        }
        float bank=.572+.025*sin(uv.x*3.7+1.4)+.019*softNoise(vec2(uv.x*12.,2.2));
        col=mix(col,shore,1.-smoothstep(bank-.001,bank+.004,p.y));
        float floorMix=1.-smoothstep(.13,.58,p.y);
        col=mix(col,ground,.955*floorMix);
        // Thin drafting lines disappear at the horizon.
        vec2 lines=vec2(uv.x*1.28+p.y*2.,-uv.x*1.28+p.y*2.)*8.;
        vec2 g=abs(fract(lines-.5)-.5)/max(fwidth(lines),vec2(.0001));
        float ink=(1.-min(min(g.x,g.y),1.))*(1.-smoothstep(.11,.55,p.y));
        col=mix(col,mix(hills,vec3(.28,.44,.57),night),ink*(.14-.106*night));
        // Distorted, soft pools of light on wet streets below the skyline.
        if(rain>.5&&p.y<.58){
          float ripple=softNoise(uv*vec2(22.,182.)+vec2(0.,clock*.26));
          float distanceFromShore=.58-p.y;
          float beam=pow(softNoise(vec2((uv.x+.019*ripple)*60.,.3)),4.);
          float reflection=beam*exp(-7.*distanceFromShore)*ripple;
          col+=mix(vec3(.11,.16,.18),vec3(.30,.21,.11)*grid,night)*reflection;
        }
        col*=1.-.24*dot(p-.5,p-.5);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new T.Mesh(new T.PlaneGeometry(2,2),material);
  sky.name='energy-sky';sky.frustumCulled=false;sky.renderOrder=-1000;
  sky.raycast=()=>{};parent.add(sky);
  function update(weather, raining, hasGrid) {
    const palette=SKY[weather]||SKY.sun;
    colors.forEach((color,i)=>color.setHex(palette[i]));
    uniforms.night.value=Number(weather==='night');
    uniforms.rain.value=Number(raining);
    uniforms.grid.value=Number(hasGrid);
    uniforms.overcast.value=raining?1:weather==='cloud'?.70:0;
  }
  function tick(time) {
    uniforms.aspect.value=camera.aspect;
    uniforms.clock.value=time;
  }
  return {update,tick};
}
