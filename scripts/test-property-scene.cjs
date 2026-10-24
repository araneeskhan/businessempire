const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
const THREE=require('three'),{createPropertyModel}=require('../src/components/properties/propertyModel.ts'),{createPropertyEngine}=require('../src/components/properties/propertyEngine.ts');
const tiers=['apartment','office','mall','skyscraper','hotel','casino','airport','space_station','megayacht','private_island','oil_empire','tech_megacorp'];
const lots=tiers.map((tier,index)=>({id:tier,tier,name:tier,count:index%2?1000000:0,level:index,condition:index%2?45:100,cost:100,income:1,work:index===3?'upgrade':'none'}));
for(const wide of [false,true])for(const dark of [false,true])for(const page of [0]){
 const model=createPropertyModel(lots,wide,dark);assert.equal(model.buildings.size,12);
 assert.equal(model.buildings.get('skyscraper').userData.construction,'upgrade');
 model.root.updateMatrixWorld(true);
 if(page===0){
  const size=id=>new THREE.Box3().setFromObject(model.buildings.get(id)).getSize(new THREE.Vector3());
  assert(size('skyscraper').y>size('apartment').y*2,'Skyscraper has a genuinely tall silhouette');
  const facadeWidth=id=>{
   const bounds=new THREE.Box3();
   model.buildings.get(id).traverse(object=>{if(object.isInstancedMesh)for(let i=0;i<object.count;i++){
    const matrix=new THREE.Matrix4();object.getMatrixAt(i,matrix);
    if(matrix.elements[13]>1){object.geometry.computeBoundingBox();bounds.union(object.geometry.boundingBox.clone().applyMatrix4(matrix));}
   }});
   return bounds.getSize(new THREE.Vector3()).x;
  };
  assert(facadeWidth('mall')>facadeWidth('apartment'),'Mall has a broader building footprint');
 }
 let meshes=0,instances=0;const geometries=new Set(),materials=new Set();
 model.root.traverse(object=>{if(object instanceof THREE.Mesh){meshes++;geometries.add(object.geometry);materials.add(object.material);if(object.material.map)materials.add(object.material.map);if(object.isInstancedMesh){instances+=object.count;for(let i=0;i<object.count;i++){const m=new THREE.Matrix4();object.getMatrixAt(i,m);assert(m.elements.every(Number.isFinite));}}}});
 assert(meshes<240,`Bounded draw calls: ${meshes}`);assert(instances<1500,`Bounded parts: ${instances}`);
 let disposed=0;for(const item of [...geometries,...materials])item.addEventListener('dispose',()=>disposed++);
 model.dispose();assert.equal(disposed,geometries.size+materials.size);model.dispose();assert.equal(disposed,geometries.size+materials.size);
 console.log('MODEL',wide,dark,page,{meshes,instances});
}
for(const [width,height]of [[320,740],[430,900],[1440,900],[844,500]]){
 let markers,scene,camera,renders=0,failures=0,disposed=false;
 const renderer={shadowMap:{},render(s,c){scene=s;camera=c;s.updateMatrixWorld(true);renders++;},dispose(){disposed=true;}};
 const engine=createPropertyEngine(renderer,{width,height,topInset:174,bottomInset:135,dark:false,active:true,lots,onMarkers:value=>{markers=value;},onSelect(){},onFailure(){failures++;}});
 engine.start();assert.equal(markers.length,12);
 for(const point of markers){assert(point.x>0&&point.x<width,`${point.id} X at ${width}`);assert(point.y>0&&point.y<height-30,`${point.id} Y at ${width}`);}
 for(const group of scene.children[0].children.filter(value=>value.userData.propertyId)){
  const point=new THREE.Vector3(0,1,0).applyMatrix4(group.matrixWorld).project(camera);
  assert.equal(engine.pick((point.x+1)*width/2,(1-point.y)*height/2),group.userData.propertyId);
 }
 const initial=JSON.stringify(markers);engine.turn(.15);assert.notEqual(JSON.stringify(markers),initial);engine.reset();assert.equal(JSON.stringify(markers),initial);
 engine.zoom(.15);assert.notEqual(JSON.stringify(markers),initial);engine.reset();
 engine.pan(80,60);assert.notEqual(JSON.stringify(markers),initial);engine.reset();assert.equal(JSON.stringify(markers),initial);
 engine.pan(Infinity,NaN);engine.zoom(NaN);assert.equal(JSON.stringify(markers),initial);
 engine.pan(100000,100000);assert(markers.every(point=>Number.isFinite(point.x)&&Number.isFinite(point.y)));engine.reset();
 const positions=new Map([...scene.children[0].children].filter(value=>value.userData.propertyId).map(value=>[value.userData.propertyId,value.position.clone()]));
 const before=scene.children[0];engine.setLots(lots.map(lot=>({...lot,income:999})));assert.equal(scene.children[0],before);
 engine.setLots(lots.slice(6));assert.notEqual(scene.children[0],before);assert(markers.some(point=>point.id==='airport'));
 for(const group of scene.children[0].children.filter(value=>value.userData.propertyId))assert(group.position.equals(positions.get(group.userData.propertyId)),'Filtering does not move buildings');
 engine.stop();engine.dispose();const count=renders;engine.draw();assert.equal(renders,count);assert(disposed);assert.equal(failures,0);
 console.log('CAMERA',width,height,'PASS');
}
