const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(module,file)=>{
  const output=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
  module._compile(output,file);
};
global.cancelAnimationFrame=()=>{};global.requestAnimationFrame=()=>1;
const THREE=require('three');
const {createTownModel,TOWN_ROUTES}=require('../src/components/town/townModel.ts');
const {createTownEngine}=require('../src/components/town/townEngine.ts');
for(const wide of [false,true])for(const dark of [false,true]){
  const model=createTownModel(wide,dark);assert.equal(model.buildings.size,TOWN_ROUTES.length);assert.equal(model.anchors.size,TOWN_ROUTES.length);
  let meshes=0,vertices=0;
  model.root.traverse(object=>{if(object instanceof THREE.Mesh){meshes++;const position=object.geometry.attributes.position;vertices+=position.count;
    for(let i=0;i<position.count;i++)assert(Number.isFinite(position.getX(i))&&Number.isFinite(position.getY(i))&&Number.isFinite(position.getZ(i)));}});
  assert(meshes<350,'Keep scene draw complexity bounded');
  model.animate(1);model.animate(2);model.dispose();console.log('MODEL',wide?'wide':'portrait',dark?'night':'day',{meshes,vertices});
}
for(const topInset of [0,140])for(const [width,height]of [[320,704],[430,908],[1440,908],[844,400]]){
  let markers,renderCount=0,disposed=false,scene,camera;
  const renderer={shadowMap:{},setClearColor(){},render(s,c){renderCount++;scene=s;camera=c;s.updateMatrixWorld(true);},dispose(){disposed=true;}};
  const engine=createTownEngine(renderer,{width,height,topInset,dark:false,reduced:true,onMarkers:value=>{markers=value;},onSelect(){},onFailure(){}});
  engine.start();assert.equal(renderCount,1);assert.equal(markers.length,TOWN_ROUTES.length);
  for(const marker of markers){assert(marker.x>0&&marker.x<width,`${marker.destination} x in bounds at ${width}`);assert(marker.y>topInset&&marker.y<height,`${marker.destination} below HUD and in bounds at ${width}`);}
  const initial=JSON.stringify(markers);engine.turn(.2);assert.notEqual(JSON.stringify(markers),initial);engine.reset();assert.equal(JSON.stringify(markers),initial);
  engine.zoom(.1);assert.notEqual(JSON.stringify(markers),initial);engine.reset();
  const army=scene.children[0].children.find(object=>object.userData.destination==='Army');
  const point=new THREE.Vector3(0,1.2,0).applyMatrix4(army.matrixWorld).project(camera);
  assert.equal(engine.pick((point.x+1)*width/2,(1-point.y)*height/2),'Army');
  engine.dispose();const before=renderCount;engine.draw();assert.equal(renderCount,before);assert(disposed);
  console.log('CAMERA',width,height,'inset',topInset,'PASS');
}
