const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
const THREE=require('three'),{createFacilityModel}=require('../src/components/districts/facilityModel.ts'),{createDistrictEngine}=require('../src/components/properties/propertyEngine.ts'),{FACILITY_SITES,facilityAppearanceKey}=require('../src/data/operationalDistricts.ts');
for(const district of ['Army','Crime','Legal','Portfolio','HQ']){
 const lots=Object.keys(FACILITY_SITES[district]).map(id=>({id,district,working:true,upgrading:id==='barracks'||id==='hospital'}));
 for(const dark of [false,true]){
  const model=createFacilityModel(lots,false,dark),resources=new Set();let meshes=0,instances=0,disposals=0;
  assert.equal(model.buildings.size,lots.length);assert.equal(model.anchors.size,lots.length);
  model.root.traverse(object=>{if(!object.isMesh)return;meshes++;resources.add(object.geometry);resources.add(object.material);if(object.material.map)resources.add(object.material.map);if(object.isInstancedMesh){instances+=object.count;for(let i=0;i<object.count;i++){const transform=new THREE.Matrix4();object.getMatrixAt(i,transform);assert(transform.elements.every(Number.isFinite));}}else assert([...object.geometry.attributes.position.array].every(Number.isFinite));});
  assert(meshes<190,`Mesh budget ${meshes}`);assert(instances<1600,`Instance budget ${instances}`);
  for(const group of model.buildings.values()){const box=new THREE.Box3().setFromObject(group);assert(box.max.y>2);assert.equal(group.userData.sceneItemId,[...model.buildings].find(([,value])=>value===group)[0]);}
  if(model.animate){model.animate(10);model.animate(11);}for(const resource of resources)resource.addEventListener('dispose',()=>disposals++);model.dispose();assert.equal(disposals,resources.size);model.dispose();assert.equal(disposals,resources.size);
  console.log('FACILITY MODEL',district,dark,{meshes,instances});
 }
 for(const [width,height]of [[320,740],[430,900],[1440,900],[844,500]]){
  let scene,camera,markers,failures=0;const renderer={shadowMap:{},render(s,c){scene=s;camera=c;s.updateMatrixWorld(true);},dispose(){}};
  const engine=createDistrictEngine(renderer,{width,height,topInset:135,bottomInset:60,dark:false,active:true,motionEnabled:false,lots,onMarkers:next=>markers=next,onSelect(){},onFailure(){failures++;}},createFacilityModel,facilityAppearanceKey);
  engine.start();assert.equal(markers.length,lots.length);assert(markers.every(marker=>Number.isFinite(marker.x)&&marker.x>0&&marker.x<width&&marker.y>135&&marker.y<height-25));
  for(const group of scene.children[0].children.filter(object=>object.userData.sceneItemId)){
   const box=new THREE.Box3().setFromObject(group),point=box.getCenter(new THREE.Vector3()).project(camera);
   const hit=engine.pick((point.x+1)*width/2,(1-point.y)*height/2);assert.equal(hit,group.userData.sceneItemId,`${district} picking ${group.userData.sceneItemId}`);
  }
  const initial=JSON.stringify(markers);engine.pan(60,40);assert.notEqual(JSON.stringify(markers),initial);engine.reset();assert.equal(JSON.stringify(markers),initial);engine.zoom(.3);assert.notEqual(JSON.stringify(markers),initial);engine.reset();engine.dispose();assert.equal(failures,0);console.log('FACILITY CAMERA',district,width,height,'PASS');
 }
}
