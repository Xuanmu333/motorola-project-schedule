import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildPhone } from "./phone-model";
import { drawingPoint, displayDiagonal } from "./phone-parts.ts";

// Critically damped step, exact for dt. Preserve velocity on reversal instead of
// restarting a tween or pinning the motion to the refresh rate of the browser.
function spring(value,goal,speed,dt,instant){
  if(instant){value.x=goal;value.v=0;return false;}
  const delta=value.x-goal,k=value.v+speed*delta,e=Math.exp(-speed*dt);
  value.x=goal+(delta+k*dt)*e;value.v=(value.v-speed*k*dt)*e;
  if(Math.abs(value.x-goal)<.0008&&Math.abs(value.v)<.008){value.x=goal;value.v=0;return false;}return true;
}
const state=x=>({x,v:0});
const HOME=2.13, ELEV=.205;
export function startStage(canvas,marker,capacity,onPick){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setClearColor(0,0);
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.10;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.VSMShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(10,1,.05,120);
  const room=new RoomEnvironment();
  // Long softboxes give the curved bezel, foil, lens and glass different moving highlights.
  for(const [x,y,z,w,h,intensity] of [[-3,2,-3,.70,5,8],[4,1,2,1.1,6,4],[-1,1,-4,1.8,5,.025],[3,2,-2,.30,4,5]]){
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color().setScalar(intensity),side:T.DoubleSide}));panel.position.set(x,y,z);panel.lookAt(0,0,0);room.add(panel);
  }
  const pmrem=new T.PMREMGenerator(renderer),env=pmrem.fromScene(room,.025);scene.environment=env.texture;scene.environmentIntensity=.70;room.dispose();pmrem.dispose();
  scene.add(new T.HemisphereLight(0xfff8ed,0x8b98a5,.44));
  const key=new T.DirectionalLight(0xffebd1,1.9);key.position.set(-2,11,-2.8);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-8,right:8,top:6.5,bottom:-6.5,near:.1,far:26});key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.013;key.shadow.bias=-.0004;key.shadow.radius=5;key.shadow.blurSamples=8;scene.add(key);
  const kicker=new T.DirectionalLight(0xd5e5ff,1.4);kicker.position.set(3,2,5);scene.add(kicker);
  const softbox=new T.PointLight(0xfff3e2,36,0,2);softbox.position.set(1.4,3.2,-3.8);scene.add(softbox);
  const floor=new T.Mesh(new T.PlaneGeometry(70,70),new T.ShadowMaterial({opacity:.14,depthWrite:false}));floor.rotation.x=-Math.PI/2;floor.position.y=-1.68;floor.receiveShadow=true;scene.add(floor);
  const screenTexture=new T.TextureLoader().load("/se/graphite-display.webp",()=>invalidate());
  screenTexture.colorSpace=T.SRGBColorSpace;
  const {root,layers,textures,setCapacity}=buildPhone(capacity,screenTexture);scene.add(root);root.updateMatrixWorld(true);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let mode="Exploded",active="",part="",reset=false,w=1,h=1,frame=0,last=0,disposed=false,drag=null,first=true;
  const opening=state(1),isolation=state(0),yaw=state(HOME),pitch=state(ELEV),half=state(3),focus=[state(0),state(0),state(0)];
  let aimYaw=HOME,aimPitch=ELEV,turntable=false;
  const ray=new T.Raycaster(),pointer=new T.Vector2(),box=new T.Box3(),tmpBox=new T.Box3(),center=new T.Vector3(),size=new T.Vector3(),anchor=new T.Vector3();
  const labels=[...canvas.parentElement.querySelectorAll(".se-leaders span")],landmarks=["display","housing","board"].map(id=>layers.find(g=>g.userData.id===id));
  const diagram=canvas.parentElement.querySelector(".se-drawing-line");
  const selected=g=>part?g.userData.id===(part==="device"?"housing":part):g.userData.module===active;
  let field;
  for(const g of layers){
    g.scale.z=.30; // Inspection zooms the camera; the part keeps its assembled proportions.
    g.userData.visibility=state(1);
  }
  function invalidate(){if(!disposed&&!frame)frame=requestAnimationFrame(draw);}
  function draw(time){
    frame=0;if(disposed||!w||!h)return;
    const dt=last?T.MathUtils.clamp((time-last)/1000,0,.1):1/60;last=time;
    const instant=first||reduced.matches;
    let moving=false;
    function step(s,target,speed){if(spring(s,target,speed,dt,instant))moving=true;return s.x;}
    // When returning from isolate, restore solid depth occlusion before the
    // covers travel over the electronics. Blended covers cannot hide PCBs.
    const readyToClose=layers.every(g=>g.userData.visibility.x>=.997);
    const progress=step(opening,mode==="Assembled"&&(readyToClose||instant)?0:1,7.3),iso=step(isolation,mode==="Isolated"?1:0,8.5);
    if(turntable){aimYaw+=dt*(2*Math.PI/90);moving=true;}
    const az=step(yaw,aimYaw,16),el=step(pitch,aimPitch,16),aspect=w/h;
    box.makeEmpty();let primary=null;
    layers.forEach(g=>{
      const d=g.userData,inspect=selected(g),a=step(d.visibility,mode==="Isolated"&&!inspect?0:1,11);
      // Outer skins clear the chassis first. All components land in the same fixed seat.
      const phase=1-Math.min(1,Math.abs(d.station)/6.4),p=T.MathUtils.smoothstep(progress,phase*.16,1);
      g.position.z=d.seat*.18+d.station*p*(1-.61*iso);
      g.visible=a>.002;
      for(const m of g.children){
        const mat=m.material,alpha=mat.userData.alpha;
        if(mat.userData.assembledOnly)m.visible=mode==="Assembled"&&progress<.002;
        mat.opacity=alpha*a;const blending=a<.997||alpha<1;
        if(mat.transparent!==blending){mat.transparent=blending;mat.depthWrite=!blending;mat.needsUpdate=true;}
        m.castShadow=a>.65&&alpha===1;
      }
      g.updateMatrixWorld(true);
      if(inspect){primary??=g;box.union(tmpBox.copy(d.box).applyMatrix4(g.matrixWorld));}
    });
    center.set(0,0,0);let framing=Math.max(1.93+.47*progress,(1.55+5.5*progress)/aspect);
    if(primary&&mode==="Isolated"){
      box.getCenter(center);box.getSize(size);
      framing=Math.max(part ? .040 : .43,(size.y+Math.sin(Math.abs(el))*(size.x+size.z))*.70,(size.x+size.z)*.65/aspect);
    }
    const cx=step(focus[0],center.x,8),cy=step(focus[1],center.y,8),cz=step(focus[2],center.z,8),extent=step(half,framing,8);
    camera.aspect=aspect;const distance=extent/Math.tan(T.MathUtils.degToRad(camera.fov/2));
    camera.position.set(cx+Math.sin(az)*Math.cos(el)*distance,cy+Math.sin(el)*distance,cz+Math.cos(az)*Math.cos(el)*distance);
    camera.lookAt(cx,cy,cz);
    if(part&&mode==="Isolated")camera.setViewOffset(w,h,Math.round(w*.08),0,w,h);
    else if(camera.view?.enabled)camera.clearViewOffset();
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    landmarks.forEach((g,i)=>{const l=labels[i];l.hidden=mode!=="Exploded"||progress<.95||w<460||Math.abs(az-HOME)>.20||Math.abs(el-ELEV)>.18;if(l.hidden)return;anchor.set(0,i===2?1.48:1.62,0);g.localToWorld(anchor);anchor.project(camera);l.style.left=(anchor.x*.5+.5)*100+"%";l.style.top=(-anchor.y*.5+.5)*100+"%";});
    marker.hidden=!!part||!primary||mode==="Assembled";if(primary){
      const point=drawingPoint(part,field);
      if(point)anchor.fromArray(point);else primary.userData.box.getCenter(anchor);
      primary.localToWorld(anchor);anchor.project(camera);
      const x=(anchor.x*.5+.5)*w,y=(-anchor.y*.5+.5)*h;
      marker.style.left=x+"px";marker.style.top=y+"px";
      if(diagram&&part){
        const [leader,dot,dim]=diagram.children,ex=w-Math.min(156,w*.42)-12,ey=44;
        leader.setAttribute("d",`M${x} ${y} L${ex-12} ${ey} H${ex}`);
        dot.setAttribute("cx",x);dot.setAttribute("cy",y);
        dim.style.display=field==="display_inch"?"":"none";
        if(field==="display_inch"){primary.localToWorld(anchor.fromArray(displayDiagonal[0]));anchor.project(camera);
          dim.setAttribute("x1",(anchor.x*.5+.5)*w);dim.setAttribute("y1",(-anchor.y*.5+.5)*h);dim.setAttribute("x2",x);dim.setAttribute("y2",y);}
      }
    }
    if(diagram)diagram.style.visibility=part&&primary?"visible":"hidden";
    renderer.render(scene,camera);first=false;if(moving)invalidate();else last=0;
  }
  // Warm both passes before the first interaction; no new shader variant on isolate.
  camera.position.set(10,3,-7);camera.lookAt(0,0,0);renderer.compile(scene,camera);
  for(const g of layers)for(const m of g.children)m.material.transparent=true;
  renderer.compile(scene,camera);
  for(const g of layers)for(const m of g.children)m.material.transparent=m.material.userData.alpha<1;
  const resize=()=>{w=canvas.clientWidth;h=canvas.clientHeight;if(w&&h){renderer.setSize(w,h,false);invalidate();}};
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  const down=e=>{if(e.button!==0||!e.isPrimary)return;drag={x:e.clientX,y:e.clientY,ax:aimYaw,ay:aimPitch,moved:false};canvas.setPointerCapture(e.pointerId);};
  const move=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)drag.moved=true;if(drag.moved){aimYaw=drag.ax-dx*.008;aimPitch=T.MathUtils.clamp(drag.ay+dy*.006,-1,1);invalidate();}};
  const up=e=>{if(!drag)return;const click=!drag.moved;drag=null;if(!click)return;const r=canvas.getBoundingClientRect();pointer.set(2*(e.clientX-r.left)/w-1,1-2*(e.clientY-r.top)/h);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(layers.filter(g=>g.visible&&(mode!=="Isolated"||selected(g))),true).find(h=>h.object.visible&&!h.object.material.userData.assembledOnly);if(hit)onPick(hit.object.parent.userData.module,hit.object.parent.userData.id);};
  const cancel=()=>{drag=null;};
  const displayFacing=new Set(["display","front-cam","receiver","fod","prox"]);
  const home=()=>{
    const isolated=mode==="Isolated"&&part;
    const target=isolated?(displayFacing.has(part) ? .40 : 2.67):mode==="Assembled"?2.72:HOME;
    aimYaw=yaw.x+Math.atan2(Math.sin(target-yaw.x),Math.cos(target-yaw.x));aimPitch=mode==="Assembled"?.115:ELEV;
  };
  const keys=e=>{if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home"].includes(e.key))return;e.preventDefault();if(e.key==="Home")home();else if(e.key==="ArrowLeft"||e.key==="ArrowRight")aimYaw+=e.key==="ArrowLeft"?-.16:.16;else aimPitch=T.MathUtils.clamp(aimPitch+(e.key==="ArrowUp"?.14:-.14),-1,1);invalidate();};
  const events={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,keydown:keys};for(const [name,fn] of Object.entries(events))canvas.addEventListener(name,fn);
  return {setCapacity(value){setCapacity(value);invalidate();},face(view){const target=view==="Front"?0:view==="Side"?-Math.PI/2:Math.PI;aimYaw=yaw.x+Math.atan2(Math.sin(target-yaw.x),Math.cos(target-yaw.x));aimPitch=0;turntable=false;invalidate();},
    update(next,module,id,resetView,rotate,metric){const reframe=next!==mode||(next==="Isolated"&&part!==id);turntable=rotate;mode=next;active=module;part=id;field=metric;if(resetView!==reset||reframe){reset=resetView;home();}invalidate();},
    dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();for(const [name,fn] of Object.entries(events))canvas.removeEventListener(name,fn);
      scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});textures.forEach(t=>t.dispose());key.shadow.dispose();env.dispose();renderer.dispose();renderer.forceContextLoss();}};
}
