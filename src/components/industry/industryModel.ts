import * as THREE from 'three';
import {industryPosition,industryRotation,type IndustryLot} from '../../data/industryDistrict';

export function createIndustryModel(lots:IndustryLot[],_wide:boolean,dark:boolean){
  const root=new THREE.Group(),anchors=new Map<string,THREE.Vector3>(),buildings=new Map<string,THREE.Group>();
  const cooling=new THREE.LatheGeometry([new THREE.Vector2(1,-.5),new THREE.Vector2(.78,-.25),new THREE.Vector2(.64,.1),new THREE.Vector2(.7,.35),new THREE.Vector2(.87,.5)],16);
  const terrain=new THREE.PlaneGeometry(240,240,64,64);terrain.rotateX(-Math.PI/2);
  const heightAt=(x:number,z:number)=>-.18+Math.min(3,Math.max(Math.abs(x)-42,Math.abs(z)-46,0)*.07)*(1+.3*Math.sin(x*.13)*Math.cos(z*.15));
  const ground=terrain.attributes.position,colors=new Float32Array(ground.count*3);
  for(let i=0;i<ground.count;i++){const x=ground.getX(i),z=ground.getZ(i),shade=.91+.06*Math.sin(x*.12)*Math.cos(z*.17);
    const wear=Math.max(0,Math.sin(x*.31+z*.15)*Math.cos(z*.28-x*.12))*.07;
    ground.setY(i,heightAt(x,z));colors.set([shade+wear,shade+.025,shade-.015-wear],i*3);}
  terrain.setAttribute('color',new THREE.BufferAttribute(colors,3));terrain.computeVertexNormals();
  // Sample the terrain's actual triangles so tracks cannot dip below its low-poly hills.
  function surfaceHeight(x:number,z:number){
    const gx=THREE.MathUtils.clamp((x+120)/3.75,0,63.999999),gz=THREE.MathUtils.clamp((z+120)/3.75,0,63.999999),ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz,index=iz*65+ix;
    const a=ground.getY(index),b=ground.getY(index+65),c=ground.getY(index+66),d=ground.getY(index+1);
    return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
  }
  const geometries={box:new THREE.BoxGeometry(1,1,1),cylinder:new THREE.CylinderGeometry(1,1,1,14),sphere:new THREE.SphereGeometry(1,12,8),cone:new THREE.ConeGeometry(1,1,4),triangle:new THREE.CircleGeometry(1,3,Math.PI/2),ring:new THREE.TorusGeometry(1,.045,5,32),cooling,terrain};
  const gravelPixels=new Uint8Array(128*128*4);let seed=7391;
  for(let i=0;i<128*128;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const shade=184+((seed>>>24)&63);gravelPixels.set([shade,shade,shade,255],i*4);}
  const gravel=new THREE.DataTexture(gravelPixels,128,128);gravel.wrapS=gravel.wrapT=THREE.RepeatWrapping;gravel.repeat.set(60,60);
  gravel.magFilter=THREE.LinearFilter;gravel.minFilter=THREE.LinearMipmapLinearFilter;gravel.generateMipmaps=true;gravel.needsUpdate=true;
  const materials=new Map<string,THREE.MeshStandardMaterial>(),matrix=new THREE.Matrix4(),quaternion=new THREE.Quaternion();
  function material(color:string,ghost=false){const key=`${color}:${ghost}`;if(!materials.has(key)){
    const tint=new THREE.Color(color);if(ghost)tint.lerp(new THREE.Color(dark?'#6B8277':'#A7B8AD'),.2);
    materials.set(key,new THREE.MeshStandardMaterial({color:tint,roughness:.8,...(dark&&['#FFD483','#E9864A','#70BE9B'].includes(color)&&!ghost?{emissive:color,emissiveIntensity:.55}:{})}));
  }return materials.get(key)!;}
  function builder(group:THREE.Group,ghost=false){
    const batches=new Map<string,{shape:keyof typeof geometries;color:string;matrices:THREE.Matrix4[]}>();
    const part=(shape:keyof typeof geometries,color:string,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0)=>{
      const key=`${shape}:${color}`,batch=batches.get(key)??{shape,color,matrices:[]};quaternion.setFromEuler(new THREE.Euler(rx,ry,rz));matrix.compose(new THREE.Vector3(x,y,z),quaternion,new THREE.Vector3(w,h,d));batch.matrices.push(matrix.clone());batches.set(key,batch);
    };
    const box=(color:string,x:number,y:number,z:number,w:number,h:number,d:number,ry=0)=>part('box',color,x,y,z,w,h,d,0,ry);
    return {part,box,finish(){for(const batch of batches.values()){
      const mesh=new THREE.InstancedMesh(geometries[batch.shape],material(batch.color,ghost),batch.matrices.length);batch.matrices.forEach((value,index)=>mesh.setMatrixAt(index,value));
      if(batch.shape==='terrain'){mesh.material.vertexColors=true;mesh.material.map=gravel;}mesh.castShadow=true;mesh.receiveShadow=true;mesh.instanceMatrix.needsUpdate=true;group.add(mesh);
    }}};
  }
  const scenery=builder(root),p=scenery.part,b=scenery.box;
  p('terrain',dark?'#465B53':'#7B857E',0,0,0,1,1,1);
  const roadGeometries:THREE.BufferGeometry[]=[];
  const tracks=new THREE.Group();tracks.name='yard-dirt-tracks';root.add(tracks);
  const loop=[[-6,38],[-15,32],[-18,27],[-17,15],[-11,5],[-11,-7],[-7,-15],[5,-17],[11,-6],[11,6],[5,16],[5,27],[1,34],[-6,38]];
  const mainCurve=new THREE.CatmullRomCurve3(loop.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal');
  const roads:{points:THREE.Vector3[];width:number}[]=[{points:mainCurve.getPoints(180),width:3.3}];
  const curve=(points:number[][])=>new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal');
  for(const id of ['foundry','refinery','semiconductor','biolab','arsenal','aerospace','gigafactory','nuclear','motorworks','warehouse','projects']){
    const [x,z]=industryPosition(id),rotation=industryRotation(id),entry=new THREE.Vector3(x+Math.sin(rotation)*5.1,0,z+Math.cos(rotation)*5.1);
    const nearest=roads[0].points.reduce((best,point)=>point.distanceToSquared(entry)<best.distanceToSquared(entry)?point:best);
    const midpoint=entry.clone().lerp(nearest,.5);midpoint.x+=Math.sin(rotation)*.7;
    roads.push({points:new THREE.CatmullRomCurve3([nearest.clone(),midpoint,entry],false,'centripetal').getPoints(18),width:1.8});
  }
  roads.push({points:curve([[-6,38],[-7,45],[-4,57],[-10,80],[-17,116]]).getPoints(80),width:3.3});
  roads.push({points:curve([[5,27],[16,30],[26,25],[32,24.5],[47,26],[58,32],[80,29],[117,44]]).getPoints(100),width:2.7});
  // Merge each dirt layer across all tracks: rough shoulders, compacted centers and twin wheel ruts.
  for(const [layer,color,widthScale,offset,lift]of [['shoulder','#96917A',1.36,0,.025],['surface','#BAA986',1,0,.04],['left-rut','#9D947A',.06,-.28,.048],['right-rut','#9D947A',.06,.28,.048]] as const){
    const positions:number[]=[],uvs:number[]=[],indices:number[]=[];
    for(const road of roads){const start=positions.length/3;
      road.points.forEach((point,index)=>{
        const before=road.points[Math.max(0,index-1)],after=road.points[Math.min(road.points.length-1,index+1)],direction=after.clone().sub(before).normalize(),normal=new THREE.Vector3(-direction.z,0,direction.x);
        const half=road.width*widthScale*.5*(1+.07*Math.sin(index*1.7+point.x*.8));
        for(const side of [-1,1]){const x=point.x+normal.x*(offset*road.width+side*half),z=point.z+normal.z*(offset*road.width+side*half);positions.push(x,surfaceHeight(x,z)+lift,z);uvs.push(x/240,z/240);}
        if(index>0){const a=start+(index-1)*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
      });
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();roadGeometries.push(geometry);
    const mat=material(color);mat.map=gravel;mat.roughness=1;const mesh=new THREE.Mesh(geometry,mat);mesh.name=layer;mesh.receiveShadow=true;tracks.add(mesh);
  }
  // Concrete work pads follow each site's angle, leaving dirt circulation space between them.
  for(const id of ['refinery','semiconductor','biolab','foundry','gigafactory','arsenal','motorworks','warehouse']){
    const [x,z]=industryPosition(id),w=id==='warehouse'?12:11.5,d=10,rotation=industryRotation(id);
    b(dark?'#5B6C61':'#9EAFA7',x,-.09,z,w,.1,d,rotation);
    for(let i=-1;i<=1;i++)b('#849B92',x+i*3.3,-.032,z,.035,.012,d*.7);
    for(let i=0;i<3;i++)b('#82958B',x-w*.35+i*.55,-.025,z+d*.25,.4,.015,.11);
    b('#657E76',x+w*.35,-.025,z-d*.3,1.3,.025,.55);
    for(let i=-3;i<=3;i++)b('#AEBAB0',x+w*.35+i*.16,-.005,z-d*.3,.045,.02,.5);
  }
  for(const id of ['foundry','refinery','semiconductor','biolab','arsenal','aerospace','gigafactory','nuclear','motorworks','warehouse','projects']){
    const [x,z]=industryPosition(id);
    b('#465C54',x+4,1.4,z+4,.07,2.8,.07);b('#FFD483',x+4,2.85,z+4,.32,.12,.32);
    for(let i=-2;i<=2;i++)b(i%2?'#D8B76C':'#52655B',x+i*.7,.45,z+4.7,.65,.55,.13);
    for(const cx of [-3,3])for(let i=0;i<5;i++)b(i%2?'#D8B76C':'#52655B',x+cx+i*.22,.3,z+3.35,.2,.015,.45);
  }
  for(const [x,z]of [[-35,-31],[-36,18],[36,-31],[34,26]])for(let i=0;i<3;i++){
    p('cylinder','#7A6A50',x+i*.9,.6,z+i%2,.13,1.2,.13);p('sphere',i%2?'#4F7B5A':'#6E935F',x+i*.9,1.7,z+i%2,.85,1.1,.85);
  }
  for(const [x,z]of [[-39,18],[30,32],[-30,-36],[36,-14]])for(let i=0;i<4;i++)p('sphere','#8F9F8A',x+i*.8,.1,z+i%2,.65,.5,.6);
  for(const [x,z]of [[-29,-7],[-30,12],[2,-7],[30,-17],[8,29]]){
    for(let i=0;i<6;i++)p('sphere',i%2?'#9DA68E':'#B5B49B',x+(i%3)*.7,.3+Math.floor(i/3)*.35,z+Math.floor(i/3)*.5,.75,.55,.7);
    for(let i=0;i<3;i++)b('#6E8B89',x+2.4,.2+i*.2,z-1.5,2.2,.14,.25);
    for(let i=0;i<3;i++){p('cylinder',i%2?'#B87558':'#5C8D88',x-1.3,.6,z+i*.65,.25,1,.25);p('cylinder','#B4BEAF',x-1.3,.98,z+i*.65,.26,.05,.26);}
  }
  for(const [x,z]of [[28,15],[-30,-5]]){
    b('#899E92',x,.02,z,4.1,.15,2.4);
    for(let layer=0;layer<2;layer++){
      b(layer?'#AABCAE':'#6E8B89',x,.7+layer*1.3,z,3.7,1.25,2);
      for(let i=-4;i<=4;i++)b('#AEBAB0',x+i*.36,.7+layer*1.3,z+1.02,.035,1.12,.035);
    }
  }
  for(const [x,z]of [[-13,-8],[8,-6],[-15,23],[24,27]]){
    b('#C5A464',x,.55,z,1.1,.85,1.8);b('#5D8588',x,.9,z-.3,.8,.65,.65);
    for(const side of [-1,1])p('cylinder','#3F5652',x+side*.6,.25,z,.23,.15,.23,0,0,Math.PI/2);
    for(const side of [-.35,.35])b('#627D71',x+side,.12,z+1.4,.12,.12,1.4);
    for(const side of [-.45,.45])for(let i=0;i<7;i++)b('#6B8278',x+side,-.06,z-1-i*.34,.13,.02,.15,.15);
  }
  for(const [x,z]of [[-29,21],[26,-27]]){
    b('#C5A464',x,4,z,.22,8,.22);b('#C5A464',x+2,8,z,7,.22,.25);b('#5C7365',x+4,6.5,z,.04,3,.04);
    for(let i=0;i<7;i++){b('#6F8980',x,1+i,z,.5,.09,.5);p('box','#C5A464',x,1.5+i,z,.08,1.2,.08,0,0,i%2?.4:-.4);}
    for(let i=0;i<3;i++)b('#ABB49D',x-2+i*1.2,.4,z+2,.9,.6,.7);
  }
  const fences=new THREE.Group();fences.name='yard-perimeter-fence';root.add(fences);const fence=builder(fences);
  function fenceRun(ax:number,az:number,bx:number,bz:number){
    const distance=Math.hypot(bx-ax,bz-az),count=Math.ceil(distance/3),dx=(bx-ax)/count,dz=(bz-az)/count,angle=Math.atan2(dx,dz);
    for(let i=0;i<=count;i++)fence.box('#657F78',ax+i*dx,.6,az+i*dz,.08,1.4,.08);
    for(let i=0;i<count;i++){
      const x=ax+(i+.5)*dx,z=az+(i+.5)*dz,length=distance/count;
      for(const y of [.3,.92])fence.box('#90A69C',x,y,z,.045,.045,length,angle);
      for(let j=1;j<=2;j++)fence.box('#91A49A',ax+(i+j/3)*dx,.6,az+(i+j/3)*dz,.025,.85,.025);
    }
  }
  fenceRun(-34,-35,-34,34);fenceRun(-34,-35,32,-35);fenceRun(32,-35,32,22);fenceRun(32,27,32,36);
  fenceRun(-34,36,-13,36);fenceRun(2,36,32,36);fence.finish();
  // Keep loading gates open and warning symbols legible without adding billboard text.
  for(const x of [-12,1]){b('#5A7871',x,.75,36,.3,1.7,.3);b('#DAB76B',x,1.1,36,.34,.18,.34);}
  b('#AABCAE',-17,1,34.5,2,2,2.4);b('#4F797C',-17,1.5,35.74,1.5,.65,.06);b('#6A8982',-17,2.1,34.5,2.3,.18,2.7);
  const warnings=new THREE.Group();warnings.name='yard-warning-signs';root.add(warnings);const warning=builder(warnings);
  for(const id of ['foundry','refinery','arsenal','nuclear','projects']){
    const [x,z]=industryPosition(id),sx=x+3.8,sz=z+4.5;
    warning.box('#657F78',sx,.7,sz,.065,1.5,.065);
    warning.part('triangle','#354C45',sx,1.52,sz,.64,.64,1);
    warning.part('triangle','#E3B953',sx,1.52,sz+.015,.55,.55,1);
    warning.box('#354C45',sx,1.57,sz+.035,.09,.27,.035);warning.box('#354C45',sx,1.32,sz+.035,.09,.08,.035);
  }
  warning.finish();
  scenery.finish();
  const animated:((seconds:number)=>void)[]=[],steamMaterial=new THREE.MeshStandardMaterial({color:dark?'#AAC2BA':'#E2E8D8',transparent:true,opacity:.42,depthWrite:false,roughness:1});
  function smoke(group:THREE.Group,x:number,y:number,z:number,phase:number){
    for(let i=0;i<3;i++){const mesh=new THREE.Mesh(geometries.sphere,steamMaterial);mesh.position.set(x,y+i*.5,z);mesh.scale.setScalar(.35+i*.15);group.add(mesh);
      animated.push(seconds=>{const travel=(seconds*.35+i*.33+phase)%1;mesh.position.set(x+travel*.6,y+travel*2.2,z+travel*.2);mesh.scale.setScalar(.25+travel*.55);});}
  }
  for(const lot of lots){
    const [x,z]=industryPosition(lot.id),group=new THREE.Group();group.position.set(x,.12,z);group.rotation.y=industryRotation(lot.id);group.userData.sceneItemId=lot.id;group.userData.industryStatus=lot.status;root.add(group);buildings.set(lot.id,group);
    const ghost=lot.kind==='factory'&&lot.level===0,kit=builder(group,ghost),box=kit.box,part=kit.part,running=lot.status==='running';
    const wall=lot.id==='foundry'||lot.id==='arsenal'?'#B08A6E':lot.id==='refinery'?'#ACBCB6':'#D3DCCB',roof=lot.id==='motorworks'?'#C8A463':lot.id==='biolab'?'#568D83':'#4D7E83',glass=dark&&lot.level>0?'#FFD483':'#70A7AC';
    box('#899E92',0,.02,0,9,.15,8);box('#ACBFB8',0,.12,0,8.5,.08,7.5);
    const building=(w:number,h:number,d:number)=>{
      box(wall,0,h/2+.2,0,w,h,d);box(roof,0,h+.28,0,w+.35,.2,d+.35);
      for(let i=-2;i<=2;i++)box(glass,i*w*.17,h*.58,d/2+.035,w*.1,.6,.07);
      box('#476F70',0,.95,d/2+.08,1.3,1.5,.12);box('#D5C89F',0,.3,d/2+.6,2,.1,1);
    };
    if(lot.id==='refinery'){
      for(const [cx,cz]of [[-2,-1],[1,-1],[2.3,1.7]]){part('cylinder','#C3CEC1',cx,1.7,cz,.9,3,.9);part('sphere','#C3CEC1',cx,3.15,cz,.9,.35,.9);box('#CF9C61',cx,2.2,cz,1.85,.2,1.85);}
      for(const cx of [-2.9,.2]){part('cylinder','#759797',cx,3.7,-2.5,.25,7,.25);part('cylinder','#D2B66D',cx+1.3,1.2,.5,.13,4,.13,Math.PI/2);}
      box('#507B7C',0,.6,2.2,4.4,1,1.2);if(running)smoke(group,-2.9,7.3,-2.5,.2);
    }else if(lot.id==='foundry'){
      building(5.6,2.5,3.8);
      for(const cx of [-2,1.5]){part('cylinder','#A58267',cx,3.8,-1.3,.38,7,.38);part('cylinder','#D8B574',cx,6.2,-1.3,.42,.25,.42);if(running)smoke(group,cx,7.4,-1.3,cx);}
      box(running?'#E9864A':'#5D6F65',-1,1.1,2,1.4,1.5,.12);
      for(let i=0;i<4;i++)box('#698A88',2.9,.35+i*.16,2.7,1.8,.12,.25);
    }else if(lot.id==='nuclear'){
      for(const cx of [-2,1.7]){part('cooling','#C2CAB5',cx,2.5,0,1.8,4.8,1.8);part('cylinder','#5B7873',cx,4.92,0,1.5,.08,1.5);if(running)smoke(group,cx,5,0,cx*.1);}
      box('#668E87',0,.9,2.7,5,1.7,1.5);box('#D7BF68',0,1.5,3.5,.55,.55,.08);
    }else if(lot.id==='aerospace'){
      building(7,3.3,4.8);box('#668D91',0,1.7,2.49,5.5,2.8,.1);
      part('sphere','#DFE4D4',0,.65,3.1,2.4,.3,.35);box('#A9C1B6',0,.8,3.1,.9,.12,2.4);
      for(const cx of [-2.4,2.4])part('cylinder','#688B90',cx,1,2.8,.5,1.1,.5,Math.PI/2);
    }else if(lot.id==='semiconductor'||lot.id==='biolab'){
      building(5.8,2.7,4.4);box('#A5C8C2',-1.7,1.8,2.3,2.2,2.6,.12);
      for(const cx of [-1.8,0,1.8]){box('#749F9E',cx,3.2,-.4,1.1,.7,1.6);part('cylinder','#B6CCC1',cx,3.65,-.4,.4,.15,.4);}
      if(lot.id==='biolab'){part('sphere','#A2C8BC',2.1,3.2,1.1,.9,.7,.9);box('#7DB494',2.1,1.3,2.4,.9,.9,.13);}
      else for(let i=0;i<3;i++)box('#A6BAAB',-3.2,.7+i*.45,1,1,.35,1.3);
    }else if(lot.id==='gigafactory'){
      building(6.8,2.8,4.5);
      for(const cx of [-2,-.7,.7,2]){box('#456D88',cx,3.05,0,1,.12,3.8);for(const dz of [-1,0,1])box('#99BAB9',cx,3.14,dz,.95,.02,.035);}
      for(const cx of [-2,0,2]){part('cylinder','#77A799',cx,.8,3.1,.45,1.1,.45);box('#C3D8AD',cx,1.4,3.1,.3,.1,.3);}
    }else if(lot.id==='motorworks'){
      building(6.5,2.8,4.6);box('#80ADB0',0,1.6,2.36,5.6,2,.1);
      for(const cx of [-2,0,2]){box(cx<0?'#C48B65':'#629C9A',cx,.6,3.3,1.5,.6,.85);box('#A9C9C0',cx,.95,3.3,.75,.3,.7);}
    }else if(lot.id==='warehouse'){
      building(7.5,3.2,5.5);for(const cx of [-2.3,0,2.3]){box('#587C7C',cx,1.3,2.85,1.7,2.4,.1);box('#D3B77B',cx,2.6,2.95,1.9,.14,.6);}
      const stacks=Math.min(4,Math.floor((lot.occupied??0)/Math.max(1,lot.capacity??1)*4));
      for(let i=0;i<stacks;i++)for(let layer=0;layer<2;layer++)box(i%2?'#A8895F':'#7C9C83',-3+i*1.8,.5+layer*.6,-3.5,1.5,.55,.9);
      box('#BDAB72',3,.7,3.5,1.5,.9,2);box('#617F82',3,1.2,2.8,1.3,.55,.7);
    }else if(lot.id==='projects'){
      if(lot.projectsBuilding){for(const cx of [-2,2]){box('#B7C0AA',cx,1.8,0,.3,3.4,.3);box('#D5B368',0,2.6,0,4.5,.15,.15);}box('#D4AE58',3,4,-1,.25,8,.25);box('#D4AE58',.6,8,-1,7,.25,.3);box('#5B7872',-2,6,-1,.05,4,.05);}
      else{box('#C7CFB9',0,1.1,0,4,2,3);box('#C6A36A',0,2.25,0,4.4,.2,3.4);box(glass,0,1.3,1.56,2,.6,.08);}
      for(let i=0;i<4;i++)box('#9FAE98',-2.5+i*1.5,.45,2.9,1.1,.7,.7);
    }else{
      building(6,2.9,4.2);for(const cx of [-2,0,2]){box('#A18F6D',cx,.6,3.1,1.3,.8,.9);box('#6F8979',cx,1.1,3.1,1.4,.15,1);}
      for(const cx of [-3.8,3.8])for(let cz=-3;cz<=3;cz+=1.2)box('#8A9C82',cx,.65,cz,.07,1.2,.07);
    }
    if(lot.kind==='factory'){
      if(ghost){
        for(const cx of [-3.7,3.7])box('#A9A78B',cx,1.8,2,.08,3.5,.08);
        box('#D5C69A',0,1.4,2.2,7.6,.12,.45);
        for(let i=0;i<3;i++)box('#B7B995',-2+i*1.2,.5,3.4,.85,.6,.65);
      }
      box('#476F65',-3.4,.35,1.5,.5,.3,2.5);
      const lamp=running?'#70BE9B':lot.status==='inputs'||lot.status==='storage'?'#E9864A':lot.status==='paused'?'#8CB5C0':'#BCBEA4';
      part('sphere',lamp,-3.4,1,2.5,.2,.2,.2);
      for(let i=0;i<Math.min(4,Math.max(0,lot.level-1));i++)box('#C0A466',3.4,.5+i*.35,-2,1,.3,1.2);
      if(running){
        box('#566D66',0,.4,-3.4,5.5,.3,.8);
        const cargo=new THREE.Mesh(geometries.box,material('#B6A071'));cargo.scale.set(.55,.45,.55);cargo.position.set(0,.8,-3.4);cargo.castShadow=false;group.add(cargo);animated.push(seconds=>{cargo.position.x=((seconds*.55+x*.02)%1+1)%1*4.5-2.25;});
      }
    }
    kit.finish();anchors.set(lot.id,new THREE.Vector3(x+Math.sin(group.rotation.y)*4.5,.3,z+Math.cos(group.rotation.y)*4.5));
  }
  const ring=new THREE.Mesh(geometries.ring,material('#F4CF76'));ring.rotation.x=-Math.PI/2;ring.scale.set(4.3,4,1);ring.visible=false;root.add(ring);
  let disposed=false;
  return {root,anchors,buildings,ring,animate:animated.length?(seconds:number)=>{for(const update of animated)update(seconds);}:undefined,dispose(){if(disposed)return;disposed=true;root.traverse(object=>{if(object instanceof THREE.InstancedMesh)object.dispose();});Object.values(geometries).forEach(value=>value.dispose());roadGeometries.forEach(value=>value.dispose());materials.forEach(value=>value.dispose());gravel.dispose();steamMaterial.dispose();}};
}
