import * as THREE from 'three';
import { buildWaterfrontLandmark } from './waterfrontLandmark';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TownDestination } from '../../data/town';
import { townTerrainHeight, townRiverX, townRoadX, townNoise, townPositions, dashboardTownPoint, dashboardTownPositions } from '../../data/townLandscape';

export const TOWN_ROUTES: readonly TownDestination[] = ['HQ','Empire','Portfolio','Overview','Crime','Legal','Army','Industry','Transport','Markets'];
export function createTownModel(wide: boolean, dark: boolean, dashboard = false) {
  const root = new THREE.Group();
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const textures: THREE.Texture[] = [];
  const people: { object: THREE.Group; phase: number; sidewalk: number }[] = [];
  const traffic: { object: THREE.Group; phase: number; lane: number; reverse: boolean }[] = [];
  const terrainHeight = (x: number, z: number) => townTerrainHeight(x, z, wide, dashboard);
  const riverX = (z: number) => townRiverX(z, wide, dashboard);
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
  function tree(g: THREE.Group,x: number,z: number,size=1) {
    const base=terrainHeight(x,z)+.1;
    cylinder(g,'#6E4E35',x,base+.5*size,z,.12*size,size,5);
    for(let level=0;level<3;level++) mesh(g,new THREE.ConeGeometry((.75-level*.16)*size,1.2*size,7),
      level%2 ? '#528C55' : '#367354',x,base+(1+level*.53)*size,z);
  }
  function leafyTree(g: THREE.Group,x: number,z: number,size=1) {
    const y=terrainHeight(x,z)+.1;
    cylinder(g,'#66513B',x,y+.7*size,z,.15*size,1.4*size,7);
    for(let i=0;i<4;i++)mesh(g,new THREE.IcosahedronGeometry((.62+i*.035)*size,1),
      ['#517E49','#749950','#8BA75E','#628B49'][i],x+Math.sin(i*2.4)*.35*size,y+(1.5+(i%2)*.4)*size,z+Math.cos(i*2.4)*.33*size);
  }
  // Merge static geometry per material/building, keeping picking and animation groups separate.
  function batch(g: THREE.Group) {
    const buckets=new Map<THREE.Material, THREE.BufferGeometry[]>();
    for(const child of [...g.children]) if(child instanceof THREE.Mesh && !(child instanceof THREE.InstancedMesh)) {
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
  const radiusX = wide ? (dashboard ? 21 : 18) : (dashboard ? 15 : 13);
  const radiusZ = wide ? (dashboard ? 18 : 15) : (dashboard ? 27 : 23);
  const terrain = new THREE.PlaneGeometry(130,130,64,64);terrain.rotateX(-Math.PI/2);
  const vertices=terrain.attributes.position;
  for(let i=0;i<vertices.count;i++)vertices.setY(i,terrainHeight(vertices.getX(i), vertices.getZ(i)));
  terrain.computeVertexNormals();
  const pixels=new Uint8Array(128*128*4);
  for(let i=0;i<128*128;i++){const noise=townNoise(i)*16;pixels[i*4]=210+noise;pixels[i*4+1]=218+noise;pixels[i*4+2]=183+noise;pixels[i*4+3]=255;}
  const grassTexture=new THREE.DataTexture(pixels,128,128);grassTexture.wrapS=grassTexture.wrapT=THREE.RepeatWrapping;grassTexture.repeat.set(25,25);grassTexture.needsUpdate=true;grassTexture.colorSpace=THREE.SRGBColorSpace;textures.push(grassTexture);
  const grass=mat(dark?'#687F76':dashboard?'#ABBF91':'#B1BD92');grass.map=grassTexture;grass.userData.terrain=true;
  const floor=new THREE.Mesh(terrain,grass);floor.receiveShadow=true;ground.add(floor);
  const positions=dashboard ? dashboardTownPositions(wide) : townPositions(wide);
  // Run the boulevard between city blocks and meet it with a short forecourt at each entrance.
  const boulevardX = (z: number) => (dashboard && !wide ? .8 : 3.12) + townRoadX(z) * .75;
  function ribbon(points: THREE.Vector3[],width: number,color: string,y: number, followGround = false) {
    const curve=new THREE.CatmullRomCurve3(points),positions:number[]=[],indices:number[]=[];
    for(let i=0;i<=100;i++) {const p=curve.getPoint(i/100),tangent=curve.getTangent(i/100);const normal=new THREE.Vector3(-tangent.z,0,tangent.x).normalize().multiplyScalar(width/2);
      const height=followGround ? roadHeight(p.x,p.z) : 0;
      positions.push(p.x+normal.x,y+height,p.z+normal.z,p.x-normal.x,y+height,p.z-normal.z);
      if(i<100){const n=i*2;indices.push(n,n+2,n+1,n+1,n+2,n+3);}}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(202*2),2));geometry.setIndex(indices);geometry.computeVertexNormals();
    return mesh(ground,geometry,color);
  }
  function roadHeight(x: number, z: number) {
    return Math.max(0,terrainHeight(x,z)+.12);
  }
  const townPoint = (point: [number, number]) => {
    const [x, z] = dashboardTownPoint(point, wide);
    return new THREE.Vector3(x, 0, z);
  };
  const districtPark = dashboard ? townPoint([7.5, 1.6]) : null;
  const spine = dashboard
    ? ([[-6.1,-28],[-4.2,-20],[-2.8,-14.8],[-3.05,-10.3],[-3.45,-6.25],[-3.45,-2.3],[-1.95,1.1],[-1.55,5.7],[-.65,10.4],[-1.98,15.2],[-2.8,22],[-.9,34],[1.6,48]] as [number,number][]).map(townPoint)
    : Array.from({length:25},(_,i)=>{const z=-36+i*3;return new THREE.Vector3(boulevardX(z),0,z);});
  const sideStreet = ([[-3.05,-10.3],[.9,-11.9],[2.35,-9.9],[2.15,-5.65],[2.45,-2.7],[2.55,1.8],[1.64,6.03],[1.6,10.5],[-1.35,12.93]] as [number,number][]).map(townPoint);
  const avenue = new THREE.CatmullRomCurve3(spine);
  const side = new THREE.CatmullRomCurve3(sideStreet);
  const roadSamples = dashboard ? [...avenue.getSpacedPoints(99), ...side.getSpacedPoints(74)] : [];
  function closestRoad(x: number, z: number) {
    const point = new THREE.Vector3(x,0,z);
    return roadSamples.reduce((closest,next) => next.distanceToSquared(point) < closest.distanceToSquared(point) ? next : closest);
  }
  function pave(curve: THREE.CatmullRomCurve3, width: number, dashed: boolean) {
    ribbon(curve.points,width+.55,'#D4C3A4',.018,true);
    ribbon(curve.points,width,'#646C69',.034,true);
    const marks = dashed ? 48 : 16;
    for (let i=1;i<marks;i++) {
      const point=curve.getPointAt(i/marks);
      const tangent=curve.getTangentAt(i/marks);
      const stripe=box(ground,'#EADBB5',point.x,.053+roadHeight(point.x,point.z),point.z,dashed?.052:.09,.014,dashed?.45:.24);
      stripe.rotation.y=Math.atan2(tangent.x,tangent.z);
    }
  }
  if (dashboard) {
    pave(avenue,2.06,true);
    pave(side,1.47,false);
    for (const [x,z] of [[-.8,-3.6],[-4.65,3.8],[4.95,6.35],[-5.9,-5.2]] as [number,number][]) {
      const p=townPoint([x,z]);
      box(ground,'#D4C6A7',p.x,.003,p.z+.24,4.85,.075,4.4);
    }
    const plaza = townPoint([-.75,-.75]);
    for (const x of [-.64,0,.64]) for (const z of [-.55,0,.55])
      box(ground,z===0?'#CDBB9A':'#B7AA8F',plaza.x+x,.052,plaza.z+z,.60,.014,.52);
    for (const [x,z] of [[-1.6,1.5],[2.22,-5.57],[1.64,7.8]] as [number,number][]) {
      const crossing=townPoint([x,z]);
      for (let i=0;i<5;i++) box(ground,'#F1E6CC',crossing.x-.66+i*.32,.057,crossing.z,.16,.014,.57);
    }
  } else {
    ribbon(spine,2.35,'#B7B49E',.015);
    ribbon(spine,2.08,'#687873',.03);
    for(let i=0;i<56;i++) {
      const z=-33+i*1.2;
      const mark=box(ground,'#EDE1BF',boulevardX(z),.052,z,.055,.018,.48);
      mark.rotation.y=Math.atan2(boulevardX(z+.15)-boulevardX(z-.15),.3);
    }
  }
  // Decorative delivery carts share the boulevard with the existing sidewalk traffic.
  const trafficPoint = new THREE.Vector3(), trafficTangent = new THREE.Vector3();
  const avenueLength = avenue.getLength();
  function placeOnAvenue(object: THREE.Object3D, where: number, lane: number, reverse = false) {
    const point = avenue.getPointAt(where, trafficPoint), tangent = avenue.getTangentAt(where, trafficTangent);
    const x = point.x + tangent.z * lane, z = point.z - tangent.x * lane;
    object.position.set(x, .08 + roadHeight(x, z), z);
    object.rotation.y = Math.atan2(tangent.x, tangent.z) + (reverse ? Math.PI : 0);
  }
  for(const [lane,z,bodyColor,phase] of [[-.50,-10,'#C29451',.28],[.50,3.5,'#4D8C85',.59],[-.50,10,'#BB745D',.54]] as const) {
    const truck=new THREE.Group();
    if (dashboard) {
      truck.name = 'delivery-cart';
      box(truck, '#384A46', 0, .14, 0, .62, .16, 1.20);
      box(truck, bodyColor, 0, .39, -.06, .65, .42, .83);
      box(truck, '#DBC194', 0, .52, -.26, .57, .12, .48);
      box(truck, '#BA8D5B', -.13, .65, -.29, .22, .18, .22);
      box(truck, '#D8BA7B', .14, .61, -.22, .24, .14, .26);
      box(truck, '#EFE2BE', 0, .50, .34, .60, .48, .44);
      box(truck, '#679699', 0, .59, .57, .42, .20, .026);
      box(truck, bodyColor, 0, .77, .34, .65, .075, .51);
      traffic.push({ object: truck, phase, lane, reverse: lane > 0 });
    } else {
      truck.position.set(boulevardX(z) + lane, .08, z);
      truck.rotation.y = Math.atan2(boulevardX(z+.15) - boulevardX(z-.15), .3) + (lane > 0 ? Math.PI : 0);
      box(truck, '#384A46', 0, .13, 0, .48, .16, 1.02);
      box(truck, bodyColor, 0, .42, -.16, .52, .52, .62);
      box(truck, '#ECE4CE', 0, .32, .35, .48, .38, .42);
      box(truck, '#70999E', 0, .39, .57, .33, .17, .025);
    }
    for(const side of [-1,1])for(const axle of [-.34,.32]) {
      const wheel=cylinder(truck,'#34433D',side*(dashboard ? .33 : .27),.13,axle,dashboard ? .115 : .09,.07,8);wheel.rotation.z=Math.PI/2;
    }
    batch(truck);ground.add(truck);
    if (dashboard) truck.traverse(object => { object.castShadow = false; });
  }
  for(const [x,z] of positions) {
    const approachZ=z+2.5;
    const entrance=new THREE.Vector3(x-.25,0,z+2.1);
    const exit=dashboard ? closestRoad(x,approachZ) : new THREE.Vector3(boulevardX(approachZ),0,approachZ);
    ribbon([entrance,new THREE.Vector3((entrance.x+exit.x)/2,0,z+2.65),exit],1.1,'#D0C4A4',.035);
    const length=entrance.distanceTo(exit),count=Math.ceil(length/.45);
    for(let i=0;i<count;i++){const p=entrance.clone().lerp(exit,(i+.5)/count);const tile=box(ground,i%3?'#B8B49A':'#E0D5B6',p.x,.055,p.z,.37,.045,.32);tile.rotation.y=(i%3-1)*.1;}
  }
  if(!dashboard)for(let i=0;i<80;i++){const z=-18+i*.45;for(const side of [-1,1])box(ground,i%3?'#C9C2A5':'#BAB69E',boulevardX(z)+side*1.13,.05,z,.15,.035,.36);}
  const riverStart = dashboard ? -60 : -32;
  const riverPoints = Array.from({ length: dashboard ? 32 : 18 }, (_, index) => {
    const z = riverStart + index * 4;
    return new THREE.Vector3(riverX(z), 0, z);
  });
  const water = dashboard ? '#3D929C' : '#368F99';
  ribbon(riverPoints,3.1,'#899C86',-.16);ribbon(riverPoints,2.15,water,-.14);
  mat(water).roughness=.24;mat(water).metalness=.18;
  const foamPositions = Array.from({ length: 32 }, (_, index) => {
    const z = -25 + index * 1.7;
    return { x: riverX(z) + Math.sin(index) * .5, z };
  });
  const foam = new THREE.InstancedMesh(new THREE.BoxGeometry(.28, .012, .045), mat('#9DD8D0'), foamPositions.length);
  const foamMatrix = new THREE.Matrix4();
  foam.name = 'river-ripples';
  foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ground.add(foam);
  const bridgeZ=dashboard ? (wide?-1.2:-.9) : wide?7:4,bridgeX=riverX(bridgeZ);
  const bridgeExit=dashboard ? closestRoad(-6,bridgeZ) : new THREE.Vector3(boulevardX(bridgeZ-2),0,bridgeZ-2);
  ribbon([new THREE.Vector3(bridgeX+1.4,0,bridgeZ),new THREE.Vector3(dashboard?(bridgeX+1.4+bridgeExit.x)/2:-5.5,0,bridgeZ-1),
    bridgeExit],1.1,'#D0C4A4',.035);
  for(let j=0;j<14;j++){const x=bridgeX-1.6+j*.25,y=.17+Math.sin(j/13*Math.PI)*.28;box(ground,'#BCB59A',x,y,bridgeZ,.24,.2,1.2);
    if(j%2===0)for(const side of [-1,1])box(ground,'#A29E88',x,y+.34,bridgeZ+side*.68,.24,.65,.2);}
  // Stone parapets and lamps give the crossing a readable start and end.
  for(const side of [-1,1]) {
    box(ground,'#D0C4A4',bridgeX,.65,bridgeZ+side*.69,3.65,.12,.16);
    for(const end of [-1,1]) {
      const x=bridgeX+end*1.72,z=bridgeZ+side*.7;
      box(ground,'#A39D85',x,.45,z,.32,.9,.32);
      box(ground,'#D1C4A5',x,.94,z,.4,.12,.4);
      cylinder(ground,'#5D6255',x,1.35,z,.035,.75,6);
      box(ground,'#E5C984',x,1.76,z,.2,.24,.2);
      box(ground,'#655D49',x,1.91,z,.27,.08,.27);
    }
  }
  // A timber landing meets the bridge approach on the town side of the river.
  const landingX = bridgeX + 1.2, landingZ = bridgeZ - 2.1;
  for (let i = 0; i < 12; i++) {
    box(ground, i % 3 === 0 ? '#BB976A' : '#AE875D', landingX, .12, landingZ - 1.25 + i * .23, 1.28, .13, .20);
  }
  for (const dz of [-1.15, 0, 1.15]) for (const dx of [-.53, .53])
    cylinder(ground, '#79654C', landingX + dx, .04, landingZ + dz, .075, .56, 6);
  for (const [dx, dz] of [[.23,-.77],[-.24,-.9],[.26,-.38]]) {
    box(ground,'#BC925E',landingX+dx,.37,landingZ+dz,.38,.38,.35);
    box(ground,'#80694D',landingX+dx,.57,landingZ+dz,.060,.024,.36);
  }
  // A continuous quay makes the landing part of the waterfront.
  const quay = Array.from({length:18},(_,i)=>{
    const z=bridgeZ-12+i*.92;
    return new THREE.Vector3(riverX(z)+1.65,0,z);
  });
  ribbon(quay,.72,'#D5BE9B',.085);
  for(let i=0;i<quay.length;i+=2) {
    const p=quay[i]; cylinder(ground,'#49656A',p.x-.3,.37,p.z,.065,.56,7);
    cylinder(ground,'#E4CA98',p.x-.3,.66,p.z,.085,.07,7);
  }
  const skiff = new THREE.Group(); skiff.position.set(landingX-.92,-.10,landingZ);
  const hull = mesh(skiff,new THREE.SphereGeometry(1,8,4),'#8D6548'); hull.scale.set(.27,.16,.86);
  const cockpit = mesh(skiff,new THREE.SphereGeometry(1,8,4),'#504C3D',0,.11,0); cockpit.scale.set(.19,.07,.62);
  box(skiff,'#D7B985',0,.19,.08,.44,.045,.14);
  skiff.name = 'river-skiff';
  batch(skiff);
  ground.add(skiff);
  if (dashboard) skiff.traverse(object => { object.castShadow = false; });
  if (dashboard) {
    // The wharf belongs to the rail depot. Cargo and the crane occupy the space outside its tracks.
    const [depotX,depotZ] = positions[TOWN_ROUTES.indexOf('Transport')];
    const craneX = depotX-1.85, craneZ=depotZ+.62;
    box(ground,'#C9B99A',craneX-.86,.05,craneZ,1.54,.16,2.45);
    for (const x of [-.38,.38]) for (const z of [-.50,.50])
      box(ground,'#C69649',craneX+x,1.43,craneZ+z,.105,2.88,.105);
    for (const z of [-.5,.5]) {
      blockCraneBrace(z);
      box(ground,'#D4A553',craneX-.65,2.92,craneZ+z,2.28,.16,.10);
    }
    box(ground,'#987042',craneX-1.65,2.34,craneZ,.035,.94,.035);
    box(ground,'#CF9854',craneX-1.65,1.83,craneZ,.28,.16,.28);
    for (const [dx,dz,c] of [[-.72,-.82,'#AF694D'],[-1.08,.55,'#507D7C'],[-.62,.82,'#CA9C58']] as const) {
      box(ground,c,craneX+dx,.36,craneZ+dz,.48,.41,.68);
      for (const cut of [-.16,.16]) box(ground,'#DCC39A',craneX+dx+cut,.58,craneZ+dz,.05,.03,.72);
    }
    const park = districtPark!;
    const parkEntrance = closestRoad(park.x, park.z);
    ribbon([parkEntrance, new THREE.Vector3((park.x + parkEntrance.x) / 2, 0, park.z + .5), park], .66, '#DCD0AC', .036, true);
    drumGarden(park.x, park.z);
    for (const side of [-1, 1]) {
      const z = park.z + side * 1.3, x = park.x + .48;
      box(ground, '#A97F57', x, .28, z, .68, .1, .23);
      box(ground, '#B28B61', x, .43, z + side * .1, .68, .1, .06);
      for (const leg of [-.22, .22]) box(ground, '#6E745E', x + leg, .12, z, .075, .24, .17);
      leafyTree(ground, park.x + 1.08, z + side * .33, .57);
    }
    for (const [x,z] of [[6.7,-16.6],[2.8,18.4],[-4.8,17.9],[-6.2,-17.6]] as [number,number][]) {
      const p=townPoint([x,z]);
      if (closestRoad(p.x,p.z).distanceToSquared(p)<2.7) continue;
      // Smaller city blocks establish scale around the tappable landmarks.
      box(ground,'#CEBB99',p.x,.03,p.z,1.8,.12,1.72);
      box(ground,'#EFE0BD',p.x,.55,p.z,1.30,1.0,1.15);
      box(ground,'#BD7554',p.x,1.16,p.z,1.47,.23,1.31);
      box(ground,'#577E7E',p.x,.67,p.z+.59,.75,.32,.05);
      leafyTree(ground,p.x+.98,p.z+.28,.48);
    }
    function blockCraneBrace(z: number) {
      box(ground,'#C69649',craneX,1.5,craneZ+z,.065,2.63,.065).rotation.z=.27;
      box(ground,'#C69649',craneX,1.5,craneZ+z,.065,2.63,.065).rotation.z=-.27;
    }
    function drumGarden(x: number,z: number) {
      cylinder(ground,'#C4B79A',x,.11,z,.91,.23,20);
      cylinder(ground,'#61A3A3',x,.237,z,.78,.045,20);
      cylinder(ground,'#DCCAA8',x,.44,z,.14,.44,12);
      cylinder(ground,'#DCCAA8',x,.69,z,.30,.10,12);
    }
  }
  // Small wayfinding posts sit beside the road, clear of building entrances.
  for(const z of [-15,-8,0,8,15]) for(const side of [-1,1]) {
    const x=boulevardX(z)+side*1.6;
    if(dashboard || positions.some(([bx,bz])=>Math.hypot(x-bx,z-bz)<3.4))continue;
    cylinder(ground,'#626C5A',x,.28,z,.075,.55,6);
    box(ground,'#DCCDA5',x,.58,z,.22,.08,.22);
  }
  for(let i=0;i<65;i++) {
    const a=i*2.399, r=1.04+townNoise(i+91)*.68;
    const x=Math.cos(a)*radiusX*r,z=Math.sin(a)*radiusZ*r;
    if(Math.abs(x-riverX(z))<2)continue;
    if(i%3===0)tree(ground,x,z,1+(i%4)*.18);
    else leafyTree(ground,x,z,1+(i%4)*.16);
  }
  for(let i=0;i<30;i++) {
    const x=Math.sin(i*12.5)*radiusX*.9,z=Math.cos(i*7.3)*radiusZ*.9;
    if(positions.some(([bx,bz])=>Math.hypot(x-bx,z-bz)<3))continue;
    if(Math.abs(x-riverX(z))<1.9||(dashboard ? closestRoad(x,z).distanceToSquared(new THREE.Vector3(x,0,z))<1.8 : Math.abs(x-boulevardX(z))<1.2))continue;
    mesh(ground,new THREE.IcosahedronGeometry(.32,1),i%3?'#6F9553':'#B2C373',x,.24,z);
    if(i%4===0)mesh(ground,new THREE.IcosahedronGeometry(.09,0),'#DA9BA0',x,.6,z);
  }
  for(const [x,z] of [[8,0],[-9,10],[9,13]]) {
    if (districtPark && Math.hypot(x - districtPark.x, z - districtPark.z) < 3.6) continue;
    if(positions.some(([bx,bz])=>Math.hypot(x-bx,z-bz)<4.4))continue;
    box(ground,'#7C694F',x,.015,z,2.4,.08,2.8);
    for(let row=0;row<5;row++)for(let column=0;column<4;column++)mesh(ground,new THREE.IcosahedronGeometry(.15,0),row%2?'#86A050':'#4F7D47',x-.8+column*.5,.18,z-1+row*.45);
    for(const side of [-1,1])for(let j=0;j<6;j++)box(ground,'#A59370',x+side*1.3,.28,z-1.25+j*.5,.08,.6,.08);
  }
  if (dashboard) {
    for (const point of [[-7,-15],[-6.8,-4.1],[-6.9,2.7],[8.8,-14.6],[8.2,-8.8],[-8.1,8.8],[7.9,6.1],[-3.8,18.6],[7.1,15.8]] as [number, number][]) {
      const { x, z } = townPoint(point);
      if (Math.abs(x - riverX(z)) < 2 || positions.some(([px,pz]) => Math.hypot(x-px,z-pz)<2.7)) continue;
      leafyTree(ground,x,z,.71);
      leafyTree(ground,x+.61,z+.71,.49);
    }
    for (const [x,z] of positions) {
      if(closestRoad(x,z).distanceToSquared(new THREE.Vector3(x,0,z))<7.5)continue;
      const edge=x>0?x+1.69:x-1.69;
      box(ground,'#BEAC89',edge,.14,z+1.92,.58,.16,.29);
      for(let i=0;i<3;i++)mesh(ground,new THREE.IcosahedronGeometry(.12,0),i%2?'#DDA294':'#8CA56D',edge-.18+i*.18,.29,z+1.92);
    }
  }
  batch(ground);
  positions.forEach(([x,z],index)=>{
    const destination=TOWN_ROUTES[index],g=new THREE.Group();g.position.set(x,-.08,z);g.rotation.y=dashboard?[-.10,-.19,-.21,0,-.18,-.17,-.26,-.09,-.19,-.22][index]:[-.45,-.32,-.52,-.25,-.43,-.33,-.39,-.28,-.49,-.42][index];g.userData.destination=destination;root.add(g);buildings.set(destination,g);
    buildWaterfrontLandmark(destination,
      (color,px,py,pz,w,h,d) => box(g,color,px,py,pz,w,h,d),
      (color,px,py,pz,r,h,n) => cylinder(g,color,px,py,pz,r,h,n), dark, dashboard);
    // Warm lanterns and mixed stone footings anchor every building to its plot.
    cylinder(g,'#5D5943',1.7,.8,1.7,.035,1.6,6);box(g,'#8B754B',1.7,1.65,1.7,.24,.12,.24);box(g,glass,1.7,1.48,1.7,.13,.24,.13);
    batch(g);
    // Keep the station sign clear of the adjacent square.
    const signX = dashboard && destination === 'Transport' ? x-.82 : x;
    anchors.set(destination,dashboard ? new THREE.Vector3(signX,.12,z+2.05) : new THREE.Vector3(x,2.8,z));
  });
  const scaffold = new THREE.Group();
  if (dashboard) {
    const apartment = buildings.get('Empire')!;
    apartment.add(scaffold);
    for (const x of [-1.6,.28]) {
      for (const z of [1.04,1.55]) box(scaffold,'#C9A364',x,1.65,z,.09,3.15,.09);
    }
    for (const y of [.85,1.7,2.55]) {
      box(scaffold,'#D4AE70',-.66,y,1.35,2.02,.09,.65);
      box(scaffold,'#AF8558',-.66,y+.34,1.58,2.03,.08,.08);
    }
    for (const x of [-1.65,-1.25,-.85,-.45,-.05,.35]) box(scaffold,'#BC9F69',x,.43,1.83,.065,.5,.075);
    batch(scaffold);
    scaffold.visible=false;
  }
  for(let i=0;i<7;i++) {
    const person=new THREE.Group();root.add(person);
    cylinder(person,i%2?'#567EA2':'#BE7754',0,.35,0,.1,.45,6);mesh(person,new THREE.SphereGeometry(.105,6,5),'#D9AE83',0,.7,0);
    people.push({ object: person, phase: i * 3.1, sidewalk: i % 2 ? 1.29 : -1.29 });
    batch(person);
    person.traverse(object => { object.castShadow = false; });
  }
  const ring=mesh(root,new THREE.TorusGeometry(dashboard?2.4:2.2,dashboard?.045:.06,4,48),dashboard?'#F8DE9A':'#F6D179');ring.rotation.x=-Math.PI/2;ring.position.y=.3;ring.visible=false;
  ring.castShadow = false;
  function animate(time: number) {
    for (const [index, point] of foamPositions.entries()) {
      foam.setMatrixAt(index, foamMatrix.makeTranslation(point.x, -.125 + Math.sin(time * 2 + index) * .035, point.z));
    }
    foam.instanceMatrix.needsUpdate = true;
    for (const cart of traffic) {
      const fraction = (cart.phase + time * 1.3 / avenueLength) % 1;
      placeOnAvenue(cart.object, cart.reverse ? 1 - fraction : fraction, cart.lane, cart.reverse);
    }
    for (const person of people) {
      const t = (time * .095 + person.phase) % (Math.PI * 2), u = (1 + Math.cos(t)) * .5;
      if (dashboard) placeOnAvenue(person.object, .12 + u * .75, person.sidewalk, t < Math.PI);
      else {
        const z = Math.cos(t) * (wide ? 5 : 14);
        person.object.position.set(boulevardX(z) + Math.sin(t) * .45, .1, z);
        person.object.rotation.y = t < Math.PI ? Math.PI : 0;
      }
    }
    if (dashboard) {
      const z = landingZ + .37 * Math.sin(time * .4);
      skiff.position.set(riverX(z) + .28, -.095 + Math.sin(time * 1.2) * .026, z);
      skiff.rotation.y = .12 * Math.sin(time * .43);
    }
  }
  animate(0);
  foam.computeBoundingSphere();
  return { root, buildings, anchors, ring, scaffold, animate,
    dispose() {
      foam.dispose();
      root.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
      materials.forEach(material => material.dispose());
      textures.forEach(texture => texture.dispose());
    },
  };
}
