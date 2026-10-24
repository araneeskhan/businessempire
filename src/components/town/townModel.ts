import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TownDestination } from '../../data/town';
import { townTerrainHeight, townRiverX, townRoadX, townNoise } from '../../data/townLandscape';

export const TOWN_ROUTES: readonly TownDestination[] = ['HQ','Empire','Portfolio','Overview','Crime','Legal','Army'];
export function townPositions(wide: boolean): [number, number][] {
  return wide ? [[-9,-3],[-3,-3],[3,-3],[9,-3],[-7,5],[0,5],[7,5]]
    : [[0,-13],[-5.1,-6.5],[5.1,-6.5],[0,0],[-5.1,6.5],[5.1,6.5],[0,13]];
}

export function createTownModel(wide: boolean, dark: boolean) {
  const root = new THREE.Group();
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const textures: THREE.Texture[] = [];
  const animated: { object: THREE.Object3D; kind: 'wheel' | 'flag' | 'water' | 'person'; phase: number }[] = [];
  const buildings = new Map<TownDestination, THREE.Group>();
  const anchors = new Map<TownDestination, THREE.Vector3>();
  const glass = dark ? '#F8C96B' : '#F1CC78';
  const mat = (color: string) => {
    let value = materials.get(color);
    if (!value) { value = new THREE.MeshStandardMaterial({ color, roughness: .85,
      ...(color === glass && dark ? { emissive: '#E9A73F', emissiveIntensity: .55 } : {}) }); materials.set(color, value); }
    return value;
  };
  function mesh(group: THREE.Group, geometry: THREE.BufferGeometry, color: string, x=0,y=0,z=0) {
    const object = new THREE.Mesh(geometry, mat(color)); object.position.set(x,y,z); object.castShadow=true; object.receiveShadow=true;
    group.add(object); return object;
  }
  const box = (g: THREE.Group,c: string,x: number,y: number,z: number,w: number,h: number,d: number) => mesh(g,new THREE.BoxGeometry(w,h,d),c,x,y,z);
  const cylinder = (g: THREE.Group,c: string,x: number,y: number,z: number,r: number,h: number,n=8) => mesh(g,new THREE.CylinderGeometry(r,r,h,n),c,x,y,z);
  function roof(g: THREE.Group,x: number,y: number,z: number,w: number,d: number,color: string) {
    for (const side of [-1,1]) {
      const panel = box(g,color,x+side*w*.25,y+.55,z,w*.71,.18,d+.5); panel.rotation.z=side*-.65;
      for(let row=0;row<5;row++) for(let column=0;column<6;column++) {
        const shade = new THREE.Color(color).offsetHSL(0,0,((row+column)%3-1)*.045).getStyle();
        const tile=box(g,shade,x+side*(.1+row*w*.115),y+1.12-row*.24,z-(d+.35)/2+(column+.5)*(d+.35)/6,w*.17,.065,(d+.35)/6-.035);
        tile.rotation.z=side*-.65;
      }
    }
    box(g,'#654937',x,y+1.1,z,.16,.16,d+.65);
    const gable = new THREE.Shape();gable.moveTo(-w/2,0);gable.lineTo(0,1.05);gable.lineTo(w/2,0);gable.closePath();
    for(const end of [-1,1]) mesh(g,new THREE.ExtrudeGeometry(gable,{depth:.08,bevelEnabled:false}),'#D1BD99',x,y,z+end*d/2);
  }
  function window(g: THREE.Group,x: number,y: number,z: number) {
    box(g,'#4F4335',x,y,z,.56,.76,.11); box(g,glass,x,y,z+.07,.42,.6,.045);
    box(g,'#6E4E35',x,y,z+.1,.055,.64,.07); box(g,'#6E4E35',x,y,z+.1,.44,.055,.07);
  }
  function door(g: THREE.Group,x: number,y: number,z: number) {
    box(g,'#554332',x,y+.6,z,.75,1.2,.13); box(g,'#846342',x,y+.57,z+.09,.58,1.05,.06);
    mesh(g,new THREE.SphereGeometry(.045,5,4),'#E4BC66',x+.18,y+.6,z+.15);
  }
  function cottage(g: THREE.Group,color: string,w=2.6,d=2.3,h=2.1) {
    box(g,'#9E9D81',0,.25,0,w+.3,.5,d+.3); box(g,'#E6DCC0',0,h/2+.5,0,w,h,d);
    for(const x of [-w/2,w/2]) box(g,'#6E4E35',x,h/2+.5,d/2+.03,.14,h,.16);
    for(const y of [.5,h+.45]) box(g,'#6E4E35',0,y,d/2+.07,w,.15,.18);
    for(const side of [-1,1]) {
      for(const y of [.55,1.55,h+.45]) box(g,'#7A5B3D',side*(w/2+.015),y,0,.12,.12,d);
      const brace=box(g,'#7A5B3D',side*(w/2+.04),1.05,-.2,.13,1.5,.12);brace.rotation.x=.65;
      const sideWindow=new THREE.Group();window(sideWindow,0,1.9,.04);sideWindow.position.set(side*(w/2+.05),0,0);sideWindow.rotation.y=side*Math.PI/2;g.add(sideWindow);batch(sideWindow);
    }
    for(const x of [-w*.32,w*.32]) window(g,x,1.8,d/2+.08);
    door(g,0,.5,d/2+.1); roof(g,0,h+.45,0,w,d,color);
    box(g,'#8A8B7A',w*.28,h+1.1,-d*.23,.45,1.25,.5);
    box(g,'#B5AD91',w*.28,h+1.75,-d*.23,.55,.15,.6);
    for(let j=0;j<3;j++) box(g,'#C6B894',0,.06+j*.08,d/2+.35+j*.14,1.2,.13,.42);
  }
  function tree(g: THREE.Group,x: number,z: number,size=1) {
    const base=townTerrainHeight(x,z)+.1;
    cylinder(g,'#6E4E35',x,base+.5*size,z,.12*size,size,5);
    for(let level=0;level<3;level++) mesh(g,new THREE.ConeGeometry((.75-level*.16)*size,1.2*size,7),
      level%2 ? '#528C55' : '#367354',x,base+(1+level*.53)*size,z);
  }
  function leafyTree(g: THREE.Group,x: number,z: number,size=1) {
    const y=townTerrainHeight(x,z)+.1;
    cylinder(g,'#66513B',x,y+.7*size,z,.15*size,1.4*size,7);
    for(let i=0;i<4;i++)mesh(g,new THREE.IcosahedronGeometry((.62+i*.035)*size,1),
      ['#517E49','#749950','#8BA75E','#628B49'][i],x+Math.sin(i*2.4)*.35*size,y+(1.5+(i%2)*.4)*size,z+Math.cos(i*2.4)*.33*size);
  }
  function flag(g: THREE.Group,x: number,y: number,z: number,color: string) {
    cylinder(g,'#6E4E35',x,y+.8,z,.045,1.8,5);
    const pennant=box(g,color,x+.38,y+1.3,z,.8,.45,.045);
    animated.push({object:pennant,kind:'flag',phase:x+z});
  }
  function tower(g: THREE.Group,x: number,z: number,h=3.3,cone=false) {
    cylinder(g,'#B9B69B',x,h/2,z,.62,h,10); cylinder(g,'#848A77',x,.16,z,.76,.32,10);
    cylinder(g,'#D0C9AA',x,h,z,.76,.26,10);
    for(let row=0;row<4;row++) for(let i=0;i<5;i++) {
      const a=i*Math.PI*2/5+(row%2)*.6;
      const block=box(g,'#A4A58C',x+Math.cos(a)*.6,.45+row*.7,z+Math.sin(a)*.6,.3,.035,.08); block.rotation.y=-a;
    }
    window(g,x,h-.75,z+.62);
    if(cone) mesh(g,new THREE.ConeGeometry(.92,1.65,10),'#A3523E',x,h+1,z);
    else for(let i=0;i<6;i++) {const a=i*Math.PI/3;box(g,'#C5BEA1',x+Math.cos(a)*.6,h+.36,z+Math.sin(a)*.6,.3,.5,.3);}
  }
  // Merge static geometry per material/building, keeping picking and animation groups separate.
  function batch(g: THREE.Group) {
    const buckets=new Map<THREE.Material, THREE.BufferGeometry[]>();
    for(const child of [...g.children]) if(child instanceof THREE.Mesh && !animated.some(a=>a.object===child)) {
      child.updateMatrix(); const geometry=child.geometry.clone().applyMatrix4(child.matrix);
      const material=child.material as THREE.Material; const list=buckets.get(material)??[]; list.push(geometry);buckets.set(material,list);
      g.remove(child);child.geometry.dispose();
    }
    for(const [material,geometries] of buckets) {
      const geometry=mergeGeometries(geometries,false); geometries.forEach(g=>g.dispose());
      if(geometry){const object=new THREE.Mesh(geometry,material);object.castShadow=!material.userData.terrain;object.receiveShadow=true;g.add(object);}
    }
  }
  const ground=new THREE.Group();root.add(ground);
  const radiusX=wide?16:11, radiusZ=wide?12:20;
  const terrain = new THREE.PlaneGeometry(130,130,64,64);terrain.rotateX(-Math.PI/2);
  const vertices=terrain.attributes.position;
  for(let i=0;i<vertices.count;i++)vertices.setY(i,townTerrainHeight(vertices.getX(i),vertices.getZ(i)));
  terrain.computeVertexNormals();
  const pixels=new Uint8Array(128*128*4);
  for(let i=0;i<128*128;i++){const noise=townNoise(i)*16;pixels[i*4]=165+noise;pixels[i*4+1]=187+noise;pixels[i*4+2]=136+noise;pixels[i*4+3]=255;}
  const grassTexture=new THREE.DataTexture(pixels,128,128);grassTexture.wrapS=grassTexture.wrapT=THREE.RepeatWrapping;grassTexture.repeat.set(25,25);grassTexture.needsUpdate=true;grassTexture.colorSpace=THREE.SRGBColorSpace;textures.push(grassTexture);
  const grass=mat('#88A86E');grass.map=grassTexture;grass.userData.terrain=true;
  const floor=new THREE.Mesh(terrain,grass);floor.receiveShadow=true;ground.add(floor);
  const positions=townPositions(wide);
  function ribbon(points: THREE.Vector3[],width: number,color: string,y: number) {
    const curve=new THREE.CatmullRomCurve3(points),positions:number[]=[],indices:number[]=[];
    for(let i=0;i<=100;i++) {const p=curve.getPoint(i/100),tangent=curve.getTangent(i/100);const normal=new THREE.Vector3(-tangent.z,0,tangent.x).normalize().multiplyScalar(width/2);
      positions.push(p.x+normal.x,y,p.z+normal.z,p.x-normal.x,y,p.z-normal.z);
      if(i<100){const n=i*2;indices.push(n,n+2,n+1,n+1,n+2,n+3);}}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(202*2),2));geometry.setIndex(indices);geometry.computeVertexNormals();
    return mesh(ground,geometry,color);
  }
  const spine=Array.from({length:13},(_,i)=>{const z=-19+i*3.2;return new THREE.Vector3(townRoadX(z),0,z);});
  ribbon(spine,1.9,'#9A9B79',.015);ribbon(spine,1.65,'#D0C4A4',.03);
  for(const [x,z] of positions) {
    const entrance=new THREE.Vector3(x-.25,0,z+2.1),exit=new THREE.Vector3(townRoadX(z+2.5),0,z+2.5);
    ribbon([entrance,new THREE.Vector3(x*.55,0,z+2.65),exit],1.1,'#D0C4A4',.035);
    const length=entrance.distanceTo(exit),count=Math.ceil(length/.45);
    for(let i=0;i<count;i++){const p=entrance.clone().lerp(exit,(i+.5)/count);const tile=box(ground,i%3?'#B8B49A':'#E0D5B6',p.x,.055,p.z,.37,.045,.32);tile.rotation.y=(i%3-1)*.1;}
  }
  for(let i=0;i<80;i++){const z=-18+i*.45;for(const side of [-1,1])box(ground,i%3?'#C9C2A5':'#BAB69E',townRoadX(z)+side*.47,.05,z,.4,.035,.36);}
  const riverPoints=Array.from({length:18},(_,i)=>{const z=-32+i*4;return new THREE.Vector3(townRiverX(z),0,z);});
  ribbon(riverPoints,3.1,'#839B86',-.16);ribbon(riverPoints,2.15,'#368F99',-.14);
  mat('#368F99').roughness=.24;mat('#368F99').metalness=.18;
  for(let i=0;i<32;i++) {
    const z=-25+i*1.7;
    const foam=box(ground,'#9DD8D0',townRiverX(z)+Math.sin(i)*.5,-.125,z,.28,.012,.045);
    animated.push({object:foam,kind:'water',phase:i});
  }
  const bridgeZ=wide?7:4,bridgeX=townRiverX(bridgeZ);
  for(let j=0;j<14;j++){const x=bridgeX-1.6+j*.25,y=.17+Math.sin(j/13*Math.PI)*.28;box(ground,'#BCB59A',x,y,bridgeZ,.24,.2,1.2);
    if(j%2===0)for(const side of [-1,1])box(ground,'#A29E88',x,y+.34,bridgeZ+side*.68,.24,.65,.2);}
  for(let i=0;i<65;i++) {
    const a=i*2.399, r=1.05+(i%3)*.13;
    const x=Math.cos(a)*radiusX*r,z=Math.sin(a)*radiusZ*r;
    if(Math.abs(x-townRiverX(z))<2)continue;
    if(i%3===0)tree(ground,x,z,1+(i%4)*.18);
    else leafyTree(ground,x,z,1+(i%4)*.16);
  }
  for(let i=0;i<30;i++) {
    const x=Math.sin(i*12.5)*radiusX*.9,z=Math.cos(i*7.3)*radiusZ*.9;
    if(positions.some(([bx,bz])=>Math.hypot(x-bx,z-bz)<3))continue;
    if(Math.abs(x-townRiverX(z))<1.9||Math.abs(x-townRoadX(z))<1.2)continue;
    mesh(ground,new THREE.IcosahedronGeometry(.32,1),i%3?'#6F9553':'#B2C373',x,.24,z);
    if(i%4===0)mesh(ground,new THREE.IcosahedronGeometry(.09,0),'#DA9BA0',x,.6,z);
  }
  for(const [x,z] of [[8,0],[-9,10],[9,13]]) {
    box(ground,'#7C694F',x,.015,z,2.4,.08,2.8);
    for(let row=0;row<5;row++)for(let column=0;column<4;column++)mesh(ground,new THREE.IcosahedronGeometry(.15,0),row%2?'#86A050':'#4F7D47',x-.8+column*.5,.18,z-1+row*.45);
    for(const side of [-1,1])for(let j=0;j<6;j++)box(ground,'#A59370',x+side*1.3,.28,z-1.25+j*.5,.08,.6,.08);
  }
  batch(ground);
  positions.forEach(([x,z],index)=>{
    const destination=TOWN_ROUTES[index],g=new THREE.Group();g.position.set(x,-.08,z);g.rotation.y=-.24;g.userData.destination=destination;root.add(g);buildings.set(destination,g);
    cylinder(g,'#B6B49C',0,.03,0,2.1,.12,16);
    for(let i=0;i<5;i++) {
      const a=i*2.4;mesh(g,new THREE.IcosahedronGeometry(.18,1),'#779954',Math.cos(a)*1.9,.25,Math.sin(a)*1.9);
      if(i%2===0)mesh(g,new THREE.IcosahedronGeometry(.075,0),'#E2B372',Math.cos(a)*1.9,.43,Math.sin(a)*1.9);
    }
    if(destination==='HQ') {
      box(g,'#B9B69B',0,1.1,0,3.6,2.2,2.5);box(g,'#D2C7A7',0,2.6,-.6,1.5,2.8,1.6);roof(g,0,3.95,-.6,1.6,1.6,'#A95640');
      tower(g,-1.8,.85,3.2);tower(g,1.8,.85,3.7,true);door(g,0,0,1.32);
      for(let i=0;i<5;i++) box(g,'#D0C9AA',-1.5+i*.75,2.4,1.2,.35,.5,.4);
      flag(g,0,5,-.6,'#C8674F');window(g,0,3.2,.25);
    } else if(destination==='Empire') {
      cottage(g,'#3C738B',2.7,2.3,2.25);
      const wheel=new THREE.Group();wheel.position.set(-1.7,.95,.2);g.add(wheel);
      for(const x of [-.22,.22]) {const ring=mesh(wheel,new THREE.TorusGeometry(.92,.08,5,16),'#684B30',x,0,0);ring.rotation.y=Math.PI/2;}
      for(let i=0;i<10;i++){const a=i*Math.PI/5;const paddle=box(wheel,'#92734B',0,Math.cos(a)*.85,Math.sin(a)*.85,.62,.15,.28);paddle.rotation.x=-a;}
      animated.push({object:wheel,kind:'wheel',phase:0});
      box(g,'#B88B58',1.7,.35,.8,.55,.7,.7);box(g,'#A87A48',1.7,.22,-.1,.65,.44,.65);batch(wheel);
    } else if(destination==='Portfolio') {
      box(g,'#DAD5BB',0,1.1,0,2.9,2.2,2.3);door(g,0,0,1.2);
      for(const x of [-1.15,-.65,.65,1.15]) cylinder(g,'#E9DFC2',x,1.05,1.32,.13,2.1,8);
      box(g,'#B9B58F',0,2.3,1.28,3.3,.25,.5);
      mesh(g,new THREE.SphereGeometry(1.5,12,6,0,Math.PI*2,0,Math.PI/2),'#3B8E83',0,2.3,0);
      cylinder(g,'#E2B459',0,3.85,0,.16,.45,8);
      const coin=mesh(g,new THREE.CylinderGeometry(.34,.34,.1,16),'#E2B459',0,2.15,1.62);coin.rotation.x=Math.PI/2;
    } else if(destination==='Overview') {
      cylinder(g,'#8A9D94',0,.25,0,.7,.4,12);cylinder(g,'#71C8C3',0,.48,0,.6,.08,12);cylinder(g,'#D7CEAF',0,.8,0,.13,1.1,8);
      const jet=cylinder(g,'#B7E8DE',0,1.25,0,.05,.5,6);animated.push({object:jet,kind:'water',phase:3});
      [[-1.4,-.65,'#B65449'],[1.4,-.65,'#4C8C9D'],[0,1.45,'#D5AA51']].forEach(([sx,sz,color])=>{
        const a=Number(sx),b=Number(sz);box(g,'#795B3C',a,.5,b,1.2,.8,.7);
        for(const dx of [-.56,.56])cylinder(g,'#775139',a+dx,1,b+.25,.045,2,5);
        for(let strip=0;strip<5;strip++){const awning=box(g,strip%2?'#F4E6C3':String(color),a-.56+strip*.28,1.8,b, .28,.1,1.2);awning.rotation.x=.15;}
        for(let k=0;k<4;k++)mesh(g,new THREE.IcosahedronGeometry(.13,0),k%2?'#CD8050':'#98AA56',a-.35+k*.23,.98,b);
      });
    } else if(destination==='Crime') {
      cottage(g,'#70557B',2.5,2.15,2.1);box(g,'#6F4B35',1.7,1.1,.4,1,.12,1.8);
      for(const z of [-.4,1.2])cylinder(g,'#5F4833',2.1,.55,z,.07,1.1,6);
      box(g,'#D1AD64',1,1.6,1.4,.22,.38,.22);cylinder(g,'#866747',-1.55,.3,1.1,.27,.6,10);
    } else if(destination==='Legal') {
      box(g,'#DCD7BF',0,1.15,0,2.6,2.1,2.1);roof(g,0,2.2,0,2.7,2.2,'#458673');
      for(const x of [-1.1,-.6,.6,1.1])cylinder(g,'#EEE3C2',x,1.15,1.3,.12,2.2,8);
      door(g,0,.1,1.12);box(g,'#BCB792',0,2.3,1.3,3,.2,.45);
      box(g,'#D8AD59',0,3.6,.3,.1,.65,.1);box(g,'#D8AD59',0,3.8,.3,.9,.08,.1);
      for(const x of [-.4,.4]){cylinder(g,'#A87B3C',x,3.6,.3,.015,.35,4);mesh(g,new THREE.ConeGeometry(.2,.15,8),'#D8AD59',x,3.4,.3).rotation.z=Math.PI;}
    } else {
      cottage(g,'#A85840',2.2,1.7,1.8);tower(g,-1.7,1.15,2.3);tower(g,1.7,1.15,2.3);
      for(const x of [-1.9,1.9])for(let i=0;i<6;i++)box(g,'#937B51',x,.6,-1+i*.45,.16,1.2,.2);
      flag(g,1.7,2.5,1.15,'#B4503E');
      for(const x of [-.7,.7]){cylinder(g,'#7B5B38',x,.5,1.7,.06,1,6);box(g,'#97754D',x,.85,1.7,.6,.1,.12);}
    }
    // Warm lanterns and mixed stone footings anchor every building to its plot.
    cylinder(g,'#5D5943',1.7,.8,1.7,.035,1.6,6);box(g,'#8B754B',1.7,1.65,1.7,.24,.12,.24);box(g,glass,1.7,1.48,1.7,.13,.24,.13);
    batch(g);anchors.set(destination,new THREE.Vector3(x,.6,z+2.45));
  });
  for(let i=0;i<7;i++) {
    const person=new THREE.Group();root.add(person);
    cylinder(person,i%2?'#567EA2':'#BE7754',0,.35,0,.1,.45,6);mesh(person,new THREE.SphereGeometry(.105,6,5),'#D9AE83',0,.7,0);
    animated.push({object:person,kind:'person',phase:i*3.1});batch(person);
  }
  const ring=mesh(root,new THREE.TorusGeometry(2.2,.06,4,48),'#F6D179');ring.rotation.x=-Math.PI/2;ring.position.y=.3;ring.visible=false;
  for(const item of animated)item.object.traverse(object=>{object.castShadow=false;});
  ring.castShadow=false;
  return { root, buildings, anchors, ring,
    animate(time: number) { for(const a of animated) {
      if(a.kind==='wheel')a.object.rotation.x=time*.5;
      if(a.kind==='flag')a.object.rotation.y=Math.sin(time*2+a.phase)*.2;
      if(a.kind==='water'){a.object.userData.baseY??=a.object.position.y;a.object.position.y=a.object.userData.baseY+Math.sin(time*2+a.phase)*.035;}
      if(a.kind==='person'){const t=(time*.12+a.phase)%(Math.PI*2),z=Math.cos(t)*(wide?5:14);a.object.position.set(townRoadX(z)+Math.sin(t)*.45,.1,z);a.object.rotation.y=t<Math.PI?Math.PI:0;}
    } },
    dispose() { root.traverse(object=>{if(object instanceof THREE.Mesh)object.geometry.dispose();});materials.forEach(material=>material.dispose());textures.forEach(texture=>texture.dispose()); },
  };
}
