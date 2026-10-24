const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
const THREE=require('three'),{createTransportModel}=require('../src/components/transport/transportModel.ts'),{createDistrictEngine}=require('../src/components/properties/propertyEngine.ts'),{transportAppearanceKey}=require('../src/data/transportDistrict.ts');
const categories={road:['taxi','rideshare','delivery','longhaultrucks'],rail:['commuter_rail','freight_rail','highspeed_rail'],air:['charter','airline','cargo_airline'],sea:['ferry','cargo_ship','supertanker']};
const lots=Object.entries(categories).flatMap(([category,ids])=>ids.map(id=>({id,name:id,category,count:50000,level:1,locked:false,seized:false,working:id==='taxi'})));
for(const dark of [false,true]) {
 const model=createTransportModel(lots,false,dark);assert.equal(model.buildings.size,13);
 let meshes=0,instances=0,disposals=0;const resources=new Set();
 model.root.traverse(object=>{if(object.isMesh){meshes++;resources.add(object.geometry);resources.add(object.material);if(object.isInstancedMesh){instances+=object.count;for(let i=0;i<object.count;i++){const matrix=new THREE.Matrix4();object.getMatrixAt(i,matrix);assert(matrix.elements.every(Number.isFinite));}}}});
 assert(meshes<200,`Mesh budget ${meshes}`);assert(instances<1900,`Instance budget ${instances}`);
 for(const resource of resources)resource.addEventListener('dispose',()=>disposals++);
 model.dispose();assert.equal(disposals,resources.size);model.dispose();assert.equal(disposals,resources.size);
 console.log('TRANSPORT MODEL',dark,{meshes,instances});
}
for(const [width,height] of [[320,740],[430,900],[1440,900],[844,500]]) {
 let scene,camera,markers,failures=0;
 const renderer={shadowMap:{},render(s,c){scene=s;camera=c;s.updateMatrixWorld(true);},dispose(){}};
 const engine=createDistrictEngine(renderer,{width,height,topInset:170,bottomInset:165,dark:false,active:true,lots,onMarkers:value=>markers=value,onSelect(){},onFailure(){failures++;}},createTransportModel,transportAppearanceKey);
 engine.start();assert.equal(markers.length,13);assert(markers.every(marker=>marker.x>0&&marker.x<width&&marker.y>170&&marker.y<height-50));
 for(const group of scene.children[0].children.filter(object=>object.userData.sceneItemId)) {
  let point;
  group.traverse(object=>{if(!point&&object.isInstancedMesh){const matrix=new THREE.Matrix4();object.getMatrixAt(0,matrix);point=new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(group.matrixWorld).project(camera);}});
  assert.equal(engine.pick((point.x+1)*width/2,(1-point.y)*height/2),group.userData.sceneItemId);
 }
 const initial=JSON.stringify(markers);engine.pan(50,60);assert.notEqual(JSON.stringify(markers),initial);engine.reset();assert.equal(JSON.stringify(markers),initial);
 engine.zoom(.3);assert.notEqual(JSON.stringify(markers),initial);engine.reset();
 engine.setLots(lots.filter(lot=>lot.category==='air'));assert.equal(markers.length,3);engine.dispose();assert.equal(failures,0);
 console.log('TRANSPORT CAMERA',width,height,'PASS');
}
