import * as THREE from 'three';
import { acquireTownModel, releaseTownModel } from './townModelPool';
import type { TownDestination } from '../../data/town';
import { renderSceneFrame } from '../../lib/graphics';
import { townCameraFrustum } from '../../data/townLandscape';
import { ambientActive, ambientFrameMs, type GraphicsQuality } from '../../data/sceneMotion';

export interface TownMarker { destination: TownDestination; x: number; y: number }
export interface TownSceneProps {
  width: number; height: number; dark: boolean; reduced: boolean;
  topInset?: number; bottomInset?: number;
  district?: TownDestination;
  dashboard?: boolean;
  active?: boolean;
  /** Ambient-life budget (data/sceneMotion.ts). `reduced` forces 'low'. */
  graphics?: GraphicsQuality;
  construction?: boolean;
  preferred?: TownDestination;
  onMarkers: (markers: TownMarker[]) => void;
  onSelect: (destination: TownDestination) => void;
  onFailure: () => void;
}
export interface TownSceneHandle {
  zoom: (amount: number) => void;
  turn: (amount: number) => void;
  pan: (dx: number, dy: number) => void;
  reset: () => void;
  highlight: (destination: TownDestination | null) => void;
}

export function createTownEngine(renderer: THREE.WebGLRenderer, props: TownSceneProps, present = () => {}) {
  const wide = townCameraFrustum(props.width,props.height,props.topInset??0,props.bottomInset??0).wide;
  // Reused across visits (townModelPool.ts): the build is the expensive part.
  const model = acquireTownModel(wide,props.dark,!!props.dashboard);
  const district=props.district?model.buildings.get(props.district):undefined;
  if(district)for(const building of model.buildings.values())building.visible=building===district;
  const scene = new THREE.Scene();scene.background=new THREE.Color(props.dark?'#263F42':'#B6CFCE');scene.fog=new THREE.Fog(scene.background,55,105);scene.add(model.root);
  scene.add(new THREE.HemisphereLight(props.dark?'#8EBDCC':'#E6F0EC',props.dark?'#3D5343':'#73805A',props.dark?1.15:props.dashboard?1.35:1.55));
  const sun = new THREE.DirectionalLight(props.dark?'#99BDDC':'#FFE1AE',props.dark?1.65:props.dashboard?2.42:2.65);sun.position.set(props.dashboard?-17:-14,props.dashboard?31:28,props.dashboard?15:13);scene.add(sun);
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
  // Draw on demand; ambient life (traffic, people, water) only within the motion budget.
  const quality: GraphicsQuality = props.reduced ? 'low' : props.graphics ?? 'balanced';
  const frameMs = ambientFrameMs(quality);
  let animating=false,wokeAt=0;
  let topInset = props.topInset ?? 0, bottomInset = props.bottomInset ?? 0;
  let panX = 0, panY = 0;
  let preferred = props.preferred ?? null, hovered: TownDestination | null = null;
  if (props.dashboard) model.scaffold.visible = !!props.construction;
  const startAt=performance.now();
  renderer.setClearColor(scene.background,1);renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=props.dark?1.05:1;
  const pickTargets = props.dashboard ? [...model.buildings.values()] : [model.root];
  let dashboardFraming: { center: THREE.Vector2; span: THREE.Vector2 } | undefined;
  if (props.dashboard) {
    // Dashboard orientation and landmark footprints stay fixed while panning.
    camera.position.set(-11, 35, 38);
    camera.lookAt(0, .9, 0);
    camera.updateMatrixWorld();
    const bounds = new THREE.Box2();
    const corner = new THREE.Vector3(), projected = new THREE.Vector2();
    for (const { position } of model.buildings.values()) {
      for (const dx of [-2.25, 2.25]) for (const dz of [-1.82, 2.45]) for (const y of [0, 4.5]) {
        corner.set(position.x + dx, y, position.z + dz).applyMatrix4(camera.matrixWorldInverse);
        bounds.expandByPoint(projected.set(corner.x, corner.y));
      }
    }
    dashboardFraming = { center: bounds.getCenter(new THREE.Vector2()), span: bounds.getSize(new THREE.Vector2()) };
  }

  function positionCamera() {
    if (dashboardFraming) {
      const aspect = props.width / Math.max(1,props.height);
      const top = Math.min(topInset,props.height*.36);
      const bottom = Math.min(bottomInset,props.height*.37);
      const usableHeight = Math.max(1,props.height-top-bottom);
      const { span, center } = dashboardFraming;
      const half = Math.max((span.x+.92)/(2*aspect), (span.y+.65)*props.height/(2*usableHeight))/zoom;
      const y = center.y + (top-bottom)/props.height*half + panY;
      const x = center.x + panX;
      camera.left=x-half*aspect;
      camera.right=x+half*aspect;
      camera.top=y+half;
      camera.bottom=y-half;
      camera.updateProjectionMatrix();
      projectionDirty=true;
      return;
    }
    if(district){
      const aspect=props.width/Math.max(1,props.height),half=5.6;
      const focus=district.position.clone().add(new THREE.Vector3(-half*aspect*.46,1.6,0));
      const lift=props.district==='HQ'?1.1:2;
      camera.left=-half*aspect;camera.right=half*aspect;camera.top=half-lift;camera.bottom=-half-lift;
      camera.position.copy(focus).add(new THREE.Vector3(11,20,24));camera.lookAt(focus);camera.updateProjectionMatrix();camera.updateMatrixWorld();
      projectionDirty=true;return;
    }
    const frame=townCameraFrustum(props.width,props.height,topInset,bottomInset,zoom);
    // Extend the world behind both overlays while keeping landmarks in view.
    camera.left=frame.left;camera.right=frame.right;camera.top=frame.top;camera.bottom=frame.bottom;
    camera.position.set(Math.sin(yaw)*34,32,Math.cos(yaw)*34);camera.lookAt(0,1,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    projectionDirty=true;
  }
  function placeRing() {
    const destination = hovered ?? preferred;
    const building = destination ? model.buildings.get(destination) : undefined;
    if (!building) { model.ring.visible=false; return; }
    model.ring.position.set(building.position.x, props.dashboard ? .19 : .31, building.position.z);
    model.ring.visible=true;
  }
  positionCamera();
  placeRing();
  function draw(now=performance.now()) {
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
  function loop() {
    if(!running||disposed||frameMs===null){animating=false;return;}
    const now=performance.now();
    if(!ambientActive(quality,wokeAt,now)){animating=false;draw(now);return;}
    if(now-last>=frameMs){draw(now);last=now;}
    frame=requestAnimationFrame(loop);
  }
  function wake() {
    wokeAt=performance.now();
    if(running&&!disposed&&!animating&&frameMs!==null){animating=true;frame=requestAnimationFrame(loop);}
  }
  // A static frame between interactions; the ambient loop already draws while it runs.
  function refresh() { if (!animating) draw(); }
  return {
    draw,
    start() {if(disposed||running)return;running=true;draw();wake();},
    stop() {running=false;animating=false;cancelAnimationFrame(frame);},
    wake,
    turn(amount: number) {yaw=THREE.MathUtils.clamp(yaw+amount,-.48,.48);positionCamera();refresh();},
    zoom(amount: number) {zoom=THREE.MathUtils.clamp(zoom+amount,.82,props.dashboard?1.75:1.5);positionCamera();refresh();},
    pan(dx: number,dy: number) {
      if (!props.dashboard) return;
      panX=THREE.MathUtils.clamp(panX - dx*(camera.right-camera.left)/props.width,-12,12);
      panY=THREE.MathUtils.clamp(panY + dy*(camera.top-camera.bottom)/props.height,-13,13);
      positionCamera();
      refresh();
    },
    reset() {yaw=0;zoom=1;panX=0;panY=0;positionCamera();refresh();},
    highlight(destination: TownDestination | null) {
      if (hovered===destination)return;
      hovered=destination;
      placeRing();
      refresh();
    },
    setInsets(top: number,bottom: number) {
      if (topInset===top && bottomInset===bottom) return;
      topInset=top;
      bottomInset=bottom;
      positionCamera();
      if (running) refresh();
    },
    setWork(construction: boolean, destination: TownDestination | null) {
      if (model.scaffold.visible===construction && preferred===destination) return;
      model.scaffold.visible=construction;
      renderer.shadowMap.needsUpdate=true;
      preferred=destination;
      placeRing();
      if (running) refresh();
    },
    pick(x: number,y: number) {
      pointer.set(x/props.width*2-1,1-y/props.height*2);raycaster.setFromCamera(pointer,camera);
      for(const hit of raycaster.intersectObjects(pickTargets, true)) {
        let object: THREE.Object3D | null=hit.object;
        while(object){if(object.userData.destination)return object.userData.destination as TownDestination;object=object.parent;}
      }
      return null;
    },
    dispose() {if(disposed)return;running=false;animating=false;cancelAnimationFrame(frame);disposed=true;releaseTownModel(model,wide,props.dark,!!props.dashboard);sun.shadow.dispose();renderer.dispose();},
  };
}
export type TownEngine = ReturnType<typeof createTownEngine>;
