import * as THREE from 'three';
import { transportPosition, type TransportLot } from '../../data/transportDistrict';

export function createTransportModel(lots: TransportLot[], _wide: boolean, dark: boolean) {
  const root = new THREE.Group(), anchors = new Map<string,THREE.Vector3>(), buildings = new Map<string,THREE.Group>();
  const polygon=(points:number[][])=>{
    const shape=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z))),geometry=new THREE.ShapeGeometry(shape);geometry.rotateX(-Math.PI/2);return geometry;
  };
  const coast=new THREE.CatmullRomCurve3([[35,0],[22,2],[10,5],[5,13],[7,25],[13,34],[30,39],[20,48],[0,62],[-10,85],[-20,120]].map(([x,z])=>new THREE.Vector3(x,0,z))).getPoints(72);
  const terrain=new THREE.PlaneGeometry(240,240,64,64);terrain.rotateX(-Math.PI/2);
  const ground=terrain.attributes.position;
  for(let i=0;i<ground.count;i++){
    const x=ground.getX(i),z=ground.getZ(i),edge=Math.max(Math.abs(x)-40,Math.abs(z)-42,0);
    const coastPoint=coast.reduce((best,point)=>Math.abs(point.z-z)<Math.abs(best.z-z)?point:best,coast[0]);
    ground.setY(i,x>coastPoint.x-12&&z>-10?-.7:-.25+Math.min(3,edge*.075)*(1+.35*Math.sin(x*.16)*Math.cos(z*.12)));
  }
  terrain.computeVertexNormals();
  const grassColors=new Float32Array(ground.count*3);
  for(let i=0;i<ground.count;i++){
    const shade=.91+.06*Math.sin(ground.getX(i)*.19)*Math.cos(ground.getZ(i)*.16);
    grassColors.set([shade,shade+.025,shade-.025],i*3);
  }
  terrain.setAttribute('color',new THREE.BufferAttribute(grassColors,3));
  const geometries = { box: new THREE.BoxGeometry(1,1,1), wheel: new THREE.CylinderGeometry(1,1,1,12),
    sphere: new THREE.SphereGeometry(1,12,8), cone: new THREE.ConeGeometry(1,1,12), ring: new THREE.TorusGeometry(1,.045,5,32),terrain,
    water:polygon([...coast.map(point=>[point.x,point.z]),[120,120],[120,-10]]),
    depot:polygon([[-28,4],[-15,3],[-5,8],[-4,24],[-14,30],[-28,24]]),
    apron:polygon([[2,-30],[23,-32],[30,-22],[28,-5],[17,-3],[3,-7]]),
    ballast:polygon([[-27,-28],[-5,-32],[2,-22],[-4,-4],[-24,2]]),
  };
  const materials = new Map<string,THREE.MeshStandardMaterial>(), matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion();
  const material = (color:string) => {
    if (!materials.has(color)) materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.78,
      ...(dark && color === '#FFE5A4' ? {emissive:color,emissiveIntensity:.6} : {})}));
    return materials.get(color)!;
  };
  function builder(group:THREE.Group) {
    const batches = new Map<string,{shape:keyof typeof geometries;color:string;matrices:THREE.Matrix4[]}>();
    function part(shape:keyof typeof geometries,color:string,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0) {
      const key=`${shape}:${color}`, batch=batches.get(key)??{shape,color,matrices:[]};
      quaternion.setFromEuler(new THREE.Euler(rx,ry,rz));matrix.compose(new THREE.Vector3(x,y,z),quaternion,new THREE.Vector3(w,h,d));batch.matrices.push(matrix.clone());batches.set(key,batch);
    }
    const box = (color:string,x:number,y:number,z:number,w:number,h:number,d:number,ry=0) => part('box',color,x,y,z,w,h,d,0,ry);
    return {part,box,finish(){for(const batch of batches.values()){
      const mesh=new THREE.InstancedMesh(geometries[batch.shape],material(batch.color),batch.matrices.length);
      if(batch.shape==='terrain')mesh.material.vertexColors=true;
      batch.matrices.forEach((value,index)=>mesh.setMatrixAt(index,value));mesh.castShadow=true;mesh.receiveShadow=true;mesh.instanceMatrix.needsUpdate=true;group.add(mesh);
    }}};
  }
  const scenery=builder(root),p=scenery.part,b=scenery.box;
  p('terrain',dark?'#365A48':'#829F71',0,0,0,1,1,1);
  p('depot','#9BA998',0,-.1,0,1,1,1);p('ballast','#A4AA97',0,-.09,0,1,1,1);p('apron','#ADB9AE',0,-.08,0,1,1,1);
  p('water','#3F8D9B',0,-.06,0,1,1,1);
  const curve=(points:number[][],closed=false,steps=64)=>new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)),closed,'centripetal').getPoints(steps);
  function segment(a:THREE.Vector3,c:THREE.Vector3,width:number,color:string,y:number,height=.06){
    b(color,(a.x+c.x)/2,y,(a.z+c.z)/2,width,height,a.distanceTo(c)+.1,Math.atan2(c.x-a.x,c.z-a.z));
  }
  for(let i=1;i<coast.length;i++)segment(coast[i-1],coast[i],1.9,'#C5BC91',-.03,.1);
  // Curved access roads connect naturally placed facilities; the runway remains straight.
  const roads=[curve([[-31,-28],[3,-35],[30,-28],[33,-6],[18,1],[0,7],[-3,29],[-25,30],[-31,7]],true,100),
    curve([[-30,4],[-20,0],[-6,1],[7,-4],[17,-4],[31,-6]],false,36)];
  for(const road of roads)for(let i=1;i<road.length;i++){
    segment(road[i-1],road[i],3.4,'#CAD0B7',-.025);segment(road[i-1],road[i],2.6,'#536969',.025);
    if(i%3===0)segment(road[i-1].clone().lerp(road[i],.25),road[i-1].clone().lerp(road[i],.6),.07,'#E5DEB2',.07,.02);
  }
  const railPaths=[curve([[-130,-70],[-60,-42],[-38,-34],[-28,-25],[-25,-9],[-25,7],[-32,24],[-55,40],[-130,90]],false,110),
    ...[[-21,-12],[-12,-17],[-3,-21]].map(([x,z])=>curve([[-32,-30],[x-3,-30],[x,-24],[x,z+8]],false,35))];
  for(const track of railPaths)for(let i=1;i<track.length;i++){
    const a=track[i-1],c=track[i],angle=Math.atan2(c.x-a.x,c.z-a.z);
    segment(a,c,2.2,'#9D9F8B',-.04,.08);
    for(const side of [-1,1]){
      const offset=new THREE.Vector3(Math.cos(angle)*side*.58,0,-Math.sin(angle)*side*.58);
      segment(a.clone().add(offset),c.clone().add(offset),.08,'#455F62',.09,.14);
    }
    if(i%2===0)b('#887E64',c.x,.01,c.z,1.9,.12,.18,angle);
  }
  for(const [x,z]of [[-21,-12],[-12,-17],[-3,-21]]){
    b('#D4CBB0',x+2.1,.14,z+1,1.5,.3,12);
    b('#4A7B78',x+2.1,2.7,z+1,2.1,.18,9);
    for(const dz of [-2,4])b('#647B70',x+2.1,1.4,z+dz,.12,2.6,.12);
  }
  // A quay follows the coast, with separate fingers, pilings and loading cranes.
  const quay=curve([[20,3],[9,6],[7,12],[9,21],[13,29]],false,30);
  for(let i=1;i<quay.length;i++)segment(quay[i-1],quay[i],2.6,'#A9B59F',.11,.4);
  for(const [z,endX]of [[8,18],[20,28],[32,33]]){
    b('#B9B799',(endX+7)/2,.2,z,endX-7,.35,1.3);
    for(let x=8;x<endX;x+=1.8){b('#85958A',x,.4,z,.12,.14,1.2);p('wheel','#6F7D72',x,-.25,z,.15,1.4,.15);}
  }
  // Runway, taxiway, terminal and hangars have distinct silhouettes.
  b('#465C60',29,.1,-18,3.8,.16,30);b('#697E7A',17,.03,-6,26,.1,2);
  for(let z=-31;z<-3;z+=3)b('#E6E1C9',29,.2,z,.12,.03,1.2);
  for(const x of [27.8,30.2])for(let z=-31;z<-3;z+=2)p('sphere','#FFE5A4',x,.24,z,.07,.07,.07);
  b('#D8DECB',12,1.5,-30,14,3,4);b('#527F87',12,1.8,-27.94,12,1.5,.1);b('#527C7F',12,3.1,-30,14.5,.2,4.5);
  b('#BBCFC4',4,3.1,-30,1.5,6,1.5);b('#4E8390',4,6.2,-30,3,1.2,2.6);b('#D5D9C4',4,6.9,-30,3.2,.2,2.8);
  for(const [x,z]of [[-20,25],[-10,27]]) {b('#C6D0C3',x,1.6,z,7,3.2,5);b(x<-15?'#B3885E':'#4A757A',x,3.3,z,7.4,.25,5.4);b('#526B6C',x,1.2,z-2.55,5.5,2.1,.1);}
  b('#D5D9C5',-23,1.3,-27,10,2.6,4);b('#517D85',-23,2.8,-27,10.4,.25,4.4);
  b('#CED7C7',-24,1.5,5,6,3,5);b('#C09B61',-24,3.1,5,6.5,.25,5.5);b('#5B969B',-24,1.6,7.55,4.5,1.4,.1);
  for(const [x,z]of [[9,6],[14,4],[17,4]])for(let i=0;i<2;i++)b(i?'#B86D57':'#548D8A',x,.8+i*1.3,z,3.4,1.3,1.6);
  for(const [x,z]of [[10,7],[10,22]]) {b('#D5AA57',x,4,z,.25,8,.25);b('#D5AA57',x+2,8,z,7,.3,.35);b('#425F5D',x+4,6.5,z,.05,3,.05);}
  for(const [x,z]of [[-35,-28],[-34,16],[-7,35],[35,-35],[-8,5],[-2,-8],[-27,-18],[0,23],[-22,34]])for(let i=0;i<3;i++){
    p('wheel','#78674D',x+i*.8,.6,z+i%2,.12,1.2,.12);p('sphere','#557C56',x+i*.8,1.6,z+i%2,.75,1,.75);
  }
  for(const [x,z]of [[-36,5],[-15,35],[35,-31],[-34,-34]])for(let i=0;i<4;i++)p('sphere','#8F9C86',x+i*.7,.1,z+(i%2),.65,.45,.6);
  scenery.finish();
  for(const lot of lots) {
    const [x,z]=transportPosition(lot.id), group=new THREE.Group();group.position.set(x,.2,z);group.userData.sceneItemId=lot.id;root.add(group);buildings.set(lot.id,group);
    const v=builder(group),box=v.box,part=v.part, paint=lot.seized?'#8D7670':lot.category==='road'?(lot.id==='taxi'?'#E8BC51':'#4D9C9A'):lot.category==='rail'?'#C66858':lot.category==='air'?'#E4E8D9':'#E0DCC9';
    const glass=dark&&lot.count>0?'#FFE5A4':'#568A9B';
    if(lot.category==='road') {
      const truck=['delivery','longhaultrucks'].includes(lot.id),length=lot.id==='longhaultrucks'?5.7:truck?3.5:2.8;
      for(let i=0;i<Math.max(1,Math.min(3,lot.count));i++) {
        const ox=(i-(Math.max(1,Math.min(3,lot.count))-1)/2)*1.9;
        box(paint,ox,.6,0,1.55,.7,length);box(glass,ox,1.15,truck?-length*.32:0,1.25,.55,truck?1.1:1.4);
        if(truck)box('#D2D9CB',ox,1.3,length*.12,1.6,1.3,length*.65);
        if(lot.id==='taxi')box('#F4D984',ox,1.54,0,.65,.16,.4);
        for(const side of [-1,1])for(const end of [-1,1])part('wheel','#344E51',ox+side*.78,.36,end*(length/2-.5),.32,.2,.32,0,0,Math.PI/2);
        for(const side of [-.5,.5])box('#FFE5A4',ox+side,.65,-length/2-.03,.3,.16,.08);
      }
    } else if(lot.category==='rail') {
      const cars=lot.id==='freight_rail'?3:2;
      for(let i=0;i<cars;i++) {
        const cz=i*3.1-2.5;box(paint,0,.9,cz,1.7,1.5,2.8);box('#527B83',0,1.8,cz,1.8,.18,2.9);
        if(lot.id!=='freight_rail')for(const side of [-1,1])for(const dz of [-.8,0,.8])box(glass,side*.87,1.15,cz+dz,.04,.45,.5);
        for(const side of [-1,1])for(const dz of [-.85,.85])part('wheel','#344E51',side*.75,.35,cz+dz,.28,.2,.28,0,0,Math.PI/2);
      }
      box(glass,0,1.2,-3.95,1.3,.55,.05);
    } else if(lot.category==='air') {
      const length=lot.id==='charter'?4.2:6.2;
      part('sphere',paint,0,1,0,.7,.65,length/2);
      box('#B6C9C3',0,1,0,6,.15,1.1);box('#65969E',0,1.3,-length*.32,.8,.2,.8);
      box('#578591',0,2,length*.36,.12,2,1.3);box('#B6C9C3',0,1.2,length*.38,2.8,.12,.6);
      for(const side of [-1,1]) {part('wheel','#597680',side*1.8,.75,.25,.35,1.3,.35,Math.PI/2);part('wheel','#344E51',side*.55,.3,.7,.2,.14,.2,0,0,Math.PI/2);}
    } else {
      part('sphere','#3E6574',0,.1,0,1.6,.65,4.1);box(paint,0,.5,0,2.6,.3,6.5);
      if(lot.id==='ferry'){box('#DDE4D5',0,1.2,-.6,2.2,1.2,3.6);box(glass,0,1.4,-2.45,1.8,.5,.1);}
      else {for(let row=-1;row<=1;row++)for(const side of [-1,1])box(side<0?'#BD7B59':'#5C9291',side*.6,.95,row*1.3,1.05,.9,1.1);box('#DDE4D5',0,1.5,2.5,2,1.8,1.2);}
      box('#CBAB66',0,2.3,2.1,.18,1.8,.18);
    }
    if(lot.working) {
      for(const side of [-1,1]){box('#D5B366',side*2.2,1.7,0,.1,3.4,.1);box('#D5B366',0,3.5,0,4.5,.2,.2);}
      box('#48625C',0,2.8,0,.05,1.4,.05);part('sphere','#E7BC63',0,2.05,0,.2,.2,.2);
    }
    v.finish();anchors.set(lot.id,new THREE.Vector3(x,.35,z+(lot.category==='rail'?5:lot.category==='road'?3.5:4.5)));
  }
  const ring=new THREE.Mesh(geometries.ring,material('#F4CF76'));ring.rotation.x=-Math.PI/2;ring.scale.set(3.3,3.3,1);ring.visible=false;root.add(ring);
  let disposed=false;
  return {root,anchors,buildings,ring,dispose(){if(disposed)return;disposed=true;root.traverse(object=>{if(object instanceof THREE.InstancedMesh)object.dispose();});Object.values(geometries).forEach(value=>value.dispose());materials.forEach(value=>value.dispose());}};
}
