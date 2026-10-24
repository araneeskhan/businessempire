const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
const THREE=require('three'),{createCapitalModel}=require('../src/components/empire/capitalModel.ts'),{createDistrictEngine}=require('../src/components/properties/propertyEngine.ts'),{CAPITAL_SITES,capitalAppearanceKey}=require('../src/data/empireCapital.ts');
const lots=Object.keys(CAPITAL_SITES).map(id=>({id,working:true}));
for(const dark of [false,true]){
 const model=createCapitalModel(lots,false,dark);assert.equal(model.buildings.size,13);let meshes=0,instances=0,disposals=0;const resources=new Set(),shapes=new Set();
 model.root.traverse(object=>{if(object.isMesh){meshes++;resources.add(object.geometry);resources.add(object.material);if(object.material.map)resources.add(object.material.map);if(object.isInstancedMesh){instances+=object.count;for(let i=0;i<object.count;i++){const matrix=new THREE.Matrix4();object.getMatrixAt(i,matrix);assert(matrix.elements.every(Number.isFinite));}}}});
 for(const building of model.buildings.values()){const size=new THREE.Box3().setFromObject(building).getSize(new THREE.Vector3());shapes.add([size.x,size.y,size.z].map(value=>value.toFixed(1)).join(':'));}
 assert(shapes.size>=11);assert(meshes<240,`Mesh budget ${meshes}`);assert(instances<1700,`Instance budget ${instances}`);
 const train=model.buildings.get('transport').children.find(object=>object.userData.animated);model.animate(10);const first=train.position.z;model.animate(11);assert.notEqual(train.position.z,first);
 for(const resource of resources)resource.addEventListener('dispose',()=>disposals++);model.dispose();assert.equal(disposals,resources.size);model.dispose();assert.equal(disposals,resources.size);
 console.log('CAPITAL MODEL',dark,{meshes,instances,silhouettes:shapes.size});
}
for(const [width,height]of [[320,740],[430,900],[1440,900],[844,500]]){
 let scene,camera,markers,failures=0;const renderer={shadowMap:{},render(s,c){scene=s;camera=c;s.updateMatrixWorld(true);},dispose(){}};
 const engine=createDistrictEngine(renderer,{width,height,topInset:135,bottomInset:100,dark:false,active:true,lots,onMarkers:value=>markers=value,onSelect(){},onFailure(){failures++;}},createCapitalModel,capitalAppearanceKey);
 engine.start();assert.equal(markers.length,13);assert(markers.every(marker=>Number.isFinite(marker.x)&&marker.x>0&&marker.x<width&&marker.y>135&&marker.y<height-45));
 for(const group of scene.children[0].children.filter(object=>object.userData.sceneItemId)){
  const point=group.localToWorld(new THREE.Vector3(0,.3,0)).project(camera);
  assert.equal(engine.pick((point.x+1)*width/2,(1-point.y)*height/2),group.userData.sceneItemId);
 }
 const initial=JSON.stringify(markers);engine.pan(50,60);assert.notEqual(JSON.stringify(markers),initial);engine.reset();assert.equal(JSON.stringify(markers),initial);engine.zoom(.3);assert.notEqual(JSON.stringify(markers),initial);engine.reset();
 engine.setLots(lots.filter(lot=>CAPITAL_SITES[lot.id].quarter==='finance'));assert.equal(markers.length,4);engine.dispose();assert.equal(failures,0);console.log('CAPITAL CAMERA',width,height,'PASS');
}
