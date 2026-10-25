import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {CAPITAL_SITES,capitalRiverX,type CapitalLot} from '../../data/empireCapital';
import {hubUtility} from '../../data/hubNavigation';

export function createCapitalModel(lots:CapitalLot[],_wide:boolean,dark:boolean){
  const root=new THREE.Group(),anchors=new Map<string,THREE.Vector3>(),buildings=new Map<string,THREE.Group>();
  const terrain=new THREE.PlaneGeometry(220,240,80,80);terrain.rotateX(-Math.PI/2);
  const vertices=terrain.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),z=vertices.getZ(i),river=Math.abs(x-capitalRiverX(z));
    vertices.setY(i,river<3.7?-.65:river<5?-.15:Math.min(3,Math.max(Math.abs(x)-38,Math.abs(z)-43,0)*.07)*(1+.3*Math.sin(z*.08)));
  }
  terrain.computeVertexNormals();
  const blockShape=new THREE.Shape();blockShape.moveTo(-.47,-.47);blockShape.lineTo(.47,-.47);blockShape.lineTo(.47,.47);blockShape.lineTo(-.47,.47);blockShape.closePath();
  const block=new THREE.ExtrudeGeometry(blockShape,{depth:.94,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:1,steps:1});block.translate(0,0,-.47);
  const roofShape=new THREE.Shape();roofShape.moveTo(-.5,-.5);roofShape.lineTo(0,.5);roofShape.lineTo(.5,-.5);roofShape.closePath();
  const gable=new THREE.ExtrudeGeometry(roofShape,{depth:1,bevelEnabled:false,steps:1});gable.translate(0,0,-.5);
  const archShape=new THREE.Shape();archShape.moveTo(-.5,-.5);archShape.lineTo(-.5,.05);archShape.absarc(0,.05,.5,Math.PI,0,true);archShape.lineTo(.5,-.5);archShape.lineTo(.32,-.5);archShape.lineTo(.32,.05);archShape.absarc(0,.05,.32,0,Math.PI,false);archShape.lineTo(-.32,-.5);archShape.closePath();
  const arch=new THREE.ExtrudeGeometry(archShape,{depth:.2,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:1,steps:1});arch.translate(0,0,-.1);
  const geometries={terrain,box:block,gable,arch,cylinder:new THREE.CylinderGeometry(1,1,1,16),cone:new THREE.ConeGeometry(1,1,4),sphere:new THREE.SphereGeometry(1,14,8),leaf:new THREE.IcosahedronGeometry(1,1),ring:new THREE.TorusGeometry(1,.04,5,36)};
  const pixels=new Uint8Array(128*128*4);let seed=8147;
  for(let i=0;i<128*128;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const grain=207+(seed>>>27);pixels.set([grain,grain,grain,255],i*4);}
  const grain=new THREE.DataTexture(pixels,128,128);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(42,44);grain.magFilter=THREE.LinearFilter;grain.minFilter=THREE.LinearMipmapLinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true;
  const materials=new Map<string,THREE.MeshStandardMaterial>(),matrix=new THREE.Matrix4(),rotation=new THREE.Quaternion(),custom:THREE.BufferGeometry[]=[];
  const stoneColors:Record<string,string>={'#A8BAAB':'#B7C6AE','#B5C5AD':'#B7C6AE','#C6D0B8':'#B7C6AE','#BFCBB5':'#B7C6AE','#DADCC2':'#E0DFC3','#DBE3CA':'#E0DFC3','#D5D8C4':'#E0DFC3','#D2D9BD':'#E0DFC3','#C9D9C4':'#E0DFC3'};
  const paint=(color:string)=>stoneColors[color]??color;
  const material=(color:string,muted=false)=>{
    color=paint(color);
    const key=`${color}:${muted}`,tint=new THREE.Color(color);if(muted)tint.lerp(new THREE.Color(dark?'#526E5A':'#7E9D77'),.6);
    if(!materials.has(key))materials.set(key,new THREE.MeshStandardMaterial({color:tint,roughness:!muted&&color==='#78B4BA'?.28:.78,metalness:!muted&&color==='#78B4BA'?.2:0,...(dark&&!muted&&color==='#F1CD83'?{emissive:color,emissiveIntensity:.65}:{})}));
    return materials.get(key)!;
  };
  function builder(group:THREE.Group,merge=false,muted=false){
    const batches=new Map<string,{shape:keyof typeof geometries;color:string;matrices:THREE.Matrix4[]}>();
    const part=(shape:keyof typeof geometries,color:string,x:number,y:number,z:number,w:number,h:number,d:number,ry=0,rz=0)=>{
      color=paint(color);
      const key=`${shape}:${color}`,batch=batches.get(key)??{shape,color,matrices:[]};rotation.setFromEuler(new THREE.Euler(0,ry,rz));matrix.compose(new THREE.Vector3(x,y,z),rotation,new THREE.Vector3(w,h,d));batch.matrices.push(matrix.clone());batches.set(key,batch);
    };
    const box=(c:string,x:number,y:number,z:number,w:number,h:number,d:number,ry=0)=>part('box',c,x,y,z,w,h,d,ry);
    return {part,box,finish(){if(merge){
      const buckets=new Map<string,THREE.BufferGeometry[]>();
      for(const batch of batches.values())for(const transform of batch.matrices){const source=geometries[batch.shape],geometry=source.index?source.toNonIndexed():source.clone();geometry.applyMatrix4(transform);const bucket=buckets.get(batch.color)??[];bucket.push(geometry);buckets.set(batch.color,bucket);}
      for(const [color,parts]of buckets){const geometry=mergeGeometries(parts,false);parts.forEach(part=>part.dispose());if(geometry){custom.push(geometry);const mesh=new THREE.Mesh(geometry,material(color,muted));mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}}
      return;
    }for(const batch of batches.values()){
      const mesh=new THREE.InstancedMesh(geometries[batch.shape],material(batch.color),batch.matrices.length);batch.matrices.forEach((value,index)=>mesh.setMatrixAt(index,value));mesh.castShadow=batch.shape!=='terrain';mesh.receiveShadow=true;if(batch.shape==='terrain')mesh.material.map=grain;group.add(mesh);
    }}};
  }
  const scenery=builder(root),b=scenery.box,p=scenery.part,glass=dark?'#F1CD83':'#78B4BA';
  p('terrain',dark?'#426952':'#729B6F',0,0,0,1,1,1);
  function ribbon(points:number[][],width:number,color:string,y:number,steps=100){
    const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal'),position:number[]=[],index:number[]=[];
    for(let i=0;i<=steps;i++){
      const point=curve.getPoint(i/steps),tangent=curve.getTangent(i/steps),normal=new THREE.Vector3(-tangent.z,0,tangent.x).normalize().multiplyScalar(width/2);
      position.push(point.x+normal.x,y,point.z+normal.z,point.x-normal.x,y,point.z-normal.z);if(i<steps){const n=i*2;index.push(n,n+2,n+1,n+1,n+2,n+3);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setIndex(index);geometry.computeVertexNormals();custom.push(geometry);
    const mesh=new THREE.Mesh(geometry,material(color));mesh.receiveShadow=true;root.add(mesh);return mesh;
  }
  const avenue=[[-34,-6],[-19,-4],[-10,-5],[0,-5],[11,-5],[18,0],[18,18],[7,21],[-8,23],[-15,17],[-16,1],[-19,-4]];
  ribbon(avenue,3.4,'#A4AA93',.025);ribbon(avenue,2.9,'#CCD0B0',.04);
  const backLane=[[-18,-4],[-18,-21],[-8,-22],[3,-22],[15,-24],[19,-6]];
  ribbon(backLane,2.5,'#A4AA93',.025);ribbon(backLane,2,'#CCD0B0',.04);
  const access=new THREE.CatmullRomCurve3(avenue.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal').getPoints(120);
  const accessBack=new THREE.CatmullRomCurve3(backLane.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal').getPoints(80);
  for(const [id,site] of Object.entries(CAPITAL_SITES)){
    if(hubUtility('Empire',id))continue;
    const [x,z]=site.position,entry=new THREE.Vector3(x,0,z+3.8),nearest=[...access,...accessBack].reduce((best,value)=>value.distanceToSquared(entry)<best.distanceToSquared(entry)?value:best);
    ribbon([[entry.x,entry.z],[(entry.x+nearest.x)/2,(entry.z+nearest.z)/2+.5],[nearest.x,nearest.z]],1.15,'#CCD0B0',.045,16);
    b('#526D62',x+3.4,1.1,z+3.4,.06,2.2,.06);b('#F1CD83',x+3.4,2.22,z+3.4,.3,.12,.3);
  }
  const riverPoints=Array.from({length:30},(_,i)=>{const z=-110+i*7.5;return [capitalRiverX(z),z];});
  ribbon(riverPoints,7.4,'#B0B79B',-.22);ribbon(riverPoints,5.9,'#458F9D',-.19);material('#458F9D').roughness=.3;material('#458F9D').metalness=.12;
  for(let i=0;i<25;i++){const z=-45+i*4;b('#9ECBC3',capitalRiverX(z)+(i%3-1)*1.2,-.17,z,.6,.018,.06);}
  // A bridge carries the avenue through the river, with continuous approaches.
  ribbon([[18,0],[25,1],[32,1],[47,-1]],2.8,'#CCD0B0',.09,48);
  for(let i=0;i<14;i++){const x=23+i*.62;b('#A6AC94',x,.13,1,.6,.22,3.1);for(const side of [-1,1])b('#D4D5BA',x,.5,1+side*1.65,.18,.62,.2);}
  for(const [x,z,size]of [[-33,-28,1.4],[-28,-32,1.1],[-20,-33,1.2],[-1,-38,1.3],[19,-36,1.2],[-34,0,1.3],[-33,16,1.1],[-32,33,1.5],[-13,34,1.2],[7,38,1.3],[20,37,1.5],[21,20,.8],[20,-27,.8],[-2,12,.9],[8,8,.9],[-7,4,.8]]){
    for(let i=0;i<3;i++){const tx=x+i*.9,tz=z+Math.sin(i)*1.4;p('cylinder','#776C51',tx,.7*size,tz,.11*size,1.4*size,.11*size);p('leaf',i%2?'#638E52':'#43816A',tx,1.8*size,tz,.85*size,1.2*size,.85*size);}
  }
  for(const [x,z]of [[-5,8],[7,5],[-7,-5],[10,19],[-17,-25],[19,-28]]){
    b('#B0B99A',x,.12,z,3.4,.2,1.6);for(let i=0;i<3;i++)p('sphere','#80A369',x-1+i,.4,z,.55,.35,.55);
    b('#987951',x,.65,z+1.3,2,.18,.45);for(const side of [-.7,.7])b('#4B6B61',x+side,.32,z+1.3,.1,.6,.4);
  }
  scenery.finish();
  const animations:((seconds:number)=>void)[]=[];
  function movingBox(group:THREE.Group,color:string,w:number,h:number,d:number,update:(mesh:THREE.Mesh,seconds:number)=>void){
    const mesh=new THREE.Mesh(geometries.box,material(color));mesh.scale.set(w,h,d);mesh.userData.animated=true;group.add(mesh);animations.push(seconds=>update(mesh,seconds));return mesh;
  }
  for(const lot of lots){
    if(hubUtility('Empire',lot.id))continue;
    const site=CAPITAL_SITES[lot.id],[x,z]=site.position,group=new THREE.Group();group.position.set(x,.12,z);group.rotation.y=site.rotation;group.userData.sceneItemId=lot.id;root.add(group);buildings.set(lot.id,group);
    const kit=builder(group,true,!!lot.muted),box=kit.box,part=kit.part;
    box('#A8B8A5',0,.05,0,8,.16,7);box('#D2D9BD',0,.16,0,7.6,.08,6.6);
    const windows=(w:number,h:number,d:number,floors:number)=>{
      for(let floor=0;floor<floors;floor++)for(const cx of [-.3,0,.3])box(glass,cx*w,.9+floor*(h-.7)/floors,d/2+.04,w*.16,.4,.07);
      for(let floor=0;floor<floors;floor++)for(const cz of [-.28,.28])box(glass,w/2+.04,.9+floor*(h-.7)/floors,cz*d,.07,.4,d*.18);
    };
    const hall=(w:number,h:number,d:number,roof='#4D7D83',pitched=true)=>{
      box('#A5B7A8',0,.45,0,w+.25,.5,d+.25);box('#E0DFC3',0,h/2+.3,0,w,h,d);box('#B7C6AE',0,h+.25,0,w+.35,.22,d+.35);
      if(pitched){part('gable',roof,0,h+1,0,w+.55,1.25,d+.55);for(const side of [-1,1])for(let row=0;row<4;row++)box('#A8BAAB',side*(.3+row*w*.12),h+1.57-row*.29,0,.045,.06,d+.5);}
      else{box(roof,0,h+.4,0,w+.3,.23,d+.3);box('#B7C6AE',0,h+.57,-d/2,w+.3,.17,.12);}
      windows(w,h,d,Math.max(1,Math.floor(h/1.1)));box('#426F72',0,1,d/2+.1,1.2,1.6,.12);part('arch','#C6D0B8',0,1.35,d/2+.18,1.8,1.8,.8);
      for(const cx of [-w/2,w/2])box('#B5C5AD',cx,h/2+.3,d/2+.03,.2,h,.2);
      for(let y=.75;y<h;y+=.65)box('#BFCBB5',0,y,-d/2-.02,w,.035,.04);
    };
    if(lot.id==='properties'){
      for(const [cx,cz,w,h,d]of [[-.9,-.8,2.6,11,2.5],[2.2,.6,1.8,5.5,2],[-2,1.6,2,3.4,1.8]]){
        box('#548A99',cx,h/2+.3,cz,w,h,d);box('#477180',cx,h+.45,cz,w+.15,.3,d+.15);
        for(let floor=0;floor<Math.floor(h/.65);floor++)box('#B8D1C9',cx,.6+floor*.65,cz+d/2+.04,w+.05,.045,.07);
        for(const side of [-.35,.35])box(glass,cx+side*w,h/2+.3,cz+d/2+.09,.13,h-.4,.05);
      }
      box('#AFC6BF',-.9,12.2,-.8,.06,1.4,.06);
      box('#B5C5AD',-.9,.7,.9,3.3,.7,1.5);box(glass,-.9,1.15,1.7,2.8,.7,.1);
      for(const cx of [-2.1,.3])box('#D2D9BD',cx,1.1,1.7,.15,1.6,.2);
      for(let i=0;i<4;i++)box('#B7C6AE',-.9,.2+i*.09,2.3+i*.2,3.3,.12,.3);
      box('#739C9A',1.8,1,-2,1.5,1.8,1.2);box('#A8BAAB',1.8,2,-2,1.7,.12,1.4);
    }else if(lot.id==='city'){
      part('cylinder','#96AAA0',0,.28,0,3.3,.25,3.3);part('cylinder','#D5DCC4',0,.48,0,2.1,.35,2.1);part('cylinder','#679FAD',0,.68,0,1.85,.1,1.85);
      part('cylinder','#E0DFC3',0,1.3,0,.24,1.4,.24);part('sphere','#86B8BF',0,2.1,0,.65,.2,.65);
      for(const cx of [-2.6,2.6]){box('#E0DFC3',cx,1.4,-1.5,1.6,2.4,1.9);part('cone',cx<0?'#BA785C':'#5E9590',cx,3,-1.5,1.4,1.3,1.5,Math.PI/4);}
      for(let i=0;i<8;i++){const angle=i*Math.PI/4;part('sphere','#548C65',Math.cos(angle)*3,.5,Math.sin(angle)*2.7,.5,.4,.4);}
      box('#D0D8BE',0,2.8,-2.4,1.4,5,1.2);part('gable','#578583',0,5.9,-2.4,2,1.4,1.8);
      part('sphere','#E7D5A6',0,4.4,-1.75,.48,.48,.08);box('#526D62',0,4.55,-1.65,.05,.28,.05);box('#526D62',.13,4.4,-1.65,.25,.05,.05);
      for(const cx of [-2.2,2.2])for(let i=0;i<3;i++)box('#B7C6AE',cx,.22,1.2+i*.35,.9,.08,.2);
      for(const cx of [-2.5,2.5]){box('#987951',cx,.7,1.6,1.1,.15,.4);box('#526D62',cx,.4,1.6,.7,.6,.2);}
    }else if(lot.id==='transport'){
      hall(5.6,2.2,3,'#638B8E');box(glass,0,1.4,1.56,4.8,1.5,.08);
      for(const side of [-1,1])box('#687D77',side*.5,.28,3.3,.05,.08,3.5);
      for(let i=0;i<6;i++)box('#927F64',0,.22,1.8+i*.6,1.5,.08,.16);
      box('#B4BCAB',5,.05,0,4.2,.35,6);for(let i=0;i<4;i++)box('#788A7D',6.9,.7,-2+i*1.4,.16,1.4,.16);
      box('#E3D3AA',5.5,.45,1.4,1.3,.55,2.8);box('#5D8991',5.5,1.05,1,1.1,.8,1.4);
      if(lot.working)movingBox(group,'#D2B576',1.2,.8,1.9,(mesh,time)=>mesh.position.set(0,.8,2.3+Math.sin(time*.4)*.65));
      else box('#D2B576',0,.8,3.2,1.2,.8,1.9);
      box('#D5D8C4',-2,.5,2.6,2.4,.3,.4);box('#9FBEB5',-2,.5,2.6,.5,.12,2.1);
      box('#BCCDBB',-2.5,2.6,-1.7,1.1,4.8,1.1);box('#4D7D83',-2.5,5.1,-1.7,1.8,.45,1.7);box(glass,-2.5,5.1,-.8,1.6,.35,.08);
      for(const cx of [-1.4,0,1.4])part('arch','#A8BAAB',cx,1.7,1.65,1.3,1.7,.6);
      for(let i=0;i<3;i++){box('#739C9A',3.5,.5,-2+i*.65,1,.7,.55);box('#D2B576',4.6,.5,-2+i*.65,.8,.7,.55);}
    }else if(lot.id==='industry'){
      hall(5.5,2.5,3.6,'#678B7C',false);for(const cx of [-1.5,1.3]){part('cylinder','#AC8A6E',cx,4,-1,.35,7,.35);part('cylinder','#D8C599',cx,6.6,-1,.39,.18,.39);}
      box('#B48C63',-3,.6,2.5,1.6,.8,1);box('#739C9A',2.9,1.4,1.8,1,2.4,1);
      for(const cx of [-1.8,0,1.8]){part('gable','#678B7C',cx,3.2,0,1.7,1,3.8);box(glass,cx,3.1,1.95,1.3,.45,.08);}
      for(const cx of [-2.9,2.9]){part('cylinder','#A7BBB2',cx,1,-2,.65,1.8,.65);part('sphere','#A7BBB2',cx,2,-2,.65,.25,.65);}
      box('#9FBEB5',0,.7,2.4,3.5,.18,.3);for(let i=0;i<3;i++)box('#739C9A',-1.1+i*.9,.5,2.9,.7,.5,.6);
      if(lot.working)for(let i=0;i<3;i++){const smoke=new THREE.Mesh(geometries.sphere,material('#BFCDBD'));group.add(smoke);animations.push(time=>{const phase=(time*.18+i*.33)%1;smoke.position.set(-1.5+phase*.5,7.7+phase*1.7,-1);smoke.scale.setScalar(.2+phase*.4);});}
    }else if(lot.id==='megaprojects'){
      for(const cx of [-2,1])for(const cz of [-1.5,1.5])box('#A3B9AD',cx,2.3,cz,.25,4.3,.25);
      for(const y of [1.5,3,4.5])box('#ADC4B6',-.5,y,0,3.5,.16,3.4);
      box('#CEA85F',3,4.3,-1,.22,8.6,.22);box('#CEA85F',.7,8.5,-1,7,.2,.25);box('#627C70',-2,6.8,-1,.05,3.4,.05);
      for(let i=0;i<7;i++)box('#D8C599',3,1+i,-1,.55,.1,.55);
      box('#B5C5AD',-.5,.7,0,3.8,1,3.7);box(glass,-.5,1.2,1.85,3,.4,.05);
      for(const cx of [-2.3,1.3]){box('#CEA85F',cx,2.7,2,.09,4.8,.09);box('#CEA85F',-.5,2.1,2,3.7,.09,.09);}
      for(let i=0;i<3;i++)box('#A8BAAB',-2+i*1.2,.5,2.7,.8,.7,.6);
      if(lot.working)movingBox(group,'#BD9D62',.7,.7,.7,(mesh,time)=>mesh.position.set(-2,5.5+Math.sin(time*.6)*.5,-1));
    }else if(lot.id==='collectibles'){
      hall(5.2,2.8,3.8,'#7D7293');
      for(const cx of [-2.4,2.4])part('cylinder','#E0DFC3',cx,1.7,2,.18,3,.18);
      box('#759DA2',0,.3,2.7,3,.08,1);box('#C3C9AF',6.2,.02,0,5,.25,5);
      box('#DCDDC6',7,.45,.4,1.6,.6,3.4);box('#6A939D',7,1.05,0,1.2,.6,1.5);box('#B7CEBD',7,1.4,.1,1.4,.12,1.8);
      for(const cx of [-1.6,1.6]){box('#DADCC2',cx,3.4,1.2,1,.7,.8);part('gable','#7D7293',cx,3.95,1.2,1.3,.6,1.1);box(glass,cx,3.5,1.65,.5,.4,.05);}
      for(const cx of [-3,3]){part('cylinder','#DADCC2',cx,1.8,2,.2,3,.2);part('sphere','#D2B16F',cx,3.45,2,.22,.25,.22);}
      for(let i=0;i<7;i++)box('#D8C599',7,.3,-1.7+i*.55,2.2,.12,.13);
      box('#DADCC2',0,.28,2.6,3.4,.12,1.3);for(let i=0;i<4;i++)box('#88ADA3',-1.3+i*.85,.4,3.3,.5,.12,.25);
    }else if(lot.id==='stocks'||lot.id==='history'){
      hall(5.8,3.1,3.8,lot.id==='stocks'?'#48838C':'#6F8C78');
      box('#D5D7B9',0,.45,2.8,6.5,.28,1.7);
      for(const cx of [-2.4,-1.2,1.2,2.4]){part('cylinder','#E9E4C9',cx,2.1,2.2,.18,3.3,.18);box('#A9BDB0',cx,3.8,2.2,.5,.2,.55);}
      part('gable','#AABFB5',0,4.15,2,6.4,1.2,1);
      for(let i=0;i<3;i++)box('#B5C5AD',0,.23+i*.09,3.4+i*.18,6.3,.13,.4);
      box('#DADCC2',0,3.6,2.2,6.4,.2,.75);box('#739C9A',0,4.2,2.55,1.2,.3,.07);
      if(lot.id==='stocks'){part('cylinder','#D3B875',0,5,0,.6,1.2,.6);part('sphere','#8CB6AC',0,5.8,0,.6,.6,.6);}
      else for(const cx of [-1.8,0,1.8])box('#AABFB5',cx,1,3.4,1.2,.9,.5);
    }else if(lot.id==='ventures'){
      hall(4.6,3.2,3.8,'#4F8F8D',false);box(glass,-1.2,2.6,.4,2.2,4.5,3.2);box('#C9D9C4',-1.2,4.95,.4,2.5,.18,3.5);
      part('sphere','#8DB8B3',1.6,4.2,-.7,1.3,.8,1.3);box('#7A9D99',2.5,1.1,2.5,1.1,1.6,.8);
      for(let y=1;y<4.6;y+=.7)box('#DADCC2',-1.2,y,2.05,2.2,.055,.08);for(const cx of [-2.2,-1.2,-.2])box('#DADCC2',cx,2.6,2.07,.045,4.4,.08);
      for(const cx of [.6,1.6,2.6]){box('#527E87',cx,3.65,-1.6,.7,.12,.8);box('#D2D9BD',cx,3.75,-1.6,.7,.04,.04);}
    }else if(lot.id==='mergers'){
      for(const cx of [-1.8,1.8]){box('#B3CBC2',cx,3.6,0,2.1,6.8,3.6);box('#5C8E9B',cx,7.1,0,2.3,.24,3.8);for(let y=1;y<6.8;y+=.7)box(glass,cx,y,1.84,1.8,.38,.08);}
      box('#739FAD',0,4.8,0,2,.8,1.4);box('#DBE3CA',0,5.3,0,2.3,.15,1.7);
      for(const cx of [-2.8,-.8,.8,2.8])box('#DADCC2',cx,3.6,1.86,.1,6.8,.1);box('#B5C5AD',0,.5,2.1,5.8,.4,1.2);
    }else if(lot.id==='auction'){
      hall(5.6,2.7,4,'#8D7693',false);part('sphere','#7E929E',0,3.1,0,2,1.6,1.8);part('cylinder','#D4B36E',0,4.65,0,.18,.5,.18);
      for(const cx of [-2.2,2.2]){part('cylinder','#DADCC2',cx,2.1,2,.2,3.1,.2);box('#B88673',cx,2.6,2.3,.6,1.6,.05);}
      for(const cx of [-1.5,0,1.5])part('arch','#DADCC2',cx,1.55,2.25,1.25,1.7,.8);box('#D8C599',0,3.4,2.15,5.3,.18,.35);
    }else if(lot.id==='contracts'){
      hall(5,2.7,3.8,'#5A7F93');box('#D5DEC5',1.5,3.8,-.7,1.7,3,1.7);part('cone','#5A7F93',1.5,5.9,-.7,1.5,1.1,1.5,Math.PI/4);
      part('sphere','#D2B576',1.5,4.3,.19,.48,.48,.08);box('#4A6E68',1.5,4.45,.29,.06,.36,.06);box('#4A6E68',1.65,4.3,.29,.3,.06,.06);
      for(const cx of [-1.8,-.6,.6])part('arch','#C6D0B8',cx,1.6,2.05,1,1.7,.6);box('#987951',-2,.55,2.7,1,.8,.7);
    }else{
      hall(5,2.5,3.8,'#796C87');box('#4C7476',0,1.3,1.98,3.4,2,.1);box('#A29A71',-2.8,.7,2.1,1.2,1,.9);
      for(const cx of [-1.2,1.2])box('#7C6179',cx,2.5,2.3,1.6,.14,1.3);part('cylinder','#758F80',2.8,1,-1,.45,1.8,.45);
      for(const cx of [-1.8,0,1.8])part('arch','#A8BAAB',cx,1.6,2.05,1.4,1.7,.8);for(let i=0;i<4;i++)box(i%2?'#B88673':'#D2D9BD',-2+i*1.25,2.6,2.3,1.15,.12,1.4);
    }
    kit.finish();anchors.set(lot.id,new THREE.Vector3(x+Math.sin(site.rotation)*4,.25,z+Math.cos(site.rotation)*4));
  }
  // Ambient details are independent of production rewards and stop with the scene lifecycle.
  for(let i=0;i<7;i++){
    const foam=new THREE.Mesh(geometries.box,material('#B6D9CB'));foam.scale.set(.8,.02,.045);root.add(foam);
    animations.push(time=>{const z=-30+i*9+Math.sin(time*.4+i)*.4;foam.position.set(capitalRiverX(z)+Math.sin(time*.3+i)*1.3,-.16,z);});
  }
  const ring=new THREE.Mesh(geometries.ring,material('#E5C37A'));ring.rotation.x=-Math.PI/2;ring.scale.set(4.1,3.7,1);ring.visible=false;root.add(ring);
  let disposed=false;
  return {root,anchors,buildings,ring,animate:(seconds:number)=>{for(const update of animations)update(seconds);},dispose(){if(disposed)return;disposed=true;root.traverse(object=>{if(object instanceof THREE.InstancedMesh)object.dispose();});Object.values(geometries).forEach(value=>value.dispose());custom.forEach(value=>value.dispose());materials.forEach(value=>value.dispose());grain.dispose();}};
}
