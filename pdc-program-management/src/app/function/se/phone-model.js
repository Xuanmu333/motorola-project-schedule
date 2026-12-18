import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { phoneParts } from "./phone-parts.ts";

// Y is the long edge; +Z is the display side. All poses use the same assembly local origin.
export function buildPhone(capacity,screenTexture=null) {
  const bodyWidthScale=.96;
  const root=new T.Group(), textures=[];
  const layers=phoneParts.map(part=>{const g=new T.Group();g.userData={...part};root.add(g);return g;});
  const groups=new Map(layers.map(g=>[g.userData.id,g]));
  const paint=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const steel=paint(0xa9b3b9,.89,.29), alu=paint(0xced1ce,.84,.32), dark=paint(0x20262b,.3,.39), black=paint(0x13171b,.06,.65), copper=paint(0xc97847,.84,.31), contact=paint(0xdab675,.76,.27), amber=paint(0xb87825,.37,.41), board=paint(0x20544d,.23,.48), resin=paint(0x33403d,.14,.51), silver=paint(0xc3c8c9,.88,.39), carbon=paint(0x383c40,.30,.58);
  // The frame and its external keys share the same satin graphite finish.
  const rail=paint(0x383a40,.78,.31),lip=paint(0xa3a5af,.93,.22);
  const inlayFinish=new T.MeshPhysicalMaterial({color:0x343539,metalness:.06,roughness:.56,clearcoat:.16,clearcoatRoughness:.42});
  const decoFinish=new T.MeshPhysicalMaterial({color:0x44454b,metalness:.85,roughness:.3,clearcoat:.12});
  const foam=paint(0x444644,.01,.91),tape=paint(0xabc7bd,.13,.39);
  const glass=new T.MeshPhysicalMaterial({color:0x101010,metalness:.20,roughness:.17,clearcoat:.65,clearcoatRoughness:.08});
  const optic=new T.MeshPhysicalMaterial({color:0x121821,metalness:.40,roughness:.075,clearcoat:1,clearcoatRoughness:.025,iridescence:.28,iridescenceIOR:1.4});
  const clear=new T.MeshPhysicalMaterial({color:0x172029,transparent:true,opacity:.25,metalness:.10,roughness:.16,depthWrite:false,clearcoat:.65,clearcoatRoughness:.12});
  function grain(mat,type,strength) {
    let seed=23;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const w=128,bytes=new Uint8Array(w*w*4);
    for(let y=0;y<w;y++){const brush=rand()*100;for(let x=0;x<w;x++){
      const i=(y*w+x)*4,v=type==="brush"?70+brush+rand()*15:type==="weave"?107+32*Math.cos((x+y)*Math.PI/4)+rand()*16:65+rand()*130;
      bytes.set([v,v,v,255],i);
    }}
    const tex=new T.DataTexture(bytes,w,w);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(3,3);tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
    textures.push(tex);mat.bumpMap=tex;mat.bumpScale=strength;
    if(type==="grain"||type==="weave"){
      const tone=new T.DataTexture(bytes.map((v,i)=>i%4===3?255:Math.round(176+v*.30)),w,w);tone.wrapS=tone.wrapT=T.RepeatWrapping;tone.generateMipmaps=true;tone.magFilter=T.LinearFilter;tone.minFilter=T.LinearMipmapLinearFilter;
      tone.repeat.set(1.1,1.1);tone.colorSpace=T.SRGBColorSpace;tone.needsUpdate=true;mat.map=tone;textures.push(tone);
    }
  }
  grain(alu,"brush",.004);grain(rail,"brush",.002);grain(copper,"brush",.003);grain(decoFinish,"brush",.002);grain(inlayFinish,"weave",.0018);inlayFinish.map.repeat.set(3,3);grain(silver,"brush",.007);
  const add=(g,geo,mat,x=0,y=0,z=0)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m;};
  function rounded(w,h,r,x=0,y=0){
    const s=new T.Shape(),a=x-w/2,b=y-h/2,c=x+w/2,d=y+h/2;r=Math.min(r,w/2,h/2);
    s.moveTo(a+r,b);s.lineTo(c-r,b);s.quadraticCurveTo(c,b,c,b+r);s.lineTo(c,d-r);s.quadraticCurveTo(c,d,c-r,d);s.lineTo(a+r,d);s.quadraticCurveTo(a,d,a,d-r);s.lineTo(a,b+r);s.quadraticCurveTo(a,b,a+r,b);return s;
  }
  const poly=pts=>new T.Shape(pts.map(([x,y])=>new T.Vector2(x,y)));
  const hole=(x,y,r)=>{const p=new T.Path();p.absarc(x,y,r,0,Math.PI*2,true);return p;};
  function extr(g,s,depth,mat,x=0,y=0,z=0,b=.009){return add(g,new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:2,curveSegments:10}),mat,x,y,z);}
  const plate=(g,w,h,d,r,m,x=0,y=0,z=0)=>extr(g,rounded(w,h,r),d,m,x,y,z);
  const box=(g,w,h,d,m,x,y,z)=>add(g,new T.BoxGeometry(w,h,d),m,x,y,z);
  function rim(g,w,h,d,r,t,m,x=0,y=0,z=0){const s=rounded(w,h,r);s.holes.push(rounded(w-t*2,h-t*2,Math.max(.02,r-t)));return extr(g,s,d,m,x,y,z,Math.min(t*.14,.008));}
  function disc(g,r,h,m,x,y,z){const d=add(g,new T.CylinderGeometry(r,r,h,36),m,x,y,z);d.rotation.x=Math.PI/2;return d;}
  function torus(g,r,t,m,x,y,z){return add(g,new T.TorusGeometry(r,t,8,48),m,x,y,z);}
  function wire(g,pts,r,mat){const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));return add(g,new T.TubeGeometry(path,pts.length*5,r,6,false),mat);}
  // Routed flat flex with folded shoulders, visible copper lanes and connector fingers.
  function ribbon(g,x,y,w,h,z=0,bend=0){
    const k=w*.38;extr(g,poly([[-w*.5+bend,-h*.5],[w*.42+bend,-h*.5],[w*.42+bend,-h*.33],[k,-h*.28],[k,h*.24],[w*.7,h*.33],[w*.7,h*.49],[-w*.15,h*.49],[-w*.15,h*.34],[-k,h*.25],[-k,-h*.27],[-w*.5+bend,-h*.32]]),.014,amber,x,y,z);
    for(let i=0;i<4;i++)wire(g,[[x+bend-k*.6+i*w*.12,y-h*.36,z-.007],[x-k*.7+i*w*.12,y-h*.23,z-.007],[x-k*.7+i*w*.12,y+h*.22,z-.007],[x+i*w*.12,y+h*.35,z-.007]],.0045,copper);
    box(g,w*.93,.053,.026,dark,x+bend,y-h*.46,z-.015);
    // Center the pads on the offset terminal tab, not the flex body.
    const tabCenter=x+w*(.70-.15)/2;
    for(let i=0;i<7;i++)box(g,w*.055,Math.min(.048,Math.abs(h)*.11),.008,contact,tabCenter+(i-3)*w*.11,y+h*.415,z-.013);
  }
  const optics=[[-.43,1.28,.166],[-.43,.80,.155],[.05,.80,.154]];
  const flashSeat=[.05,1.28,.147],windows=[...optics,flashSeat];
  const camWindow=()=>rounded(.96,1.00,.18,-.19,1.04);
  const windowPlate=()=>{const s=camWindow();for(const [x,y,r] of windows)s.holes.push(hole(x,y,r+.012));return s;};
  function backPlate(g,w,h,d,m){
    // A flat central panel rolls through a quarter ellipse into the rail.
    // Follow the rounded perimeter even at the corners, not two independent X/Y bends.
    const shoulder=.084,drop=.235,radius=.184;
    const contour=inset=>rounded(w-2*inset,h-2*inset,radius-inset);
    function islandDistance(x,y){
      const dx=Math.abs(x+.19)-.30,dy=Math.abs(y-1.04)-.32;
      return Math.hypot(Math.max(dx,0),Math.max(dy,0))+Math.min(Math.max(dx,dy),0)-.18;
    }
    const cameraRise=(x,y)=>-.16*(1-T.MathUtils.smoothstep(islandDistance(x,y),0,.22));
    // Sample along equal-height contours. Long diagonal triangles crossing the
    // camera shoulder made the lower edge of its highlight visibly serrated.
    const perimeter=contour(shoulder).getPoints(10),aperture=camWindow().getPoints(10);
    const angles=[...new Set([...perimeter,...aperture].map(p=>Math.atan2(p.y-1.04,p.x+.19)).concat(Array.from({length:144},(_,i)=>i*Math.PI/72-Math.PI)).map(a=>Math.round(a*1e8)/1e8))].sort((a,b)=>a-b);
    function radiusTo(points,ux,uy){
      let nearest=Infinity;
      for(let i=0;i<points.length-1;i++){
        const a=points[i],b=points[i+1],dx=b.x-a.x,dy=b.y-a.y,det=ux*dy-uy*dx;
        if(Math.abs(det)<1e-10)continue;
        const x=a.x+.19,y=a.y-1.04,k=(x*uy-y*ux)/det;
        const radius=(x*dy-y*dx)/det;
        if(radius>=0&&k>=-1e-7&&k<=1+1e-7)nearest=Math.min(nearest,radius);
      }
      return nearest;
    }
    const xyz=[],normals=[],uvs=[],faces=[],stepsAroundRamp=16;
    for(const a of angles){
      const ux=Math.cos(a),uy=Math.sin(a),innerR=radiusTo(aperture,ux,uy),outerR=radiusTo(perimeter,ux,uy);
      for(let j=0;j<=stepsAroundRamp+1;j++){
        let lo=innerR,hi=outerR;
        if(j===0)hi=lo;
        else if(j<=stepsAroundRamp)for(let k=0;k<20;k++){
          const r=(lo+hi)/2;if(islandDistance(-.19+r*ux,1.04+r*uy)<.22*j/stepsAroundRamp)lo=r;else hi=r;
        }
        const x=-.19+hi*ux,y=1.04+hi*uy,z=-.02+cameraRise(x,y);
        const normal=new T.Vector3((cameraRise(x+.0001,y)-cameraRise(x-.0001,y))/.0002,(cameraRise(x,y+.0001)-cameraRise(x,y-.0001))/.0002,-1).normalize();
        xyz.push(x,y,z,x,y,z+d);normals.push(...normal.toArray(),...normal.negate().toArray());uvs.push(x,y,x,y);
      }
    }
    const stride=2*(stepsAroundRamp+2);
    for(let i=0;i<angles.length;i++){
      const a=i*stride,b=((i+1)%angles.length)*stride;
      for(let j=0;j<stride-2;j+=2)faces.push(a+j,b+j,a+j+2,b+j,b+j+2,a+j+2,a+j+1,a+j+3,b+j+1,b+j+1,a+j+3,b+j+3);
      faces.push(a,a+1,b,b,a+1,b+1);
    }
    const panel=new T.BufferGeometry();panel.setAttribute("position",new T.Float32BufferAttribute(xyz,3));panel.setAttribute("normal",new T.Float32BufferAttribute(normals,3));panel.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));panel.setIndex(faces);add(g,panel,m);
    const positions=[],uv=[],indices=[];
    const inner=[],outer=[],inside=contour(shoulder).getPoints(10),outside=contour(0).getPoints(10);
    for(let i=1;i<inside.length;i++){
      const parts=Math.ceil(outside[i].distanceTo(outside[i-1])/.04);
      for(let j=0;j<parts;j++){
        inner.push(inside[i-1].clone().lerp(inside[i],j/parts));
        outer.push(outside[i-1].clone().lerp(outside[i],j/parts));
      }
    }
    const count=inner.length,steps=16;
    // Outer skin, seam wall, and underside all stay visible in the exploded view.
    for(let row=0;row<=2*steps+1;row++){
      const underside=row>steps,angle=(underside?2*steps+1-row:row)*Math.PI/(2*steps);
      const spread=Math.sin(angle),roll=1-Math.cos(angle);
      for(let j=0;j<count;j++){
        const radial=underside?d*spread/shoulder:0;
        const x=T.MathUtils.lerp(inner[j].x,outer[j].x,spread-radial),y=T.MathUtils.lerp(inner[j].y,outer[j].y,spread-radial);
        positions.push(x,y,-.02+drop*roll+cameraRise(x,y)*(1-spread*spread)+(underside?d*Math.cos(angle):0));uv.push(x,y);
        if(row){const a=(row-1)*count+j,b=(row-1)*count+(j+1)%count;indices.push(a,b,a+count,b,b+count,a+count);}
      }
    }
    const edge=new T.BufferGeometry();edge.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    edge.setAttribute("uv",new T.Float32BufferAttribute(uv,2));edge.setIndex(indices);edge.computeVertexNormals();add(g,edge,m);
  }
  function boardDetail(g,x,y,w,h){
    for(let i=0;i<14;i++){
      const px=x-w*.42+(i%7)*w*.135,py=y-h*.35+Math.floor(i/7)*h*.22;
      box(g,w*.072,h*.074,.021,i%4===0?contact:dark,px,py,-.018);
      for(const d of [-1,1])box(g,w*.014,h*.073,.022,steel,px+d*w*.037,py,-.019);
    }
    for(let i=0;i<8;i++){
      const px=x-w*.40+i*w*.095;
      wire(g,[[px,y+h*.11,-.013],[px+w*.032,y+h*.15,-.013],[px+w*.041,y+h*.22,-.013]],.0039,contact);
      torus(g,.008,.003,steel,px+w*.041,y+h*.23,-.014);
    }
    for(let i=0;i<6;i++){box(g,w*.061,.021,.009,contact,x-w*.34+i*w*.11,y+h*.41,-.014);}
  }
  function mounting(g,x,y){torus(g,.043,.011,contact,x,y,-.014);disc(g,.032,.006,dark,x,y,-.010);}
  // Bare camera packages, not the four exterior lens covers. Dimensions are illustrative.
  // Each tuple defines can width/height, barrel radius, pupil radius, projection and flex reach.
  const cameraPackages={
    "front-cam":[.159,.167,.055,.029,.048,.105],
    "main-cam":[.339,.338,.137,.081,.129,.190],
    tele:[.283,.280,.088,.049,.169,.100],
    wide:[.219,.209,.088,.065,.066,.132],
  };
  const opticalCoating=new T.MeshPhysicalMaterial({color:0x15272d,metalness:.34,roughness:.13,clearcoat:1,clearcoatRoughness:.045});
  const flexMask=paint(0x2b2524,.09,.65);
  function lensModule(g,[x,y]){
    const id=g.userData.id,front=id==="front-cam",main=id==="main-cam",tele=id==="tele";
    const [w,h,r,a,projection,reach]=cameraPackages[id],cut=w*(main ? .13 : .065);
    // Model in optical coordinates: -Z is the lens side until the selfie package is seated.
    const can=poly([[-w/2+cut,-h/2],[w/2-cut,-h/2],[w/2,-h/2+cut],[w/2,h/2-cut],[w/2-cut,h/2],[-w/2+cut,h/2],[-w/2,h/2-cut],[-w/2,-h/2+cut]]);
    const depth=front ? .085 : tele ? .185 : main ? .155 : .103;
    extr(g,can,depth,front?black:steel,0,0,-depth/2,.002);
    const foil=front?dark:main?copper:silver;
    extr(g,rounded(w*.94,h*.93,cut),.006,foil,0,0,depth/2,.001);
    if(front){
      const foilLand=poly([[-.053,-.043],[-.026,-.043],[-.026,-.026],[.003,-.026],[.003,-.048],[.048,-.048],[.048,.035],[.025,.035],[.025,.047],[-.016,.047],[-.016,.018],[-.053,.018]]);
      extr(g,foilLand,.001,paint(0xaf9255,.69,.44),0,0,depth/2+.007,.0004);
    }
    // A stamped front flange around a recessed dark barrel (no bright cosmetic rings).
    can.holes.push(hole(0,0,r*.94));extr(g,can,.009,front?dark:alu,0,0,-depth/2-.009,.001);
    const base=-depth/2-.010,tip=base-projection;
    const profile=[[r*.94,base+.006],[r*1.02,base],[r*1.02,base-projection*.25],[r*.88,base-projection*.29],[r*.86,tip+.011],[r*.80,tip],[a*1.08,tip],[a,tip+.010],[a,base],[r*.94,base+.006]].reverse();
    turned(g,0,0,profile,black);
    const lens=add(g,new T.SphereGeometry(a,40,18),opticalCoating,0,0,tip+.020);lens.scale.z=.012/a;
    torus(g,a*1.04,.002,flexMask,0,0,tip+.002);
    torus(g,r*.83,.002,dark,0,0,tip+.001);
    if(main||tele){
      for(const sx of [-1,1])for(const sy of [-1,1])
        box(g,w*.10,.007,.024,dark,sx*w*.38,sy*h*.41,base-.002);
    }
    if(front)for(const dx of [-.060,.060])disc(g,.004,.004,silver,dx,.056,base-.002);
    const sign=front?-1:1;
    for(const m of g.children){
      if(front){m.position.x=-m.position.x;m.position.z=-m.position.z;m.rotateOnWorldAxis(new T.Vector3(0,1,0),Math.PI);}
      m.position.x+=x;m.position.y+=y;
    }
    // Flex starts underneath the package. The plug has two contact banks on a
    // stiffened tab, not exposed edge fingers or a cable floating below the can.
    const first=g.children.length,angle=main?Math.PI/2:id==="wide"?Math.PI:0;
    const edge=main?w/2:h/2,neck=w*(tele ? .28 : .24),tab=neck*1.42,end=edge+reach;
    const z=sign*depth/2-.005,plugH=front ? .028 : .035;
    const tail=poly([[-neck,-edge+.023],[neck,-edge+.023],[neck,-end+plugH+.009],[tab,-end+plugH+.003],[tab,-end-.007],[-tab,-end-.007],[-tab,-end+plugH+.003],[-neck,-end+plugH+.009]]);
    extr(g,tail,.006,amber,0,0,z,.0007);
    if(main||id==="wide")box(g,neck*1.87,reach-.025,.002,flexMask,0,-edge-(reach-.025)/2,z-.001);
    const cy=-end+plugH/2,plugZ=z-.012;
    for(let lane=-2;lane<=2;lane++)box(g,neck*.055,reach-.015,.0008,copper,lane*neck*.27,-edge-(reach-.015)/2,z+.007);
    extr(g,rounded(tab*1.89,plugH,.003),.002,front?flexMask:silver,0,cy,z+.007,.0004);
    extr(g,rounded(tab*1.92,plugH,.003),.012,dark,0,cy,plugZ,.0006);
    box(g,tab*1.53,plugH*.23,.003,black,0,cy,plugZ-.0015);
    for(const row of [-1,1])for(let i=0;i<10;i++)
      box(g,tab*.074,plugH*.21,.002,contact,(i-4.5)*tab*.155,cy+row*plugH*.28,plugZ-.001);
    for(const m of g.children.slice(first)){
      m.position.applyAxisAngle(new T.Vector3(0,0,1),angle);m.rotateOnWorldAxis(new T.Vector3(0,0,1),angle);
      m.position.x+=x;m.position.y+=y;
    }
  }
  const group=id=>groups.get(id);
  const display=group("display");
  // Use concentric outlines for the lit panel, cover glass and housing seat.
  const frontW=1.599,frontH=3.279,frontR=.173,glassSeam=.007;
  plate(display,frontW,frontH,.042,frontR,glass);
  plate(display,1.49,3.12,.016,.12,paint(0x767c71,.58,.43),0,0,-.027);
  plate(display,1.42,2.93,.012,.1,carbon,0,.035,-.049);ribbon(display,-.27,-1.11,.23,.56,-.081);
  if(screenTexture){
    textures.push(screenTexture);
    const w=frontW-2*glassSeam,h=frontH-2*glassSeam;
    const screen=new T.ShapeGeometry(rounded(w,h,frontR-glassSeam),24),p=screen.attributes.position;
    // Sample inside the photographed bezel; the mesh supplies the only rounded edge.
    for(let i=0;i<p.count;i++)screen.attributes.uv.setXY(i,.5-p.getX(i)/w*(1-6/208),.5+p.getY(i)/h*(1-6/452));
    add(display,screen,new T.MeshBasicMaterial({map:screenTexture,toneMapped:false}),0,0,.057);
  }else disc(display,.042,.014,black,0,1.46,.061);
  const pads=group("foam");for(const [x,y] of [[-.48,-.20],[.39,.05]])disc(pads,.103,.011,foam,x,y,0);
  const shield=group("shield-front");plate(shield,.45,.52,.008,.025,silver,-.12,1.05);
  extr(shield,poly([[-.62,-.88],[.58,-.88],[.58,-.36],[.35,-.30],[.34,.75],[-.46,.75],[-.46,.13],[-.62,.04]]),.008,silver);
  const graphite=group("graphite");extr(graphite,poly([[-.67,-1.42],[.65,-1.42],[.65,.96],[.44,.96],[.44,1.39],[-.19,1.39],[-.19,1.04],[-.64,1.04],[-.64,.08],[-.51,.08],[-.51,-.27],[-.67,-.27]]),.009,carbon);
  const vc=group("vc");const chamber=poly([[-.6,-1.34],[.36,-1.34],[.36,-.81],[.61,-.61],[.61,1.28],[-.16,1.28],[-.16,1.04],[-.61,1.04]]);
  // Sealed perimeter with a shallow pressed face; no invented internal flow channels.
  extr(vc,chamber,.010,steel,0,0,0,.002);
  const pressed=poly([[-.574,-1.31],[.332,-1.31],[.332,-.799],[.581,-.598],[.581,1.252],[-.132,1.252],[-.132,1.013],[-.582,1.013]]);
  extr(vc,pressed,.015,dark,0,0,-.014,.004);
  // One die-cut strip: follow the outer edge up and over, then return on the inner edge.
  // Each rail ends independently; there is no adhesive across the bottom of the display.
  const displayPsa=new T.Shape();displayPsa.moveTo(-.775,-1.57);displayPsa.lineTo(-.775,1.44);
  displayPsa.quadraticCurveTo(-.775,1.605,-.61,1.605);displayPsa.lineTo(.12,1.605);
  displayPsa.lineTo(.12,1.515);displayPsa.lineTo(.52,1.515);displayPsa.lineTo(.52,1.605);displayPsa.lineTo(.62,1.605);
  displayPsa.quadraticCurveTo(.775,1.605,.775,1.45);displayPsa.lineTo(.775,-1.57);
  displayPsa.quadraticCurveTo(.775,-1.605,.735,-1.605);displayPsa.lineTo(.735,-1.47);displayPsa.lineTo(.749,-1.47);displayPsa.lineTo(.749,1.45);
  displayPsa.quadraticCurveTo(.749,1.565,.565,1.565);displayPsa.lineTo(.565,1.475);displayPsa.lineTo(.08,1.475);
  displayPsa.lineTo(.08,1.36);displayPsa.lineTo(-.20,1.36);displayPsa.lineTo(-.20,1.395);displayPsa.lineTo(.018,1.395);
  displayPsa.lineTo(.018,1.55);displayPsa.lineTo(-.61,1.55);displayPsa.quadraticCurveTo(-.749,1.55,-.749,1.44);
  displayPsa.lineTo(-.749,-1.47);displayPsa.lineTo(-.735,-1.47);displayPsa.lineTo(-.735,-1.605);
  displayPsa.quadraticCurveTo(-.775,-1.605,-.775,-1.57);displayPsa.closePath();
  extr(group("display-psa"),displayPsa,.009,tape,0,0,0,.002);
  const railStart=-.191,railDepth=.422,railCenter=railStart+railDepth/2;
  function sideKey(id,side,y,h,w){
    for(const [width,height,x] of [[w,h,.800],[w*.79,h*.85,.815]]){
      const key=extr(group(id),rounded(width,height,Math.min(width,height)*.42),.017,rail,side*x,y,railCenter,.003);
      key.rotation.y=side*Math.PI/2;
    }
  }
  sideKey("binding",-1,.60,.40,.163);
  sideKey("binding",-1,.20,.19,.163);
  const frame=group("housing");rim(frame,1.586,3.266,.47,.17,.052,resin,0,0,-.225);
  const band=rounded(frontW,frontH,frontR);band.holes.push(rounded(1.53,3.21,.14));
  add(frame,new T.ExtrudeGeometry(band,{depth:railDepth,bevelSize:.015,bevelThickness:.030,bevelSegments:8,curveSegments:10}),rail,0,0,railStart);
  for(const x of [-.50,-.345])extr(frame,rounded(.136,.060,.030),.008,black,x,-1.649,-.015,.002).rotation.x=Math.PI/2;
  disc(frame,.014,.008,black,.208,-1.657,-.015).rotation.x=0;
  box(frame,.237,.013,.16,black,0,-1.655,-.019);
  const carrier=rounded(1.49,3.12,.13);carrier.holes.push(rounded(1.16,1.58,.08,0,-.35),rounded(.66,.41,.06,-.17,1.10));
  extr(frame,carrier,.039,alu,0,0,.047);
  for(const x of [-.71,.71])for(const y of [-1.38,-.99,.39,1.39]){disc(frame,.064,.073,steel,x,y,.055);disc(frame,.029,.009,black,x,y,.097);}
  ribbon(group("side-fpc"),-.74,.52,.084,.85);
  sideKey("ai-key",1,.75,.213,.175);
  ribbon(group("ai-fpc"),.72,.72,.075,.42);
  const sim=group("sim");rim(sim,.40,.30,.026,.023,.032,steel,.42,-1.44);box(sim,.44,.037,.07,resin,.42,-1.605,.009);
  rim(group("front-bracket"),.24,.22,.036,.026,.033,steel,0,1.45);
  lensModule(group("front-cam"),[0,1.45]);
  const rec=group("receiver"),recX=.14,recY=1.53;
  extr(rec,rounded(.295,.144,.024),.078,steel,recX,recY,-.036,.005);
  extr(rec,rounded(.279,.130,.021),.010,black,recX,recY,.043,.002);
  const grille=rounded(.257,.112,.022);
  for(const y of [-.026,0,.026])grille.holes.push(rounded(.179,.012,.006,0,y));
  extr(rec,grille,.005,alu,recX,recY,.055,.001);
  rim(rec,.283,.136,.012,.022,.010,foam,recX,recY,.059);
  for(const x of [.032,.089])box(rec,.041,.029,.006,contact,x,recY+.035,-.043);
  ribbon(group("main-fpc"),.48,-.39,.20,2.16,0,.12);
  const vib=group("vibrator"),vx=.60,vy=-1.433;
  extr(vib,rounded(.206,.189,.026),.134,steel,vx,vy,-.067,.007);
  rim(vib,.214,.196,.008,.028,.008,silver,vx,vy,-.068);
  extr(vib,rounded(.188,.169,.023),.009,alu,vx,vy,-.077,.003);
  extr(vib,rounded(.171,.146,.016),.007,foam,vx,vy,.071,.002);
  const flexFilm=paint(0x99642c,.29,.47);
  extr(vib,poly([[-.087,-.075],[-.042,-.075],[-.042,-.107],[-.013,-.126],[-.013,-.143],[-.057,-.143],[-.087,-.114]]),.009,flexFilm,vx,vy,-.061,.001);
  for(const dx of [-.048,-.029])box(vib,.012,.017,.003,contact,vx+dx,vy-.132,-.063);
  const battery=group("battery");plate(battery,1.22,1.88,.14,.074,silver,-.02,-.40);
  plate(battery,1.16,1.82,.015,.052,carbon,-.02,-.40,-.027);ribbon(battery,-.38,.62,.22,.32);
  const label=document.createElement("canvas");label.width=320;label.height=448;const ctx=label.getContext("2d");ctx.fillStyle="#353a3b";ctx.fillRect(0,0,320,448);ctx.fillStyle="#d3d6ce";ctx.font="bold 32px sans-serif";ctx.fillText("Li-ion",22,72);ctx.font="18px monospace";ctx.fillText(capacity?capacity+" mAh":"POWER CELL",22,109);ctx.font="12px monospace";ctx.fillText("RECHARGEABLE  /  CELL",22,151);ctx.fillStyle="#a7aea8";ctx.font="12px monospace";ctx.fillText("LITHIUM ION",22,195);ctx.fillText("POUCH ASSEMBLY",22,215);
  ctx.strokeStyle="#c0c5bf";ctx.lineWidth=2;ctx.strokeRect(22,248,42,26);ctx.fillRect(64,256,4,9);for(let i=0;i<3;i++)ctx.fillRect(27+i*12,253,8,16);
  for(let i=0;i<49;i++)ctx.fillRect(22+i*4,344,1+(i%3),34);
  const tex=new T.CanvasTexture(label);tex.colorSpace=T.SRGBColorSpace;tex.repeat.x=-1;tex.offset.x=1;textures.push(tex);
  const print=add(battery,new T.PlaneGeometry(.99,1.54),new T.MeshStandardMaterial({map:tex,roughness:.68}),-.02,-.40,-.042);print.rotation.y=Math.PI;
  const usb=group("usb"),usbBoard=poly([[-.207,-1.51],[-.161,-1.54],[.167,-1.54],[.182,-1.50],[.319,-1.50],[.355,-1.46],[.355,-1.337],[.297,-1.337],[.270,-1.273],[.141,-1.273],[.103,-1.294],[-.165,-1.294],[-.207,-1.338]]);
  usbBoard.holes.push(hole(.296,-1.435,.024));extr(usb,usbBoard,.024,board,0,0,0,.004);
  boardDetail(usb,.033,-1.40,.40,.18);rim(usb,.188,.046,.014,.010,.010,dark,.038,-1.32,-.018);
  // The socket extends from its board-side back toward the phone's bottom edge (-Y).
  rim(usb,.30,.111,.125,.045,.024,steel,0,-1.526,-.058).rotation.x=Math.PI/2;
  plate(usb,.265,.078,.008,.03,dark,0,-1.526,-.058).rotation.x=Math.PI/2;
  extr(usb,rounded(.182,.020,.010),.079,black,0,-1.535,-.058,.002).rotation.x=Math.PI/2;
  ["main-cam","tele","wide"].forEach((id,i)=>lensModule(group(id),optics[i]));
  const fod=group("fod");plate(fod,.18,.20,.032,.025,board,.04,-.86);
  extr(fod,rounded(.143,.150,.011),.019,black,.04,-.86,.035,.002);
  extr(fod,rounded(.097,.106,.008),.005,optic,.04,-.86,.056,.001);
  ribbon(fod,.11,-1.01,.068,.21);
  const spk=group("speaker"),chassis=poly([[-.663,-1.49],[-.602,-1.557],[-.236,-1.557],[-.183,-1.506],[-.183,-1.286],[-.227,-1.286],[-.227,-1.213],[-.328,-1.213],[-.357,-1.246],[-.626,-1.246],[-.663,-1.282]]);
  chassis.holes.push(hole(-.263,-1.253,.020));extr(spk,chassis,.115,black,0,0,-.047,.005);
  const lid=poly([[-.625,-1.481],[-.592,-1.519],[-.249,-1.519],[-.218,-1.483],[-.218,-1.311],[-.267,-1.311],[-.304,-1.35],[-.365,-1.35],[-.395,-1.294],[-.625,-1.294]]);
  extr(spk,lid,.008,steel,0,0,-.058,.003);
  rim(spk,.307,.083,.062,.027,.013,foam,-.423,-1.554,.011).rotation.x=Math.PI/2;
  extr(spk,poly([[-.217,-1.43],[-.174,-1.43],[-.148,-1.39],[-.112,-1.39],[-.112,-1.335],[-.171,-1.335],[-.196,-1.378],[-.217,-1.378]]),.007,flexFilm,0,0,-.015,.001);
  for(const y of [-1.372,-1.351])box(spk,.028,.013,.004,contact,-.136,y,-.018);
  // Port locations follow the hardware diagram; the MEMS packages are illustrative.
  for(const [id,x,y] of [["mic-top",.50,1.50],["mic-bottom",.208,-1.46]]){
    const mic=group(id),base=rounded(.085,.063,.004),portX=.019;
    base.holes.push(hole(portX,0,.006));extr(mic,base,.006,dark,x,y,-.006,.0005);
    extr(mic,rounded(.080,.058,.006),.046,silver,x,y,0,.002);
    const land=new T.Shape();land.absarc(0,0,.022,0,Math.PI*2,false);land.holes.push(hole(0,0,.006));
    extr(mic,land,.001,contact,x+portX,y,-.0075,.0003);
    for(const dx of [-.032,-.015])for(const dy of [-.015,.015])box(mic,.010,.014,.0015,contact,x+dx,y+dy,-.007);
  }
  const prox=group("prox");extr(prox,poly([[-.061,-.094],[.030,-.094],[.064,-.057],[.064,.081],[-.061,.081]]),.021,board,-.62,1.40,0,.002);
  extr(prox,rounded(.088,.057,.008),.020,black,-.62,1.423,.023,.002);
  for(const dx of [-.022,.022])disc(prox,.013,.004,optic,-.62+dx,1.423,.047);
  const main=group("board");const outline=poly([[-.71,1.41],[-.63,1.53],[-.12,1.53],[-.08,1.49],[.44,1.49],[.47,1.54],[.59,1.54],[.69,1.43],[.69,1.12],[.64,1.07],[.68,.99],[.68,.48],[.57,.38],[.28,.38],[.21,.54],[-.44,.54],[-.52,.60],[-.71,.60]]);
  for(const [x,y,r] of optics)outline.holes.push(rounded(2*r+.016,2*r+.016,.047,x,y));extr(main,outline,.035,board);
  function shieldCan(x,y,w,h){rim(main,w,h,.072,.02,.009,steel,x,y,-.074);plate(main,w-.012,h-.012,.009,.016,silver,x,y,-.088);}
  shieldCan(.43,1.20,.31,.34);shieldCan(.43,.81,.31,.23);
  for(const [x,y,w,h] of [[-.24,1.48,.57,.06],[-.23,1.04,.60,.055],[-.12,.595,.66,.07],[.46,.48,.30,.13]])boardDetail(main,x,y,w,h);
  for(const [x,y,w,h] of [[.39,1.22,.42,.37],[.38,.81,.42,.28],[-.17,1.06,.50,.14]]){
    plate(main,w,h,.035,.018,carbon,x,y,.044);plate(main,w*.86,h*.73,.013,.01,silver,x,y,.086);
  }
  for(const [x,y] of [[.17,1.42],[-.39,1.032],[-.06,.60]]){
    plate(main,.16,.064,.022,.012,black,x,y,-.025);
    for(let i=0;i<9;i++)box(main,.007,.029,.008,contact,x-.060+i*.015,y,-.035);
  }
  for(let i=0;i<10;i++)box(main,.012,.06,.008,contact,.26+i*.026,1.438,-.012);
  for(const [x,y] of [[.41,1.19],[.43,.80]]){rim(main,.27,.17,.006,.014,.01,steel,x,y,-.084);}
  mounting(main,.58,1.40);mounting(main,.53,.48);
  const stack=group("stack"),stackCard=poly([[-.24,-.406],[.12,-.406],[.12,-.347],[.236,-.347],[.261,-.31],[.261,.341],[.19,.418],[-.14,.418],[-.14,.337],[-.244,.337]]);
  stackCard.holes.push(hole(.174,.341,.027));extr(stack,stackCard,.033,board,.39,.99,0,.004);
  plate(stack,.32,.27,.055,.02,steel,.39,1.13,-.065);boardDetail(stack,.39,.78,.43,.25);
  wire(group("cable"),[[.63,-1.40,.008],[.67,-1.12,.008],[.69,-.83,.013],[.69,.33,.02],[.58,.64,.011]],.017,dark);
  for(const [x,y] of [[.63,-1.40],[.58,.64]]){
    disc(group("cable"),.032,.012,steel,x,y,.009);torus(group("cable"),.021,.005,contact,x,y,.019);
    disc(group("cable"),.009,.005,dark,x,y,.018);
  }
  // Relief along the lens-side edge: the shield must not bisect the wide aperture.
  extr(group("shield-rear"),poly([[.10,.56],[.68,.56],[.68,1.42],[.238,1.42],[.238,.66],[.10,.66]]),.009,carbon,0,0,0,.003);
  const coil=group("wlc");extr(coil,poly([[-.61,.55],[.57,.55],[.61,.43],[.61,-.91],[.38,-1.05],[.38,-1.39],[-.33,-1.39],[-.33,-1.06],[-.61,-1.06]]),.013,carbon);
  // Wind to the flex shoulder; return the inner terminal behind the insulated backing.
  const turns=[];for(let i=0;i<=640;i++){const a=Math.PI/3+(i-640)*Math.PI/24,r=.24+i*.00048;turns.push(new T.Vector3(Math.cos(a)*r,Math.sin(a)*r,-.017));}
  add(coil,new T.TubeGeometry(new T.CatmullRomCurve3(turns),640,.008,5,false),copper);ribbon(coil,.27,.60,.15,.27);
  wire(coil,[turns[640].toArray(),[.277,.486,-.017],[.271,.505,-.009]],.008,copper);
  wire(coil,[turns[0].toArray(),[turns[0].x,turns[0].y,.019],[.10,.265,.023],[.247,.48,.021],[.25,.506,.016]],.007,copper);
  // Molded upper carrier, not the four circular apertures of the cosmetic trim.
  const top=group("top-carrier"),molding=paint(0x294c4c,.12,.46);
  const topShape=poly([[-.74,1.39],[-.62,1.53],[-.13,1.53],[-.10,1.57],[.54,1.57],[.72,1.43],[.72,1.11],[.67,1.06],[.67,.77],[.72,.74],[.72,.51],[.59,.40],[.32,.40],[.32,.46],[-.18,.46],[-.23,.51],[-.59,.51],[-.71,.61],[-.71,.83],[-.75,.86]]);
  const bays=[rounded(.895,.876,.105,-.19,1.04),rounded(.295,.53,.05,.465,1.17),rounded(.245,.31,.03,.45,.65)];
  const seats=[[-.664,1.40],[.62,1.43],[-.625,.63],[.615,.52]];
  topShape.holes.push(...bays,...seats.map(([x,y])=>hole(x,y,.029)));extr(top,topShape,.078,molding,0,0,-.027,.008);
  for(const [x,y] of seats){const boss=new T.Shape();boss.absarc(0,0,.052,0,2*Math.PI,false);boss.holes.push(hole(0,0,.029));extr(top,boss,.068,molding,x,y,-.083,.003);}
  for(const [x,y,w,h] of [[-.693,1.04,.028,.52],[.29,1.06,.024,.82],[.635,.96,.024,.41],[.44,.89,.25,.024],[-.24,1.511,.64,.024]]){
    plate(top,w,h,.055,.009,molding,x,y,-.061);
  }
  const bot=group("bottom-carrier"),bracket=poly([[-.731,-1.46],[-.62,-1.58],[-.17,-1.58],[-.15,-1.50],[.16,-1.50],[.18,-1.58],[.62,-1.58],[.72,-1.46],[.72,-1.21],[.58,-1.17],[.40,-1.22],[.35,-1.28],[-.17,-1.28],[-.22,-1.18],[-.64,-1.18],[-.73,-1.25]]);
  bracket.holes.push(hole(-.65,-1.39,.030),hole(.65,-1.39,.030),rounded(.21,.086,.018,.31,-1.39));
  extr(bot,bracket,.048,resin,0,0,0,.006);
  for(const x of [-.65,.65]){const boss=rounded(.108,.117,.037);boss.holes.push(hole(0,0,.030));extr(bot,boss,.043,resin,x,-1.39,-.042,.002);}
  extr(bot,rounded(.37,.155,.023),.009,steel,-.39,-1.385,-.012,.003);
  const screws=group("screws");for(const [x,y] of [...seats,[-.65,-1.39],[.65,-1.39]]){
    disc(screws,.022,.151,steel,x,y,.056);disc(screws,.052,.016,dark,x,y,-.024);
    const head=new T.Shape();head.absarc(0,0,.052,0,Math.PI*2,false);
    head.holes.push(poly([[-.007,-.030],[.007,-.030],[.007,-.007],[.030,-.007],[.030,.007],[.007,.007],[.007,.030],[-.007,.030],[-.007,.007],[-.030,.007],[-.030,-.007],[-.007,-.007]]));
    extr(screws,head,.012,rail,x,y,-.044,.001);
    const turns=[];for(let i=0;i<=50;i++){const a=i*Math.PI/5;turns.push([x+.022*Math.cos(a),y+.022*Math.sin(a),-.009+i*.0027]);}
    wire(screws,turns,.0035,steel);
  }
  // The upper portion is an open perimeter; the lower portion widens into the backing.
  const psa=rounded(1.52,3.19,.15),opening=rounded(1.43,1.52,.107,0,.792);
  psa.holes.push(opening,rounded(.47,.165,.023,-.29,-1.22));extr(group("inlay-psa"),psa,.007,tape,0,0,0,.002);
  const [fx,fy,fr]=flashSeat,flash=group("flash");plate(flash,.28,.30,.024,.026,board,fx,fy);
  extr(flash,rounded(.13,.13,.012),.020,alu,fx,fy,-.026,.002);
  disc(flash,.046,.007,paint(0xead693,.12,.30),fx,fy,-.031);
  const diffuser=new T.MeshPhysicalMaterial({color:0xf4ead1,roughness:.27,clearcoat:.65,clearcoatRoughness:.16});
  disc(group("flash-lens"),fr,.033,black,fx,fy,-.174);
  disc(group("flash-lens"),fr*.40,.032,diffuser,fx,fy,-.196);
  for(let i=2;i<=4;i++)torus(group("flash-lens"),fr*i*.085,.002,diffuser,fx,fy,-.214);
  const bezel=group("deco-frame");
  // The molded support is a stepped pocket on an open, ribbed tray.
  // The thin, visible four-hole metal face belongs to the separate deco part.
  const framePC=paint(0x292b30,.08,.49);
  const web=camWindow();
  for(const [x,y,r] of windows)web.holes.push(hole(x,y,r+.041));
  web.holes.push(rounded(.11,.10,.025,-.19,1.04));
  extr(bezel,web,.025,framePC,0,0,-.180,.003);
  rim(bezel,.95,.99,.107,.175,.019,framePC,-.19,1.04,-.162);
  function turned(g,x,y,profile,mat){
    const geo=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),72);
    geo.rotateX(Math.PI/2);return add(g,geo,mat,x,y);
  }
  for(const [x,y,r] of windows){
    // Revolve the section in axial order. Each collar has an open through-bore.
    turned(bezel,x,y,[[r+.010,-.206],[r+.037,-.206],[r+.046,-.196],[r+.046,-.075],[r+.039,-.064],[r-.006,-.064],[r-.006,-.117],[r+.010,-.117],[r+.010,-.206]],framePC);
    // Keep the metal rings seated on the molded frame in every view.
    turned(bezel,x,y,[[r+.010,-.345],[r-.009,-.345],[r-.012,-.339],[r-.012,-.319],[r-.025,-.319],[r-.025,-.149],[r+.005,-.149],[r+.006,-.236],[r+.018,-.244],[r+.021,-.253],[r+.021,-.330]].reverse(),rail).position.z=-.030;
    // Diamond-cut lip, satin side wall and a recessed ledge for the cover glass.
    turned(bezel,x,y,[[r+.021,-.330],[r+.016,-.342],[r+.010,-.345]].reverse(),lip).position.z=-.030;
  }
  for(const [x,y,w,h] of [[-.19,1.30,.075,.022],[-.19,.80,.096,.022],[-.43,1.04,.022,.098],[.05,1.04,.022,.111]])
    plate(bezel,w,h,.074,.006,framePC,x,y,-.150);
  for(const y of [.78,1.29])extr(bezel,poly([[-.675,-.042],[-.631,-.042],[-.631,.042],[-.695,.042],[-.695,-.015]]),.128,framePC,0,y,-.121,.004);
  backPlate(group("inlay"),1.625,3.305,.018,inlayFinish);
  const skin=group("inlay"),badge=paint(0x95969c,.72,.38),ink=paint(0x37383d,.36,.48);
  // The reference has four straight upper strokes and two curved lower arches.
  const mark=new T.Shape();mark.moveTo(-.096,-.073);mark.lineTo(-.043,.105);
  mark.lineTo(0,-.032);mark.lineTo(.043,.105);mark.lineTo(.096,-.073);mark.lineTo(.090,-.073);
  mark.bezierCurveTo(.079,-.029,.059,-.003,.042,-.003);mark.bezierCurveTo(.022,-.003,.010,-.025,0,-.048);
  mark.bezierCurveTo(-.010,-.025,-.022,-.003,-.042,-.003);mark.bezierCurveTo(-.059,-.003,-.079,-.029,-.090,-.073);mark.closePath();
  // A flush two-finish inlay: the face has an actual cutout, not overlapping decals.
  const face=new T.Shape();face.absarc(0,0,.141,0,2*Math.PI,false);face.holes.push(mark);
  for(const [shape,finish] of [[face,badge],[mark,ink]]){
    const geo=new T.ShapeGeometry(shape,48);geo.rotateY(Math.PI);geo.scale(1/bodyWidthScale,1,1);add(skin,geo,finish,0,0,-.036);
  }
  const edge=turned(skin,0,0,[[.141,-.036],[.143,-.035],[.144,-.032],[.144,-.018]],badge);
  edge.scale.x=1/bodyWidthScale; // Keep the badge circular under the body's width correction.
  extr(group("deco"),windowPlate(),.028,decoFinish,0,0,-.191,.005);
  const lightWellFinish=black.clone();lightWellFinish.userData.assembledOnly=true;
  for(const [i,[x,y,r]] of windows.entries()){
    const cover=group("cover-lens");
    turned(cover,x,y,[[0,-.230],[r-.016,-.230],[r-.012,-.234],[r-.012,-.243],[r-.018,-.248],[r*.65,-.251],[0,-.252]].reverse(),clear);
    // Black print under the glass and a light well keep the silver can out of view.
    const aperture=[cameraPackages["main-cam"][3],cameraPackages.tele[3],cameraPackages.wide[3],fr*.42][i];
    const mask=new T.Shape();mask.absarc(0,0,r-.012,0,2*Math.PI,false);mask.holes.push(hole(0,0,aperture));
    extr(cover,mask,.004,black,x,y,-.231,0);
    if(i<optics.length)turned(bezel,x,y,[[aperture*1.17,.075],[aperture,-.185],[aperture+.007,-.185],[aperture*1.17+.006,.075]],lightWellFinish);
  }
  // One draw per finish per part, rather than one per solder pad or screw thread.
  for(const g of layers){
    const buckets=new Map();for(const m of [...g.children]){m.updateMatrix();const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();geo.applyMatrix4(m.matrix);
      if([glass,decoFinish,silver,alu,steel,copper].includes(m.material)){
        const pos=geo.getAttribute("position"),norm=geo.getAttribute("normal"),n=new T.Vector3();
        // A shallow crown on broad stamped/laminated faces rolls a softbox reflection across the face.
        for(let i=0;i<norm.count;i++){n.fromBufferAttribute(norm,i);if(Math.abs(n.z)>.97){n.x+=(pos.getX(i)-m.position.x)*.105;n.y+=(pos.getY(i)-m.position.y)*.043;n.normalize();norm.setXYZ(i,n.x,n.y,n.z);}}
      }
      if(!buckets.has(m.material))buckets.set(m.material,[]);buckets.get(m.material).push(geo);m.geometry.dispose();g.remove(m);}
    for(const [mat,geos] of buckets){const mesh=new T.Mesh(mergeGeometries(geos),mat.clone());mesh.material.userData.alpha=mat.opacity;mesh.castShadow=!mat.transparent;mesh.receiveShadow=true;g.add(mesh);geos.forEach(geo=>geo.dispose());}
    g.userData.box=new T.Box3().setFromObject(g);g.userData.visibility=1;
  }
  // The callout drawing is viewed obliquely from the display side; in rear view
  // the camera island sits on the viewer's left, with the flash at upper right.
  root.scale.x=-bodyWidthScale;
  return {root,layers,textures,setCapacity(value){
    ctx.fillStyle="#353a3b";ctx.fillRect(16,85,300,36);ctx.fillStyle="#d3d6ce";ctx.font="18px monospace";
    ctx.fillText(value?value+" mAh":"POWER CELL",22,109);tex.needsUpdate=true;
  }};
}
