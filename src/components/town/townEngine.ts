import * as THREE from 'three';
import { createTownModel } from './townModel';
import type { TownDestination } from '../../data/town';
import { renderSceneFrame } from '../../lib/graphics';

export interface TownMarker { destination: TownDestination; x: number; y: number }
export interface TownSceneProps {
  width: number; height: number; dark: boolean; reduced: boolean;
  topInset?: number;
  district?: TownDestination;
  onMarkers: (markers: TownMarker[]) => void;
  onSelect: (destination: TownDestination) => void;
  onFailure: () => void;
}
export interface TownSceneHandle { zoom: (amount: number) => void; turn: (amount: number) => void; reset: () => void; highlight: (destination: TownDestination | null) => void }

export function createTownEngine(renderer: THREE.WebGLRenderer, props: TownSceneProps, present = () => {}) {
  const topInset=Math.min(Math.max(0,props.topInset??0),props.height*.5);
  const contentHeight=Math.max(1,props.height-topInset);
  const wide = props.width / contentHeight > 1.15;
  const model = createTownModel(wide,props.dark);
  const district=props.district?model.buildings.get(props.district):undefined;
  if(district)for(const building of model.buildings.values())building.visible=building===district;
  const scene = new THREE.Scene();scene.background=new THREE.Color(props.dark?'#263F42':'#B6CFCE');scene.fog=new THREE.Fog(scene.background,55,105);scene.add(model.root);
  scene.add(new THREE.HemisphereLight(props.dark?'#8EBDCC':'#E6F0EC',props.dark?'#3D5343':'#73805A',props.dark?1.15:1.55));
  const sun = new THREE.DirectionalLight(props.dark?'#99BDDC':'#FFE1AE',props.dark?1.65:2.65);sun.position.set(-14,28,13);scene.add(sun);
  const shadowSize=props.width>1000?1024:512;
  sun.castShadow=true;sun.shadow.mapSize.set(shadowSize,shadowSize);sun.shadow.camera.left=-27;sun.shadow.camera.right=27;
  sun.shadow.camera.top=30;sun.shadow.camera.bottom=-30;sun.shadow.camera.near=1;sun.shadow.camera.far=100;
  sun.shadow.bias=-.0004;sun.shadow.normalBias=.035;sun.shadow.radius=3;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  if(props.dark)for(const destination of ['HQ','Overview'] as const){
    const building=model.buildings.get(destination)!;
    const lantern=new THREE.PointLight('#FFCE83',7,8,2);lantern.position.copy(building.position).add(new THREE.Vector3(0,1.3,1.4));scene.add(lantern);
  }
  const camera = new THREE.OrthographicCamera(-10,10,10,-10,.1,150);
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
  let yaw=0,zoom=1,frame=0,running=false,disposed=false,last=0,previousMarkers='',projectionDirty=true;
  const startAt=Date.now();
  renderer.setClearColor(scene.background,1);renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=props.dark?1.05:1;
  function positionCamera() {
    if(district){
      const aspect=props.width/Math.max(1,props.height),half=5.6;
      const focus=district.position.clone().add(new THREE.Vector3(-half*aspect*.46,1.6,0));
      const lift=props.district==='HQ'?1.1:2;
      camera.left=-half*aspect;camera.right=half*aspect;camera.top=half-lift;camera.bottom=-half-lift;
      camera.position.copy(focus).add(new THREE.Vector3(11,20,24));camera.lookAt(focus);camera.updateProjectionMatrix();camera.updateMatrixWorld();
      projectionDirty=true;return;
    }
    const aspect=props.width/contentHeight;
    const half=(wide?Math.max(7,16/aspect):9.2/aspect)/zoom;
    // Extend the world behind the HUD without moving buildings into its touch targets.
    camera.left=-half*aspect;camera.right=half*aspect;camera.top=half+2*half*topInset/contentHeight;camera.bottom=-half;
    camera.position.set(Math.sin(yaw)*34,32,Math.cos(yaw)*34);camera.lookAt(0,1,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    projectionDirty=true;
  }
  positionCamera();
  function draw(now=Date.now()) {
    if(disposed)return;
    if(!props.reduced)model.animate((now-startAt)/1000);
    if(!renderSceneFrame(renderer,scene,camera,present)){running=false;cancelAnimationFrame(frame);props.onFailure();return;}
    if(!projectionDirty||district)return;
    projectionDirty=false;
    const markers=[...model.anchors].map(([destination,anchor])=>{
      const p=anchor.clone().project(camera);return {destination,x:Math.round((p.x+1)*props.width/2),y:Math.round((1-p.y)*props.height/2)};
    });
    const signature=JSON.stringify(markers);if(signature!==previousMarkers){previousMarkers=signature;props.onMarkers(markers);}
  }
  function loop() { if(!running||disposed)return;const now=Date.now();if(now-last>=33){draw(now);last=now;}frame=requestAnimationFrame(loop); }
  return {
    draw,
    start() {if(disposed||running)return;running=true;draw();if(running&&!props.reduced)frame=requestAnimationFrame(loop);},
    stop() {running=false;cancelAnimationFrame(frame);},
    turn(amount: number) {yaw=THREE.MathUtils.clamp(yaw+amount,-.48,.48);positionCamera();draw();},
    zoom(amount: number) {zoom=THREE.MathUtils.clamp(zoom+amount,.85,1.5);positionCamera();draw();},
    reset() {yaw=0;zoom=1;positionCamera();draw();},
    highlight(destination: TownDestination | null) { const building=destination?model.buildings.get(destination):null;model.ring.visible=!!building;
      if(building)model.ring.position.set(building.position.x,.31,building.position.z);draw(); },
    pick(x: number,y: number) {
      pointer.set(x/props.width*2-1,1-y/props.height*2);raycaster.setFromCamera(pointer,camera);
      for(const hit of raycaster.intersectObject(model.root,true)) {
        let object: THREE.Object3D | null=hit.object;
        while(object){if(object.userData.destination)return object.userData.destination as TownDestination;object=object.parent;}
      }
      return null;
    },
    dispose() {if(disposed)return;running=false;cancelAnimationFrame(frame);disposed=true;model.dispose();sun.shadow.dispose();renderer.dispose();},
  };
}
export type TownEngine = ReturnType<typeof createTownEngine>;
