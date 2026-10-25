import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {FACILITY_SITES,type FacilityLot} from '../../data/operationalDistricts';
import {hubUtility} from '../../data/hubNavigation';

export function createFacilityModel(lots:FacilityLot[],_wide:boolean,dark:boolean){
  const district=lots[0]?.district??'Army',military=district==='Army',crime=district==='Crime',portfolio=district==='Portfolio',headquarters=district==='HQ',city=district==='City',square=district==='Square';
  const root=new THREE.Group(),anchors=new Map<string,THREE.Vector3>(),buildings=new Map<string,THREE.Group>();
  const roofShape=new THREE.Shape();roofShape.moveTo(-.5,-.5);roofShape.lineTo(0,.5);roofShape.lineTo(.5,-.5);roofShape.closePath();
  const roof=new THREE.ExtrudeGeometry(roofShape,{depth:1,bevelEnabled:false});roof.translate(0,0,-.5);
  const geo={box:new THREE.BoxGeometry(1,1,1),roof,cylinder:new THREE.CylinderGeometry(1,1,1,16),cone:new THREE.ConeGeometry(1,1,12),sphere:new THREE.SphereGeometry(1,14,8),leaf:new THREE.IcosahedronGeometry(1,1),ring:new THREE.TorusGeometry(1,.035,6,40)};
  const materials=new Map<string,THREE.MeshStandardMaterial>(),custom:THREE.BufferGeometry[]=[],animations:((time:number)=>void)[]=[];
  const mat=(color:string)=>{if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.8,...(color==='#87C6CC'?{metalness:.25,roughness:.3}:{}),...(dark&&['#F5CD80','#68D7BC','#D58E99'].includes(color)?{emissive:color,emissiveIntensity:.65}:{})}));return materials.get(color)!;};
  const matrix=new THREE.Matrix4(),quaternion=new THREE.Quaternion();
  function kit(group:THREE.Group,merged=false){
    const batches=new Map<string,{shape:keyof typeof geo;color:string;transforms:THREE.Matrix4[]}>();
    const part=(shape:keyof typeof geo,color:string,x:number,y:number,z:number,w:number,h:number,d:number,ry=0,rz=0)=>{
      const key=`${shape}:${color}`,batch=batches.get(key)??{shape,color,transforms:[]};
      quaternion.setFromEuler(new THREE.Euler(0,ry,rz));matrix.compose(new THREE.Vector3(x,y,z),quaternion,new THREE.Vector3(w,h,d));batch.transforms.push(matrix.clone());batches.set(key,batch);
    };
    return {part,box:(color:string,x:number,y:number,z:number,w:number,h:number,d:number,ry=0)=>part('box',color,x,y,z,w,h,d,ry),finish(){
      if(merged){const buckets=new Map<string,THREE.BufferGeometry[]>();
        for(const batch of batches.values())for(const transform of batch.transforms){const source=geo[batch.shape],g=source.index?source.toNonIndexed():source.clone();g.applyMatrix4(transform);const bucket=buckets.get(batch.color)??[];bucket.push(g);buckets.set(batch.color,bucket);}
        for(const [color,pieces]of buckets){const g=mergeGeometries(pieces);pieces.forEach(piece=>piece.dispose());if(!g)continue;custom.push(g);const mesh=new THREE.Mesh(g,mat(color));mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}
      }else for(const batch of batches.values()){const mesh=new THREE.InstancedMesh(geo[batch.shape],mat(batch.color),batch.transforms.length);batch.transforms.forEach((transform,index)=>mesh.setMatrixAt(index,transform));mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);}
    }};
  }
  const ground=military?'#607D66':crime?'#647B76':'#79A477',stone=military?'#B5B89A':crime?'#ACA99F':'#DBDDC4';
  const pixels=new Uint8Array(128*128*4);let seed=4517;
  for(let i=0;i<128*128;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const shade=206+(seed>>>27);pixels.set([shade,shade,shade,255],i*4);}
  const grain=new THREE.DataTexture(pixels,128,128);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(44,48);grain.magFilter=THREE.LinearFilter;grain.minFilter=THREE.LinearMipmapLinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true;mat(ground).map=grain;
  const scenery=kit(root),b=scenery.box,p=scenery.part;
  b(ground,0,-.55,0,440,.8,560);
  const track=military?'#A0A38B':crime?'#465B60':'#CBD1B6';
  function path(points:readonly (readonly [number,number])[],width:number,color=track,curbs=false){
    for(let i=1;i<points.length;i++){const [ax,az]=points[i-1],[bx,bz]=points[i],length=Math.hypot(bx-ax,bz-az),angle=Math.atan2(bx-ax,bz-az);
      b(color,(ax+bx)/2,-.01,(az+bz)/2,width,.12,length+.15,angle);
      if(curbs)for(const side of [-1,1])b(stone,(ax+bx)/2+Math.cos(angle)*side*width/2,.07,(az+bz)/2-Math.sin(angle)*side*width/2,.14,.15,length,angle);
    }
    for(const [x,z]of points)p('cylinder',color,x,-.01,z,width/2,.12,width/2);
  }
  const spine:readonly (readonly [number,number])[]=city||square?[[-7,-240],[-7,-40],[-4,-22],[0,-5],[0,8],[-5,23],[0,43],[0,240]]:military?[[-4,-240],[-3,-30],[1,-15],[-1,1],[3,16],[1,29],[1,240]]:crime?[[1,-240],[2,-34],[4,-14],[1,8],[4,28],[1,240]]:[[1,-240],[1,-29],[1,-11],[5,-2],[5,7],[1,17],[3,38],[3,240]];
  path(spine,military?4:crime?4.8:3.7,track,!military);
  for(const [id,site] of Object.entries(FACILITY_SITES[district])){
    if(hubUtility(district,id))continue;
    const arrival:[number,number]=[site.x+Math.sin(site.angle)*4,site.z+Math.cos(site.angle)*4];
    let junction=spine[0],distance=Infinity;
    for(let i=1;i<spine.length;i++){const [ax,az]=spine[i-1],[bx,bz]=spine[i],dx=bx-ax,dz=bz-az,t=THREE.MathUtils.clamp(((arrival[0]-ax)*dx+(arrival[1]-az)*dz)/(dx*dx+dz*dz),0,1),point:[number,number]=[ax+dx*t,az+dz*t],d=Math.hypot(point[0]-arrival[0],point[1]-arrival[1]);if(d<distance){distance=d;junction=point;}}
    path([junction,[(junction[0]+arrival[0])/2,arrival[1]],arrival],military?2.8:2.2,track,!military);
  }
  function tree(x:number,z:number,scale=1){b('#726C54',x,.7*scale,z,.23*scale,1.4*scale,.23*scale);p('leaf',dark?'#3A6853':'#4C865B',x,2*scale,z,1.1*scale,1.5*scale,1.1*scale);p('leaf','#699563',x-.35*scale,1.7*scale,z+.1,.8*scale,1*scale,.8*scale);}
  function lamp(x:number,z:number){b('#4C6260',x,1.15,z,.1,2.3,.1);b('#4C6260',x+.2,2.3,z,.5,.08,.12);b('#F5CD80',x+.4,2.22,z,.3,.12,.25);}
  function crate(x:number,z:number){b('#A88D64',x,.4,z,.8,.75,.7);for(const side of [-.27,.27])b('#C9B98C',x+side,.4,z+.37,.08,.75,.05);}
  if(!crime)for(let i=0;i<32;i++){const side=i%2?1:-1,x=side*(30+Math.sin(i*23.3)*6),z=-43+i*3;tree(x,z,.7+.3*(1+Math.sin(i*3.7)));if(i%3===0)p('leaf','#9BAB92',x+2,.3,z+1,.7,.45,.5);}
  if(military){
    for(const x of [-23,23])for(let z=-32;z<31;z+=2){b('#AAA98E',x,.8,z,.4,1.7,1.8);b('#D0C9A4',x,1.72,z,.58,.18,1.85);}
    for(const z of [-33,35])for(let x=-22;x<23;x+=2)if(z<0||Math.abs(x-1)>4)b('#AAA98E',x,.8,z,1.8,1.7,.4);
    for(const [x,z]of [[-23,-33],[23,-33],[-23,32],[23,32]]){b('#8E967E',x,1.65,z,2.3,3.5,2.3);b('#596F64',x,3.5,z,2.6,.3,2.6);for(const dx of [-.75,.75])b('#87C6CC',x+dx,2.7,z+1.17,.7,.65,.08);}
    for(let i=0;i<8;i++){crate(-18+i%3,19+Math.floor(i/3));}for(const x of [-18,18])for(const z of [-27,26])tree(x,z,.75);
    for(let i=0;i<9;i++){b('#6D7E69',-8+i*.65,.28,3,.4,.55,.8);b('#D0C9A4',-8+i*.65,.62,3,.48,.12,.88);}
    b('#ABAA81',-14,.02,6,10,.08,5);for(let i=0;i<5;i++){b('#5B7566',-18+i*1.7,.5,7,.3,1,.3);b('#BBAF87',-18+i*1.7,1.1,7,.6,.12,.35);}
    for(const [x,z]of [[-19,-12],[-17,-14]]){p('roof','#64816D',x,1,z,2.4,1.8,3);b('#3E6557',x,.65,z+1.6,1.2,1.3,.08);}
    for(const z of [7,11])for(let x=-20;x<-6;x+=2){b('#928E6A',x,.45,z,.08,.9,.08);b('#B6AF83',x+1,.5,z,2,.07,.07);}
    for(let i=0;i<4;i++){b('#6A8175',17+i%2*1.2,.45,23+Math.floor(i/2),1,.8,.8);b('#D3B878',17+i%2*1.2,.9,23+Math.floor(i/2),1.05,.1,.85);}
    for(const [x,z]of [[-4,-22],[4,-7],[-4,17],[20,5]])lamp(x,z);
    // Gate markings and tire tracks connect the compound to the off-screen approach.
    for(let z=34;z<65;z+=3)for(const x of [-.9,.9])b('#9D9675',x,.04,z,.25,.025,1.6);
  }else if(crime){
    for(const x of [-28,29])for(let z=-110;z<115;z+=10){const h=3+Math.abs((z+40)%4);b(z%20?'#797D7C':'#847B78',x,h/2,z,6,h,7);b('#4B6061',x,h+.12,z,6.3,.25,7.3);for(let floor=0;floor<2;floor++)for(let n=0;n<3;n++)b('#BBA986',x-1.6+n*1.6,.8+floor*1.2,z+3.54,.6,.65,.05);}
    for(let z=-50;z<55;z+=4)b('#C3BD98',0,.045,z,.13,.025,1.6);
    for(const [x,z]of [[-5,-25],[6,-10],[-6,8],[6,24]])lamp(x,z);
    for(const [x,z]of [[-19,21],[20,4],[-17,-16]]){crate(x,z);b('#506B62',x+1,.45,z,1.1,.9,.8);tree(x+1.5,z+2,.7);}
    for(let i=0;i<5;i++)b('#77756D',-21,.1,-25+i*10,1.3,.13,.4);
    b('#667578',15,.04,10,11,.1,5);for(let i=0;i<5;i++)b('#BDAE83',11+i*1.6,.11,11,.08,.03,3);
    for(const x of [9,22]){b('#4C6260',x,1.2,12,.08,2.4,.08);b('#4C6260',x,2.2,12,1,.08,.08);}b('#4C6260',15.5,2.1,12,13,.05,.05);
    for(let i=0;i<5;i++){b('#675B56',-20,.4,16+i*1.2,.14,.8,.14);b('#A88D64',-20,.6,16+i*1.2,.12,.1,1.2);}
    for(const [x,z]of [[-5,16],[21,-10]]){b('#506B62',x,.45,z,1.4,.8,2.6);b('#87C6CC',x,.95,z-.2,1.3,.6,1.4);for(const cx of [-.75,.75])for(const cz of [-.9,.9])p('cylinder','#374E4A',x+cx,.35,z+cz,.25,.2,.25,0,Math.PI/2);}
  }else if(city||square){
    // Public paths connect to a central green; waterfront routes continue beyond the camera.
    b('#70B6BE',42,-.08,0,24,.1,540);path([[28,-240],[28,-32],[30,-5],[28,25],[29,240]],3.4,'#CFD4BA',true);
    for(let z=-50;z<64;z+=7){lamp(29,z);b('#859E8B',31,.65,z,.12,1.3,.12);b('#859E8B',31,.9,z+3.5,.08,.08,7);}
    p('cylinder','#CDD5B6',0,.04,8,square?9:7,.12,square?9:7);
    p('cylinder','#A9BC94',0,.12,8,square?7.7:5.9,.1,square?7.7:5.9);
    p('cylinder','#DFE1C8',0,.3,8,2.7,.4,2.7);p('cylinder','#70B6BE',0,.55,8,2.2,.12,2.2);
    p('cylinder','#CBD4B7',0,.9,8,.4,.75,.4);p('sphere','#ADE2DA',0,1.45,8,.85,.18,.85);
    path([[0,8],[10,5],[20,6],[32,6],[46,6],[66,6]],2.8,'#C5CDB4',true);
    for(const z of [4.2,7.8]){b('#8B9D8C',41,.8,z,22,.12,.12);for(let x=31;x<54;x+=3)b('#8B9D8C',x,.4,z,.12,.8,.12);}
    for(const [x,z]of [[-27,-27],[-22,-5],[-28,22],[24,-35],[-2,-35],[18,43],[5,22]]){
      tree(x,z,.85);b('#C5CDB4',x,.18,z,3.4,.25,2.8);
      for(let i=0;i<5;i++)p('sphere',i%2?'#D78E9E':'#DFC172',x-1.1+i*.55,.4,z+.8,.18,.25,.18);
    }
    for(const x of [-5,5]){b('#987F61',x,.5,10,2,.18,.65);for(const side of [-.75,.75])b('#506B62',x+side,.25,10,.12,.5,.6);lamp(x,5);}
    if(square){
      // A weekend-market crescent and pennants distinguish the social plaza from business campuses.
      for(let i=0;i<5;i++){const angle=-2.8+i*.38,x=Math.cos(angle)*11,z=8+Math.sin(angle)*10;
        b('#A88D64',x,.7,z,2,1.2,1.2);for(const side of [-1,1])b('#A88D64',x+side,1.7,z,.1,2,.1);
        for(let stripe=0;stripe<4;stripe++)b(stripe%2?'#E8DFBF':['#D58E99','#74B6AE','#A49AC1'][i%3],x-.8+stripe*.53,2.65,z,.52,.16,2);
      }
      for(const x of [-7,7]){b('#8A8270',x,2.3,21,.12,4.6,.12);b('#8A8270',x,3.9,21,1.4,.1,.1);}
      b('#8A8270',0,4.2,21,14,.04,.04);for(let i=0;i<9;i++)p('roof',i%2?'#D58E99':'#74B6AE',-6+i*1.5,4,21,.65,.5,.05);
    }else{
      for(let i=0;i<6;i++){b('#C5CDB4',-27,.15,-14+i*3,2,.2,2);p('leaf','#7B9D6C',-27,.6,-14+i*3,1,.65,1);}
      for(const [x,z]of [[-8,-12],[18,-10],[-9,27],[19,29]])lamp(x,z);
    }
  }else{
    b('#C4CBB2',26,-.06,0,4,.2,480);b('#73B2BE',47,-.08,0,38,.1,540);b('#C4CBB2',28,.3,0,.4,.65,480);
    for(let z=-60;z<65;z+=5){b('#788F83',28,.7,z,.12,1.4,.12);if(z%10===0)lamp(24,z);}
    p('cylinder','#D7D7BB',0,.18,3,3.6,.35,3.6);p('cylinder','#86B8BE',0,.38,3,3,.08,3);p('cylinder','#E1DFC6',0,.8,3,.45,.8,.45);p('sphere','#A8D2D0',0,1.5,3,1,.18,1);
    for(const [x,z]of [[-20,-26],[19,-25],[-20,22],[20,25],[-5,-28],[5,30]]){tree(x,z);b('#C4CBB2',x,.18,z,3,.25,2.8);}
    for(const x of [-7,7])for(const z of [-6,13]){b('#987F61',x,.55,z,2,.16,.6);for(const dx of [-.7,.7])b('#506B62',x+dx,.28,z,.12,.5,.45);}
    for(const [x,z]of [[-4,-22],[5,-5],[-5,19],[23,8]])lamp(x,z);
    for(const [x,z]of [[-22,5],[-20,-29],[13,-3],[15,24]]){b('#C4CBB2',x,.13,z,4,.25,3);for(let i=0;i<4;i++)p('leaf',i%2?'#86A36C':'#729A69',x-1.4+i*.9,.4,z,.65,.4,.9);}
    for(let z=-10;z<28;z+=4){b('#768F83',25,.5,z,.08,1,.08);b('#768F83',25,.75,z+2,.07,.07,4);}
    for(const x of [-4,3])for(let z=-5;z<12;z+=2.4)if(Math.hypot(x,z-3)>4.8)p('sphere','#C19C89',x,.25,z,.4,.2,.4);
    if(portfolio){
      // The river crossing continues into the landscape rather than ending at the lots.
      path([[24,-35],[32,-35],[47,-35],[68,-35],[100,-35]],3.6,'#B3BAAA');
      for(const z of [-37,-33]){b('#78918B',46,.75,z,40,.15,.14);for(let x=28;x<67;x+=3)b('#78918B',x,.4,z,.14,.8,.14);}
      for(const z of [-50,-18,18,45]){lamp(24,z);tree(-24,z,1.1);}
      for(const [x,z]of [[-22,3],[20,33],[-9,-33]]){
        p('cylinder','#D7D7BB',x,.2,z,2,.3,2);p('cylinder','#729A69',x,.5,z,1.6,.45,1.6);
        for(let i=0;i<6;i++)p('sphere','#D99569',x+Math.cos(i)*1.25,.8,z+Math.sin(i)*1.25,.16,.2,.16);
      }
    }
    if(headquarters){
      for(const z of [-32,27])for(const x of [-21,-9,9,22]){
        b('#C4CBB2',x,.2,z,3.5,.4,2);b('#4C865B',x,.65,z,3,.65,1.5);
        lamp(x+2,z);
      }
      for(let z=-25;z<37;z+=6){b('#987F61',-25,.6,z,2,.2,.65);b('#506B62',-25,.3,z,.2,.6,.7);}
      // Arrival forecourt and a restrained reflecting pool between the campus wings.
      b('#C4CBB2',0,.03,12,9,.1,13);b('#D7D7BB',0,.17,10,3,.25,6);b('#73B2BE',0,.32,10,2.5,.08,5.5);
    }
  }
  scenery.finish();
  for(const lot of lots){
    const site=FACILITY_SITES[district][lot.id];if(!site)continue;
    if(hubUtility(district,lot.id))continue;
    const group=new THREE.Group();group.position.set(site.x,.1,site.z);group.rotation.y=site.angle;group.userData.sceneItemId=lot.id;root.add(group);buildings.set(lot.id,group);
    if(crime&&lot.id==='crimes')group.scale.set(1.17,1,1.1);
    if(!crime&&!military&&lot.id==='casework')group.scale.set(1.12,1.12,1.08);
    const k=kit(group,true),box=k.box,part=k.part,glass=dark?'#F5CD80':'#87C6CC';
    box(stone,0,.08,0,8,.22,7);box('#BFC2A8',0,.24,0,7.5,.12,6.5);
    function windows(w:number,h:number,d:number,floors=2){for(let floor=0;floor<floors;floor++)for(const cx of [-.32,0,.32])box(glass,cx*w,.9+floor*(h-.8)/floors,d/2+.04,w*.18,.55,.06);for(const cz of [-.25,.25])box(glass,w/2+.04,1.7,cz*d,.06,.6,d*.22);}
    function hall(w:number,h:number,d:number,color:string,pitched=true){
      box(crime?'#A78B7B':'#D7D7BB',0,h/2+.3,0,w,h,d);box('#A6B5A3',0,h+.3,0,w+.3,.2,d+.3);
      if(pitched)part('roof',color,0,h+1,0,w+.5,1.25,d+.45);else box(color,0,h+.5,0,w+.4,.25,d+.4);
      windows(w,h,d,Math.max(1,Math.floor(h/1.4)));box('#4C6260',0,1,d/2+.09,1,1.6,.15);
      for(let step=0;step<3;step++)box(stone,0,.2+step*.08,d/2+.75-step*.2,2.1,.16,.45);
      if(pitched)for(let i=0;i<6;i++)for(const side of [-1,1])box(color,side*(.15+i*w*.08),h+1.6-i*.1,0,.06,.05,d+.45);
    }
    function columns(w:number,z:number){for(let i=0;i<5;i++){const x=-w/2+i*w/4;part('cylinder','#E1DFC6',x,1.7,z,.18,2.8,.18);box('#BBC4AE',x,.4,z,.5,.2,.5);box('#BBC4AE',x,3.05,z,.5,.2,.5);}box('#D7D7BB',0,3.25,z,w+.6,.3,1.1);part('roof','#7D9C91',0,3.8,z,w+.8,1,1.4);}
    if(city){
      if(lot.vacant){
        box('#9CA98B',0,.35,0,6,.14,4.5);for(const x of [-3,3])for(const z of [-2.25,2.25])box('#D3B878',x,.65,z,.15,.65,.15);
        box('#6F8F79',0,.45,0,4,.1,2.8);box('#E1DFC6',0,.55,0,1.6,.08,1);
      }else if(lot.id==='civic_quarter'){
        for(const [x,z,h,color]of [[-2,-.5,2.6,'#739D87'],[1.5,-1,3.4,'#A7836D'],[.8,1.5,1.7,'#6B91A0']] as const){
          box('#E1DFC6',x,h/2+.4,z,2.5,h,2.3);part('roof',color,x,h+1,z,2.9,1.1,2.7);box(glass,x,h*.7,z+1.2,1.3,.6,.07);box('#6B7D6B',x,.95,z+1.25,.65,1.2,.08);
        }
      }else if(lot.id==='financial_hub'){
        for(const [x,h]of [[-1.9,7.8],[1.7,5.6]]){box('#A6C4BE',x,h/2+.4,0,2.7,h,3.5);box('#588D98',x,h/2+.7,1.8,2.3,h-.5,.08);for(let y=1;y<h;y+=.7)box('#D7D7BB',x,y,1.87,2.7,.08,.08);box('#4E7783',x,h+.5,0,3,.3,3.7);}
        box('#D3B878',-1.9,9,0,.08,2,.08);
      }else if(lot.id==='leisure_coast'){
        hall(5.8,4,3.8,'#B28C76');for(const x of [-2,0,2])for(const y of [1.4,2.7]){box('#D3C9A6',x,y,2.4,1.6,.16,.8);box('#6D8C7B',x,y+.3,2.75,1.6,.35,.07);}
        box('#DFE1C8',0,.45,3.5,4,.25,1.5);box('#70B6BE',0,.6,3.5,3.6,.08,1.1);part('cone','#D58E99',3,2,2.5,1,.35,1);box('#987F61',3,1.1,2.5,.08,1.8,.08);
      }else if(lot.id==='innovation_belt'){
        hall(6,2.4,4,'#688E9D',false);part('sphere','#9DBFC0',-1,3.2,-.2,1.7,1.3,1.7);box('#DBDDC4',2,3.5,-.8,1.3,3,1.3);box('#74B6AE',2,5.2,-.8,1.5,.25,1.5);
        for(let i=0;i<3;i++)box('#4E7783',-1.7+i*1.5,3,1.1,1.1,.12,1.3);
      }else if(lot.id==='people'){
        hall(5.4,2.4,4,'#A49AC1');columns(4.4,2.4);box('#D3B878',0,3.5,2.2,2.8,.4,.15);
      }else if(lot.id==='supply'){
        hall(6,2.6,4,'#739D87',false);box('#506B62',0,1.6,2.1,3.8,2.3,.1);for(let i=0;i<5;i++)box('#B69D77',-2+i,.6,2.9,.7,.7,.7);box('#D3B878',2,3.8,-1,.4,2,.4);
      }else{hall(5.4,3,4,'#A7836D');columns(4.6,2.5);part('sphere','#D3B878',0,4.8,0,.7,.8,.7);}
    }else if(square){
      if(lot.id==='stadium'){
        box('#729C76',0,.4,0,8,.3,5.5);for(const x of [-4,4]){box('#C5CDB4',x,1.2,0,1.4,1.6,6.5);for(let i=0;i<3;i++)box('#D58E99',x,1.3+i*.4,-.5+i*.25,1.2,.22,5.5-i*.5);}
        for(const z of [-3,3])box('#DBDDC4',0,.7,z,7,.7,.6);for(const x of [-2.6,2.6]){box('#EAF0DA',x,.8,0,.06,.1,3);for(const z of [-1.2,1.2])box('#EAF0DA',x,.95,z,.08,1.1,.08);box('#EAF0DA',x,1.5,0,.08,.08,2.4);}
        for(const x of [-4.2,4.2])for(const z of [-3,3]){box('#667D77',x,2.6,z,.12,5,.12);box('#F5CD80',x,5.2,z,1.3,.25,.35);}
      }else if(lot.id==='exchange'){
        hall(5.7,5.3,4.5,'#6A9E94',false);columns(4.6,2.7);box('#87C6CC',0,4.3,2.35,4,2,.08);for(let i=0;i<3;i++)box('#D3B878',-1.5+i*1.5,6.1+i*.3,0,.6,.9+i*.5,1.2);
      }else if(lot.id==='harbor'){
        hall(4.4,2.6,3.5,'#6996A2');box('#A88D64',5,.4,2,12,.3,4);for(let i=0;i<8;i++)box('#C5B18A',5,.58,.2+i*.5,12,.05,.08);for(const x of [-.7,10.7])box('#8F8D74',x,.7,3.7,.25,1.5,.25);
        part('roof','#6B91A0',12,.25,1,2,.65,3.2);box('#D7D7BB',12,.8,1,1,1,1.4);box('#A88D64',12,1.9,1,.07,2,.07);
      }else if(lot.id==='laboratory'){
        hall(5.8,2.8,4.3,'#688E9D',false);part('sphere','#A7C6C4',-1,3.8,0,1.8,1.6,1.8);box('#DBDDC4',2,3.8,-.5,1.3,2.3,1.5);part('cylinder','#A49AC1',2,5.2,-.5,1.1,.25,1.1);
      }else if(lot.id==='noticeboard'){
        for(const x of [-2,2])box('#A88D64',x,1.7,0,.2,3.2,.2);box('#6E8E7C',0,2,0,4.4,2.4,.3);part('roof','#A7836D',0,3.6,0,5,.8,1.2);
        for(const [x,y]of [[-1.1,2.3],[.8,2.1],[-.5,1.6]])box('#F3E8BB',x,y,.2,1,.7,.05);box('#987F61',0,.7,1.4,4,.2,1);
      }else if(lot.id==='rewards'){
        hall(5,2.1,3.5,'#A49AC1');for(let i=0;i<5;i++)box(i%2?'#D3B878':'#E1DFC6',-2+i,2.35,2.3,.95,.15,1);part('sphere','#D3B878',0,3.6,0,.6,.7,.6);
        for(const x of [-2.6,2.6]){box('#A88D64',x,.6,2.7,.8,.8,.8);part('sphere','#D58E99',x,1.2,2.7,.45,.45,.45);}
      }else{hall(5.5,3.2,4,'#739D87');columns(4.5,2.5);box('#D3B878',0,3.5,2.2,2.8,.4,.1);box('#A88D64',0,.7,3,2,.6,.8);}
    }else if(military){
      if(lot.id==='command'){
        hall(5.8,3.6,4.4,'#566F72');box('#A6B5A3',0,5,-.7,2,2.4,2);box('#4C6260',0,6.3,-.7,2.3,.22,2.3);part('cylinder','#C6C9B2',1.4,5.6,-.6,.06,4,.06);box('#D99569',1.85,7,-.6,.9,.5,.07);for(const cx of [-2,2])box('#BFC2A8',cx,2.1,2.35,.3,3.4,.35);
      }else if(lot.id==='barracks'){
        hall(6,2.4,3.8,'#658678');hall(3.8,1.5,2.5,'#658678');for(let i=0;i<4;i++){box('#B9AD86',-2+i*1.3,.35,2.7,.8,.2,.8);part('cylinder','#7B8970',-2+i*1.3,.9,2.7,.12,1,.12);}
      }else if(lot.id==='hospital'){
        hall(5.6,2.8,4.2,'#789C98',false);box('#E1DFC6',0,3.8,-.4,2.2,1.5,2);box('#D58E99',0,4.1,.65,.4,1.2,.08);box('#D58E99',0,4.1,.67,1.1,.35,.09);box('#E1DFC6',-2,.7,2.6,1.4,.8,1);box('#D58E99',-2,1.15,2.6,.4,.08,.6);
      }else if(lot.id==='research'){
        hall(5.5,2.7,4,'#4E8797',false);part('sphere','#9DBFC0',0,3.6,-.3,1.9,1.4,1.9);part('cylinder','#A6B5A3',2.5,2.1,-1,.15,3.5,.15);part('sphere','#87C6CC',2.5,4,-1,1.2,.2,1.2);box('#68D7BC',0,2,2.1,2,.18,.1);
      }else if(lot.id==='heroes'){
        hall(5.5,3,3.7,'#738497');columns(4,2.1);part('cylinder','#A6B5A3',0,4.3,0,.8,.4,.8);part('sphere','#D3B878',0,4.9,0,.6,.6,.6);
      }else if(lot.id==='supplies'){
        hall(6,2.5,4,'#9C9272',false);for(const cx of [-1.7,0,1.7]){box('#596F64',cx,1.5,2.06,1.4,2,.08);for(let row=0;row<5;row++)box('#A6B5A3',cx,.7+row*.35,2.12,1.4,.05,.08);}for(let i=0;i<5;i++)box('#A88D64',-2.2+i,.6,2.9,.7,.6,.6);
      }else if(lot.id==='walls'){
        for(const cx of [-2.4,2.4]){box('#A6B5A3',cx,2.1,0,2,3.8,2);box('#596F64',cx,4.1,0,2.4,.3,2.4);for(const side of [-.7,.7])box('#D7D7BB',cx+side,4.45,0,.5,.6,2.2);}box('#A6B5A3',0,1.3,0,3,2.4,.8);for(let i=0;i<5;i++)box('#596F64',-1.4+i*.7,2.8,0,.45,.6,.9);
      }else{
        for(const cx of [-2.7,2.7]){box('#A6B5A3',cx,1.8,0,1.7,3.2,2.2);box('#596F64',cx,3.5,0,2,.3,2.5);box(glass,cx,2.6,1.14,1.1,.55,.08);}box('#D3B878',0,3.8,0,7,.6,1);box('#C6C9B2',-1,1,1.4,3.5,.12,.13,-.4);
      }
    }else if(crime){
      if(lot.id==='overview'){
        hall(5.5,4.7,4,'#526E76',false);box('#506B62',0,5.2,0,4,.3,3);part('cylinder','#79685E',-1.5,6.1,-.5,.7,1.5,.7);part('cone','#4C6260',-1.5,7,-.5,.9,.5,.9);for(const x of [1,2])box('#596769',x,3,2.2,.12,4,.4);box('#D58E99',0,2.8,2.2,2.7,.14,.15);
      }else if(lot.id==='crew'){
        hall(5.3,3.4,4.3,'#687B8D');box('#9A6D75',0,2,2.6,3.4,.2,1.2);box('#D58E99',0,2.45,2.3,2,.45,.1);for(const cx of [-2,2])box('#506B62',cx,.7,2.7,.7,.8,.7);
      }else if(lot.id==='crimes'||lot.id==='operations'){
        hall(lot.id==='crimes'?6:4.5,lot.id==='crimes'?3.8:5,4.5,lot.id==='crimes'?'#758994':'#726B84',false);box('#596769',0,1.6,2.3,3,2.5,.1);for(let i=0;i<6;i++)box('#9CAAA3',0,.6+i*.38,2.38,3,.04,.1);box('#68D7BC',0,3.2,2.4,2,.12,.1);for(const cx of [-2,2])box('#A88D64',cx,.6,2.7,.7,.7,.7);
      }else if(lot.id==='training'){
        hall(6,2.9,4,'#917C6A');box('#9A6D75',0,2.5,2.5,5,.3,1);box('#D58E99',0,3.15,2.2,2.3,.18,.12);for(const cx of [-1.5,1.5]){part('cylinder','#4C6260',cx,.65,2.8,.22,1,.22);box('#ACA99F',cx,1.2,2.8,.8,.15,.25);}
      }else if(lot.id==='shop'){
        hall(5.5,2.7,4,'#526E76',false);box('#4C6260',0,1.4,2.1,3.5,1.8,.12);for(const x of [-2,2])box('#D3B878',x,.6,2.5,.65,.8,.8);box('#68D7BC',0,2.9,2.2,3,.2,.1);part('cylinder','#9CAAA3',-2.5,3.5,-1,.32,1,.32);
      }else{
        hall(5.4,2.5,4,'#7A6E85');for(let i=0;i<4;i++)box(i%2?'#D7D7BB':'#9A6D75',-1.8+i*1.2,2.45,2.6,1.1,.12,1.1);box('#D3B878',0,2.8,2.15,2,.45,.1);for(const x of [-1.8,1.8])box('#A88D64',x,.5,2.9,.9,.7,.8);
      }
    }else if(portfolio){
      if(lot.id==='goals'){
        hall(6,3.5,4.5,'#4E8797');columns(5,2.7);
        box('#DBDDC4',0,5.2,-.3,1.8,2.8,1.8);part('roof','#4E8797',0,7,-.3,2.3,1,2.3);
        part('cylinder','#D3B878',0,5.5,.66,.5,.15,.5,0,Math.PI/2);
      }else if(lot.id==='stats'){
        hall(5,6,4,'#4E8797',false);box('#87C6CC',0,3.6,2.1,4,4.5,.1);
        for(const x of [-1.5,0,1.5])box('#DBDDC4',x,3.5,2.2,.16,5.4,.16);
        for(let i=0;i<3;i++)box('#D3B878',-1.2+i*1.2,6.7+i*.4,0,.7,1+i*.8,1.5);
      }else if(lot.id==='challenges'){
        hall(5.5,2.6,4,'#A8856B');for(let i=0;i<4;i++)box(i%2?'#D7D7BB':'#D99569',-1.8+i*1.2,2.6,2.6,1.15,.18,1.3);
        for(const x of [-2,2]){box('#A88D64',x,.6,3,.8,.8,.8);part('sphere','#D3B878',x,1.2,3,.4,.35,.4);}
      }else if(lot.id==='ledger'||lot.id==='chronicle'){
        hall(6,3.8,4.5,lot.id==='ledger'?'#6C9684':'#917C6A');columns(5,2.7);
        for(const x of [-2.8,2.8]){box('#DBDDC4',x,2,0,.4,3.5,4.7);box('#D3B878',x,4,0,.55,.3,4.8);}
        if(lot.id==='chronicle'){box('#A6B5A3',0,.7,3,1.5,.7,1);box('#D3B878',0,1.3,3,1.7,.15,1.2);}
      }else if(lot.id==='strategy'){
        hall(5.5,3,4,'#738497',false);part('sphere','#9DBFC0',0,4.1,-.2,2,1.5,2);
        box('#D3B878',0,5.2,.3,.15,.15,2.5);part('cylinder','#D3B878',0,6.1,-.2,.06,1.5,.06);
      }else if(lot.id==='rivals'){
        for(const x of [-1.8,1.8]){box('#DBDDC4',x,2.2,0,3,4,3.8);part('roof',x<0?'#768D9B':'#A8856B',x,4.8,0,3.5,1.2,4.2);box(glass,x,2.4,2,1.8,2.2,.1);}
        box('#D3B878',0,3.4,2.2,1.5,.25,.6);
      }else{
        hall(5.5,2.8,4,'#6C9684',false);columns(4.6,2.5);
        part('cylinder','#D3B878',0,4.7,0,.8,1.4,.8);part('sphere','#D3B878',0,5.5,0,1.1,.5,1.1);
        for(const x of [-1.1,1.1]){part('ring','#D3B878',x,5.2,0,.6,.7,.6);}
        box('#D7D7BB',0,3.7,0,2,.3,2);
      }
    }else if(headquarters){
      if(lot.id==='command'){
        hall(6,5,4.5,'#566F72',false);columns(5,2.7);box('#87C6CC',0,4,2.4,3.4,2,.1);
        box('#DBDDC4',0,6.4,-.4,2,2,2);part('roof','#566F72',0,7.7,-.4,2.5,1,2.5);
        part('cylinder','#D3B878',1.3,6.7,0,.06,3,.06);box('#68D7BC',1.8,7.6,0,1,.6,.05);
      }else if(lot.id==='research'){
        hall(6,3.2,4.3,'#4E8797',false);part('sphere','#9DBFC0',-1,4.2,-.4,1.7,1.4,1.7);
        box('#DBDDC4',2,3.8,-.7,1.4,2,2);part('sphere','#87C6CC',2,5.3,-.7,1.3,.25,1.3);
        for(const x of [-2,0,2])box('#68D7BC',x,2.3,2.25,1.4,.15,.1);
      }else if(lot.id==='upgrades'){
        hall(6,2.8,4.5,'#9C9272');for(const x of [-1.7,1.7]){box('#596F64',x,1.5,2.35,2,2.1,.1);box('#D3B878',x,2.7,2.5,2.1,.2,.6);}
        box('#A6B5A3',2,4,-1,.6,2,.6);part('cone','#596F64',2,5.2,-1,.6,.5,.6);
      }else if(lot.id==='legacy'){
        hall(6,3.4,4.5,'#738497');columns(5,2.7);part('sphere','#7EA49E',0,5.1,0,1.6,1.5,1.6);
        part('cylinder','#D3B878',0,6.8,0,.08,1.4,.08);part('sphere','#D3B878',0,7.5,0,.3,.3,.3);
      }else{
        hall(5.6,lot.id==='economy'?4.5:3.4,4.2,lot.id==='economy'?'#6C9684':'#A8856B');
        columns(4.5,2.6);if(lot.id==='advisors')for(const x of [-2.5,2.5]){box('#A6B5A3',x,1,2.7,.8,1.3,.8);part('sphere','#D3B878',x,1.9,2.7,.4,.4,.4);}
      }
    }else{
      if(lot.id==='casework'||lot.id==='politics'){
        hall(6,3.2,4.4,lot.id==='casework'?'#768D9B':'#6C9684');columns(5,2.7);box('#DBDDC4',0,4.6,-.7,2.5,2,2.5);if(lot.id==='politics'){part('sphere','#7EA49E',0,5.6,-.7,1.4,1.2,1.4);part('cylinder','#D3B878',0,7,-.7,.07,1.5,.07);}else{box('#A6B5A3',0,5.8,-.7,2.8,.3,2.8);part('cylinder','#D3B878',0,6.2,-.7,.4,.5,.4);}
      }else if(lot.id==='overview'){
        hall(5.7,3.8,4.2,'#6C9684');box('#DBDDC4',0,5,-.4,1.7,2.5,1.7);part('roof','#6C9684',0,6.6,-.4,2.2,1,2.2);part('cylinder','#D3B878',0,5.3,.49,.5,.12,.5,Math.PI/2,Math.PI/2);box('#4C6260',0,5.3,.61,.05,.45,.05);
      }else if(lot.id==='offshore'){
        hall(5.7,4,4,'#4E8797',false);box('#87C6CC',0,2.5,2.08,4.6,2.8,.08);for(const x of [-2.4,0,2.4])box('#DBDDC4',x,2.4,2.2,.22,3.7,.3);part('sphere','#87C6CC',0,4.8,0,2.3,1,1.8);box('#D3B878',0,1.6,2.35,.12,2,.1);
      }else if(lot.id==='vault'){
        hall(6,2.8,4.3,'#768D9B',false);box('#A6B5A3',0,3.5,0,5,.7,3.2);part('cylinder','#718D8D',0,1.6,2.32,1.1,.2,1.1,0,Math.PI/2);part('cylinder','#D3B878',0,1.6,2.45,.38,.25,.38,0,Math.PI/2);box('#D3B878',0,1.6,2.61,1,.08,.08);box('#D3B878',0,1.6,2.62,.08,1,.08);
      }else if(lot.id==='fronts'){
        for(const x of [-1.8,1.8]){box('#DBDDC4',x,1.9,0,3.2,3.2,4);part('roof',x<0?'#A8856B':'#6C9684',x,4,0,3.6,1,4.4);box(glass,x,1.4,2.1,2.4,1.6,.1);box(x<0?'#D99569':'#68D7BC',x,2.6,2.5,3,.15,1);for(const side of [-.9,.9])box('#DBDDC4',x+side,2.1,2.1,.15,3,.15);}
      }else{
        hall(5,3.3,3.8,'#A8856B');box('#D3B878',0,2.4,2.1,3,.55,.15);for(const x of [-1.4,0,1.4])box('#506B62',x,.7,2.5,.8,1,.7);part('cylinder','#A6B5A3',1.5,4.8,0,.05,3,.05);box('#68D7BC',1.9,5.8,0,.8,.5,.07);
      }
    }
    if(lot.upgrading){
      for(const x of [-3.8,3.8])for(const z of [-2.8,2.8]){box('#BDA56B',x,2.3,z,.1,4.5,.1);for(const y of [1,2.5,4])box('#BDA56B',0,y,z,7.8,.09,.2);}
      box('#D99569',-3,4.3,-2.8,.18,8,.18);box('#D99569',-.4,8.3,-2.8,5.5,.18,.18);box('#4C6260',2,6.9,-2.8,.06,2.8,.06);
    }
    if(crime){
      box('#526E76',2.7,2.1,-1.5,.45,1.2,1.1);for(let i=0;i<6;i++)box('#A6B5A3',2.96,1.7+i*.15,-1.5,.03,.035,.8);
      for(const cx of [-2.7,2.7])box('#596769',cx,1.7,-2.1,.09,3,.09);
      for(let i=0;i<7;i++)box('#9CAAA3',-2.75,.5+i*.45,-2.1,.5,.05,.07);
      box('#4C6260',-2.75,2,-2.1,.07,3.3,.07);box('#4C6260',-3.2,2,-2.1,.07,3.3,.07);
      for(let row=0;row<5;row++)box('#BD9F8B',0,.65+row*.4,-2.08,4.8,.035,.035);
    }
    k.finish();anchors.set(lot.id,new THREE.Vector3(site.x+Math.sin(site.angle)*4,.4,site.z+Math.cos(site.angle)*4));
    if(lot.working){const pulse=new THREE.Mesh(geo.sphere,mat('#68D7BC'));pulse.scale.set(.15,.15,.15);pulse.position.set(0,3,2.45);group.add(pulse);animations.push(time=>{pulse.scale.setScalar(.13+.035*Math.sin(time*2));});}
    if(military&&lot.id==='barracks'&&lot.working){for(let i=0;i<3;i++){const drill=new THREE.Group();group.add(drill);const body=new THREE.Mesh(geo.box,mat('#506B62'));body.scale.set(.22,.45,.2);drill.add(body);const head=new THREE.Mesh(geo.sphere,mat('#D3B878'));head.scale.set(.13,.13,.13);head.position.y=.35;drill.add(head);animations.push(time=>drill.position.set(-2+i*.6,.7,2.8+Math.sin(time*.7)*.4));}}
  }
  const ring=new THREE.Mesh(geo.ring,mat('#E7D28B'));ring.rotation.x=-Math.PI/2;ring.scale.set(4.4,4,1);ring.visible=false;root.add(ring);
  let disposed=false;
  return {root,anchors,buildings,ring,...(animations.length?{animate:(seconds:number)=>animations.forEach(update=>update(seconds))}:{}),dispose(){if(disposed)return;disposed=true;root.traverse(object=>{if(object instanceof THREE.InstancedMesh)object.dispose();});Object.values(geo).forEach(value=>value.dispose());custom.forEach(value=>value.dispose());materials.forEach(value=>value.dispose());grain.dispose();}};
}
