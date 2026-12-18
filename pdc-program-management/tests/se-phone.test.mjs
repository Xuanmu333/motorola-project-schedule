import test from "node:test";
import assert from "node:assert/strict";
import { buildPhone } from "../src/app/function/se/phone-model.js";
import { phoneParts } from "../src/app/function/se/phone-parts.ts";
import { Raycaster, Texture, Vector3 } from "three";

test("each CAD callout has its own pickable geometry, finite bounds and assembly seat", () => {
  const canvas = {getContext:()=>({fillRect(){},fillText(){},strokeRect(){}})};
  const previous = globalThis.document;
  globalThis.document = {createElement:()=>canvas};
  try {
    const wallpaper=new Texture(),{layers}=buildPhone("4000",wallpaper);
    const display=layers.find(g=>g.userData.id==="display");
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const ray=new Raycaster(new Vector3(sx*.744,sy*1.588,2),new Vector3(0,0,-1));
      assert.equal(ray.intersectObjects(display.children)[0]?.object.material.map,wallpaper,"All four inner corners show the screen, not the bezel");
    }
    assert.equal(layers.length,42);
    assert.equal(new Set(layers.map(g=>g.userData.id)).size,42);
    assert.deepEqual(layers.map(g=>g.userData.name),phoneParts.map(p=>p.name));
    for(const g of layers){
      assert.ok(g.children.length>0,g.userData.id);
      const b=g.userData.box;
      assert.ok(!b.isEmpty()&&[...b.min.toArray(),...b.max.toArray(),g.userData.station,g.userData.seat].every(Number.isFinite),g.userData.id);
    }
    const find=id=>layers.find(g=>g.userData.id===id).userData;
    assert.ok(find("mic-top").box.min.y>1.4&&find("mic-bottom").box.max.y< -1.4);
    assert.ok(find("receiver").box.min.y>1.3&&find("speaker").box.max.y< -1.1);
    const flexParts=layers.filter(g=>g.children.some(m=>m.material.color.getHex()===0xb87825));
    assert.deepEqual(flexParts.map(g=>g.userData.id),["display","side-fpc","front-cam","ai-fpc","main-fpc","battery","main-cam","tele","wide","fod","wlc"]);
    for(const {children:meshes,userData:{id}} of flexParts){
      const film=meshes.find(m=>m.material.color.getHex()===0xb87825);
      const pads=meshes.find(m=>m.material.color.getHex()===0xdab675).geometry;
      pads.computeBoundingBox();
      const vertices=pads.attributes.position;
      if(["front-cam","main-cam","tele","wide"].includes(id)){
        const plug=meshes.find(m=>m.material.color.getHex()===0x20262b);
        assert.equal(vertices.count,20*36,`${id}: two banks of ten illustrative connector contacts`);
        for(let i=0;i<vertices.count;i+=36){
          const center=new Vector3();
          for(let j=i;j<i+36;j++)center.add(new Vector3().fromBufferAttribute(vertices,j));
          center.divideScalar(36);center.z=-1;
          const probe=new Raycaster(center,new Vector3(0,0,1));
          const seat=probe.intersectObject(plug)[0],backing=probe.intersectObject(film)[0];
          assert.ok(seat&&backing&&Math.abs(seat.point.z-pads.boundingBox.max.z)<.001&&backing.point.z-seat.point.z<.014,`${id}: contact sits on a flex-backed connector`);
        }
        continue;
      }
      const fingerEdges=new Set();
      for(let i=0;i<vertices.count;i++){
        const origin=new Vector3(vertices.getX(i),vertices.getY(i),-1);
        const surface=new Raycaster(origin,new Vector3(0,0,1)).intersectObject(film)[0];
        assert.ok(surface&&Math.abs(surface.point.z-pads.boundingBox.max.z)<1e-5,`${id}: gold finger corners must touch the film`);
        fingerEdges.add(vertices.getX(i));
      }
      const edges=[...fingerEdges].sort((a,b)=>a-b);
      assert.equal(edges.length,14,`${id}: seven separate fingers`);
      for(let i=0;i<edges.length;i+=2)for(const x of [edges[i]+1e-5,edges[i+1]-1e-5])for(const y of [pads.boundingBox.min.y+1e-5,pads.boundingBox.max.y-1e-5]){
        const first=new Raycaster(new Vector3(x,y,-1),new Vector3(0,0,1)).intersectObjects(meshes)[0];
        assert.ok(first?.object.geometry===pads,`${id}: finger must be exposed on the terminal face`);
      }
    }
    assert.ok(find("usb").box.max.y<find("board").box.min.y);
    const usbMeshes=layers.find(g=>g.userData.id==="usb").children;
    const fromBottom=x=>new Raycaster(new Vector3(x,-2,-.058),new Vector3(0,1,0)).intersectObjects(usbMeshes)[0];
    const rimHit=fromBottom(.14),socketBack=fromBottom(.108),tongue=fromBottom(0);
    assert.ok(rimHit&&socketBack&&socketBack.distance-rimHit.distance>.10,"USB socket opens toward the bottom edge");
    assert.ok(tongue.distance>rimHit.distance && tongue.distance<socketBack.distance,"USB tongue is recessed between the lip and socket back");
    const fromFront=new Raycaster(new Vector3(0,-1.60,-1),new Vector3(0,0,1)).intersectObjects(usbMeshes)[0];
    assert.ok(fromFront?.point.z<-.10,"The PCB face shows the metal shell, not the opening");
    assert.ok(find("cover-lens").station<find("deco").station);
    assert.equal(find("flash-lens").material,"PMMA");
    assert.equal(find("cover-lens").material,"GG3");
    const hit=(id,x,y)=>new Raycaster(new Vector3(x,y,-2),new Vector3(0,0,1))
      .intersectObjects(layers.find(g=>g.userData.id===id).children).length>0;
    const opticsFace=(id,x,y,direction)=>new Raycaster(new Vector3(x,y,2*direction),new Vector3(0,0,-direction))
      .intersectObjects(layers.find(g=>g.userData.id===id).children)[0]?.object.material;
    assert.ok(opticsFace("front-cam",0,1.45,1).isMeshPhysicalMaterial);
    for(const [id,x,y] of [["main-cam",-.43,1.28],["tele",-.43,.80],["wide",.05,.80]]){
      assert.ok(opticsFace(id,x,y,-1).isMeshPhysicalMaterial,`${id}: optical face points to rear window`);
      assert.ok(!opticsFace(id,x,y,1).isMeshPhysicalMaterial);
    }
    assert.ok(!opticsFace("front-cam",0,1.45,-1).isMeshPhysicalMaterial);
    assert.ok(!hit("front-bracket",0,1.45)&&hit("front-bracket",.107,1.45));
    assert.ok(find("speaker").box.max.x<0 && find("mic-bottom").box.min.x>0 && find("sim").box.min.x>find("mic-bottom").box.min.x);
    for(const id of ["mic-top","mic-bottom"]){
      const x=id==="mic-top"?.50:.208,y=id==="mic-top"?1.50:-1.46;
      const fromLand=dx=>new Raycaster(new Vector3(x+dx,y,-1),new Vector3(0,0,1)).intersectObjects(layers.find(g=>g.userData.id===id).children)[0];
      assert.ok(fromLand(.019).distance>fromLand(.029).distance+.005,"Sound inlet is recessed inside the ground ring");
    }
    for(const x of [-.65,.65])assert.ok(!hit("bottom-carrier",x,-1.39)&&hit("screws",x,-1.39),"Screws align with bottom carrier bores");
    for(const x of [-.5,0,.5])assert.ok(!hit("display-psa",x,-1.59),"No adhesive bridge between the free ends");
    for(const x of [-.76,.76])for(const y of [-1.55,0,1.30])assert.ok(hit("display-psa",x,y),"Both adhesive rails remain intact");
    assert.ok(!hit("display-psa",.30,1.58)&&hit("display-psa",.30,1.49),"The top edge steps around an open notch");
    for(const x of [-.40,-.06,.30]){
      assert.ok(hit("shield-front",x,.745),"The lower front shield reaches the same height across its top edge");
      assert.ok(!hit("shield-front",x,.765),"The gap above the front shield stays open");
    }
    // In the assembled side profile the curved rear shoulder replaces part of the metal band.
    const surface=(x,y)=>new Raycaster(new Vector3(x,y,-2),new Vector3(0,0,1))
      .intersectObjects(layers.find(g=>g.userData.id==="inlay").children)[0].point.z;
    const innerSurface=new Raycaster(new Vector3(0,-.6,2),new Vector3(0,0,-1))
      .intersectObjects(layers.find(g=>g.userData.id==="inlay").children)[0].point.z;
    assert.ok(Math.abs(innerSurface-surface(0,-.6)-.018)<1e-5,"Rear inlay has a thin wall independent of its curved edge");
    for(const y of [.34,.40,.46,.50]){
      const z=surface(-.19,y);
      for(let x=-.44;x<=.05;x+=.017)assert.ok(Math.abs(surface(x,y)-z)<.0001,"The straight lower camera shoulder has a continuous horizontal contour");
    }
    for(const side of [-1,1]){
      const depths=[.74,.77,.80,.81].map(x=>surface(x*side,-.40));
      assert.ok(depths[1]>depths[0] && depths[2]>depths[1] && depths[3]>depths[2]);
      assert.ok(depths[3]-depths[0]>.16);
      assert.ok(Math.abs(surface(0,side*1.65)-depths[3])<.015);
    }
    const band=layers.find(g=>g.userData.id==="housing").children.find(m=>m.material.color.getHex()===0x383a40);
    band.geometry.computeBoundingBox();
    const bandDepth=band.geometry.boundingBox;
    assert.ok(bandDepth.max.z-bandDepth.min.z<.50);
    const assembledZ=(id,z)=>find(id).seat*.18+z*.30;
    assert.ok(Math.abs(assembledZ("housing",bandDepth.min.z)-assembledZ("inlay",.215))<.01);
    // The reference shows a two-by-two set of GG3 windows, not four cameras.
    for(const [x,y] of [[-.43,1.28],[-.43,.80],[.05,.80],[.05,1.28]]){
      assert.ok(hit("cover-lens",x,y));
      assert.equal(hit("deco",x,y),false);
      assert.equal(hit("deco-frame",x,y),false);
    }
    assert.ok(hit("flash-lens",.05,1.28));
    // Lens covers and rings are separate: no solid disk, even near the aperture edge.
    for(const [x,y,r] of [[-.43,1.28,.166],[-.43,.80,.155],[.05,.80,.154],[.05,1.28,.147]]){
      assert.ok(!hit("deco-frame",x+r*.70,y));
      assert.ok(hit("deco-frame",x+r+.013,y));
      assert.ok(hit("deco-frame",x+r+.030,y));
    }
    assert.equal(hit("deco-frame",-.19,1.04),false);
    const trim=layers.find(g=>g.userData.id==="deco-frame");
    assert.equal(trim.userData.name,"Deco frame + Camera ring");
    const liners=trim.children.filter(m=>m.material.userData.assembledOnly);
    assert.equal(liners.length,1);
    for(const [x,y,r] of [[-.43,1.28,.081],[-.43,.80,.049],[.05,.80,.065]]){
      const ray=new Raycaster(new Vector3(x+r*1.09,y,-2),new Vector3(0,0,1));
      assert.ok(ray.intersectObjects(liners).length);
      assert.equal(ray.intersectObjects(trim.children.filter(m=>!m.material.userData.assembledOnly)).length,0);
    }
    assert.ok(find("deco-frame").box.min.y>.45);
    assert.ok(find("binding").box.max.x<-.7 && find("ai-key").box.min.x>.7);
    assert.ok(hit("binding",-.814,.6)&&hit("binding",-.814,.2)&&!hit("binding",-.814,.36));
    const midRail=assembledZ("housing",(bandDepth.min.z+bandDepth.max.z)/2);
    for(const id of ["binding","ai-key"])for(const mesh of layers.find(g=>g.userData.id===id).children){
      assert.ok(mesh.material.color.equals(band.material.color),"External keys match the graphite mid-frame");
      const pos=mesh.geometry.attributes.position,xCenters=[];
      for(const top of (id==="binding"?[true,false]:[true])){
        const indices=Array.from({length:pos.count},(_,i)=>i).filter(i=>id==="ai-key"||(pos.getY(i)>.36)===top);
        const xs=indices.map(i=>pos.getX(i)),zs=indices.map(i=>pos.getZ(i));
        xCenters.push((Math.max(...xs)+Math.min(...xs))/2);
        assert.ok(Math.abs(assembledZ(id,(Math.max(...zs)+Math.min(...zs))/2)-midRail)<1e-5,"Each switch face and base is centered across the metal band");
      }
      if(id==="binding")assert.ok(Math.abs(xCenters[0]-xCenters[1])<1e-5,"Both side keys protrude equally");
    }
    // The molded top carrier has shared bays, not a cosmetic four-hole face.
    assert.equal(hit("top-carrier",-.19,1.04),false);
    assert.equal(hit("deco",-.19,1.04),true);
    for(const [x,y] of [[-.664,1.40],[.62,1.43],[-.625,.63],[.615,.52]]){
      assert.equal(hit("top-carrier",x,y),false);assert.ok(hit("screws",x,y));
    }
    for(const g of layers){g.scale.z=.30;g.position.z=assembledZ(g.userData.id,0);g.updateMatrixWorld(true);}
    for(const [id,x,y] of [["main-cam",-.43,1.28],["tele",-.43,.80],["wide",.05,.80],["flash-lens",.05,1.28]]){
      const probe=(offset,slope)=>new Raycaster(new Vector3(x+offset-slope*.81,y,-1),new Vector3(slope,0,1).normalize())
        .intersectObjects(layers,true).find(p=>p.object.material.opacity===1);
      assert.equal(probe(0,0)?.object.parent.userData.id,id,"The real optic or diffuser is visible through its window");
      for(const angle of [-.4,0,.4])assert.equal(probe(.11,angle)?.object.parent.userData.id,"cover-lens","The black glass surround masks silver packages even off axis");
    }
  } finally {if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
