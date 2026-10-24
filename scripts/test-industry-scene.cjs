const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
const THREE=require('three'),{createIndustryModel}=require('../src/components/industry/industryModel.ts'),{createDistrictEngine}=require('../src/components/properties/propertyEngine.ts'),{industryAppearanceKey}=require('../src/data/industryDistrict.ts'),{INDUSTRY_FACILITIES}=require('../src/data/industry.ts');
const lots=[...INDUSTRY_FACILITIES.map(def=>({id:def.id,name:def.name,kind:'factory',status:'running',level:2,progressMs:0,cycleMs:def.tickDurationMs,snapshotAt:Date.now()})),{id:'warehouse',name:'Warehouse',kind:'warehouse',status:'warehouse',level:1,occupied:80,capacity:150},{id:'projects',name:'Projects',kind:'projects',status:'projects',level:1,projectsBuilding:1}];
for(const dark of [false,true]){
 const model=createIndustryModel(lots,false,dark);assert.equal(model.buildings.size,11);assert.equal(typeof model.animate,'function');
 let meshes=0,instances=0,disposals=0;const resources=new Set(),shapes=new Set();
 model.root.traverse(object=>{if(object.isMesh){meshes++;resources.add(object.geometry);resources.add(object.material);if(object.material.map)resources.add(object.material.map);if(object.isInstancedMesh){instances+=object.count;for(let i=0;i<object.count;i++){const matrix=new THREE.Matrix4();object.getMatrixAt(i,matrix);assert(matrix.elements.every(Number.isFinite));}}}});
 assert(model.root.getObjectByName('yard-perimeter-fence').children.length>0);assert(model.root.getObjectByName('yard-warning-signs').children.length>0);
 const roads=model.root.getObjectByName('yard-dirt-tracks');assert.equal(roads.children.length,4);
 for(const road of roads.children){const vertices=road.geometry.attributes.position,normals=road.geometry.attributes.normal;assert(vertices.count>400);assert(Array.from(vertices.array).every(Number.isFinite));for(let i=0;i<normals.count;i++)assert(normals.getY(i)>.9,'Dirt surfaces face upward');}
 const trackPositions=roads.getObjectByName('surface').geometry.attributes.position;assert(Math.max(...Array.from(trackPositions.array).filter((_,index)=>index%3===0))>110);assert(Math.max(...Array.from(trackPositions.array).filter((_,index)=>index%3===2))>110);
 for(const group of model.buildings.values()){
  const bounds=new THREE.Box3().setFromObject(group),size=bounds.getSize(new THREE.Vector3());shapes.add([size.x,size.y,size.z].map(value=>value.toFixed(1)).join(':'));assert(size.length()>3);
 }
 assert(shapes.size>=7,'Distinct factory silhouettes');assert(meshes<220,`Mesh budget ${meshes}`);assert(instances<1300,`Instance budget ${instances}`);
 const cargo=model.buildings.get('foundry').children.find(object=>object.isMesh&&!object.isInstancedMesh&&object.geometry.type==='BoxGeometry');model.animate(10);const before=cargo.position.x;model.animate(11);assert.notEqual(cargo.position.x,before);
 for(const resource of resources)resource.addEventListener('dispose',()=>disposals++);
 model.dispose();assert.equal(disposals,resources.size);model.dispose();assert.equal(disposals,resources.size);
 console.log('INDUSTRY MODEL',dark,{meshes,instances,silhouettes:shapes.size});
}
const paused=createIndustryModel(lots.map(lot=>({...lot,status:lot.kind==='factory'?'paused':lot.status})),false,false);assert.equal(paused.animate,undefined);paused.dispose();
for(const [width,height]of [[320,740],[430,900],[1440,900],[844,500]]){
 let markers,failures=0;
 const renderer={shadowMap:{},render(scene){scene.updateMatrixWorld(true);},dispose(){}};
 const engine=createDistrictEngine(renderer,{width,height,topInset:170,bottomInset:165,dark:false,active:true,lots,onMarkers:value=>markers=value,onSelect(){},onFailure(){failures++;}},createIndustryModel,industryAppearanceKey);
 engine.start();assert.equal(markers.length,11);assert(markers.every(marker=>Number.isFinite(marker.x)&&Number.isFinite(marker.y)&&marker.x>0&&marker.x<width&&marker.y>170&&marker.y<height-45));
 const initial=JSON.stringify(markers);engine.pan(50,60);assert.notEqual(JSON.stringify(markers),initial);engine.reset();assert.equal(JSON.stringify(markers),initial);
 engine.zoom(.3);assert.notEqual(JSON.stringify(markers),initial);engine.reset();engine.setLots(lots.slice(0,1));assert.equal(markers.length,1);engine.dispose();assert.equal(failures,0);
 console.log('INDUSTRY CAMERA',width,height,'PASS');
}
// Animated yards stop when hidden/disposed; other districts and reduced-motion stay on demand.
let nextId=0,renders=0;const frames=new Map();
global.requestAnimationFrame=callback=>{frames.set(++nextId,callback);return nextId;};global.cancelAnimationFrame=id=>frames.delete(id);
const props={width:430,height:900,dark:false,active:true,lots,onMarkers(){},onSelect(){},onFailure(){throw Error('Render failed');}};
const renderer=()=>({shadowMap:{},render(scene){renders++;scene.updateMatrixWorld(true);},dispose(){}});
const engine=createDistrictEngine(renderer(),props,createIndustryModel,industryAppearanceKey);engine.start();assert.equal(frames.size,1);
const [id,callback]=[...frames][0];frames.delete(id);const previous=renders;callback(100);assert(renders>previous);assert.equal(frames.size,1);
engine.stop();assert.equal(frames.size,0);engine.start();assert.equal(frames.size,1);engine.dispose();assert.equal(frames.size,0);
const reduced=createDistrictEngine(renderer(),{...props,motionEnabled:false},createIndustryModel,industryAppearanceKey);reduced.start();assert.equal(frames.size,0);reduced.dispose();
console.log('ANIMATION LIFECYCLE, REDUCED MOTION, DISPOSAL PASS');
