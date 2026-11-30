import * as THREE from 'three';
import { createPropertyModel } from './propertyModel';
import { districtAppearanceKey, type PropertyLot } from '../../data/propertyDistrict';
import { renderSceneFrame } from '../../lib/graphics';
import { ambientActive, ambientFrameMs, type GraphicsQuality } from '../../data/sceneMotion';

export interface PropertyMarker { id: string; x: number; y: number }
export interface PropertySceneProps {
  width: number; height: number; dark: boolean; active: boolean; lots: PropertyLot[];
  preview?: boolean;
  motionEnabled?: boolean;
  /** Ambient-life budget (data/sceneMotion.ts); motionEnabled=false forces 'low'. */
  graphics?: GraphicsQuality;
  selectedId?: string | null; onDeselect?: () => void;
  topInset?: number; bottomInset?: number; locked?: boolean;
  onMarkers: (markers: PropertyMarker[]) => void; onSelect: (id: string) => void; onFailure: () => void;
}
export type DistrictSceneProps<Item extends { id: string }> = Omit<PropertySceneProps, 'lots'> & { lots: Item[] };
export type DistrictModel = ReturnType<typeof createPropertyModel> & { animate?: (seconds:number)=>void };
export interface PropertySceneHandle { zoom: (amount: number) => void; pan: (dx: number, dy: number) => void; turn: (amount: number) => void; reset: () => void; highlight: (id: string | null) => void }
export function createPropertyEngine(renderer: THREE.WebGLRenderer, props: PropertySceneProps, present = () => {}) {
  return createDistrictEngine(renderer, props, createPropertyModel, districtAppearanceKey, present);
}
export function createDistrictEngine<Item extends { id: string }>(renderer: THREE.WebGLRenderer, props: DistrictSceneProps<Item>, makeModel: (lots: Item[], wide: boolean, dark: boolean, preview?: boolean) => DistrictModel, appearanceKey: (lots: Item[]) => string, present = () => {}) {
  const wide = props.preview ? props.width / Math.max(1, props.height) > 1.25 : props.width > 800;
  let model = makeModel(props.lots, wide, props.dark, props.preview), signature = appearanceKey(props.lots);
  let lotIds = props.lots.map(lot => lot.id).join('|');
  const scene = new THREE.Scene(); scene.background = new THREE.Color(props.dark ? '#385950' : '#91AF8B'); scene.add(model.root);
  scene.add(new THREE.HemisphereLight(props.dark ? '#A0C8D6' : '#EDF6F2', '#59715B', props.dark ? 1.7 : 2));
  const sun = new THREE.DirectionalLight(props.dark ? '#B4CBDD' : '#FFE3B3', props.dark ? 1.5 : 2.8);
  // A 1024² soft shadow map is the single most expensive pass on a budget GPU; only 'high' pays for it.
  const shadowSize = props.graphics === 'high' ? 1024 : 512;
  sun.position.set(-15, 30, 18); sun.castShadow = true; sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 55, bottom: -55, near: 1, far: 150 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .04; scene.add(sun);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = props.dark ? 1.05 : 1;
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, .1, 600), raycaster = new THREE.Raycaster();
  let yaw = .18, zoom = props.preview ? 1 : .9, panX = 0, panY = 0, disposed = false, active = false, selected: string | null = null, previousMarkers = '';
  let boundsKey = '';
  let animationFrame: number | null = null, lastAnimation = 0, wokeAt = 0;
  const quality: GraphicsQuality = props.motionEnabled === false ? 'low' : props.graphics ?? 'balanced';
  const frameMs = ambientFrameMs(quality);
  const center = new THREE.Vector3(), extent = new THREE.Vector3();
  function frameCamera() {
    const topInset = Math.min(props.topInset ?? 0, props.height * .45);
    const labelSpace = props.preview ? 0 : Math.min(props.bottomInset ?? 58, props.height * .25), contentHeight = Math.max(1, props.height - labelSpace - topInset);
    const aspect = props.width / contentHeight;
    camera.position.set(Math.sin(yaw) * 114, 100, Math.cos(yaw) * 114); camera.lookAt(0, 1, 0); camera.updateMatrixWorld(true);
    // Panning and zooming reuse bounds; only a new model or viewing angle needs a geometry walk.
    if (boundsKey !== `${signature}:${yaw}`) {
      const projected = new THREE.Box3();
      model.root.updateMatrixWorld(true);
      for (const building of model.buildings.values()) {
        const box = new THREE.Box3().setFromObject(building);
        for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z + .8]) {
          projected.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse));
        }
      }
      if (projected.isEmpty()) { projected.min.set(-10, -10, 0); projected.max.set(10, 10, 0); }
      projected.getCenter(center); projected.getSize(extent); boundsKey = `${signature}:${yaw}`;
    }
    const half = Math.max(extent.y / 2 + 1, (extent.x / 2 + 1.3) / aspect) / zoom;
    camera.left = center.x + panX - half * aspect; camera.right = center.x + panX + half * aspect;
    camera.top = center.y + panY + half + 2 * half * topInset / contentHeight; camera.bottom = center.y + panY - half - 2 * half * labelSpace / contentHeight; camera.updateProjectionMatrix();
  }
  function draw() {
    if (disposed) return;
    if (quality !== 'low') model.animate?.(Date.now()/1000);
    if (!renderSceneFrame(renderer, scene, camera, present)) { active = false; stopAnimation(); props.onFailure(); return; }
    const markers = [...model.anchors].map(([id, anchor]) => {
      const point = anchor.clone().project(camera);
      return { id, x: (point.x + 1) * props.width / 2, y: (1 - point.y) * props.height / 2 };
    });
    const nextMarkers = JSON.stringify(markers);
    if (nextMarkers !== previousMarkers) { previousMarkers = nextMarkers; props.onMarkers(markers); }
  }
  function scheduleAnimation() {
    if (!active || disposed || !model.animate || frameMs === null || animationFrame !== null || typeof requestAnimationFrame !== 'function') return;
    if (!ambientActive(quality, wokeAt, Date.now())) return;
    animationFrame=requestAnimationFrame(time=>{
      animationFrame=null;
      if (!active || disposed || !model.animate) return;
      if (time-lastAnimation>=frameMs) {lastAnimation=time;draw();}
      scheduleAnimation();
    });
  }
  /** Ambient life runs for a short window after the scene opens or is touched. */
  function wake() { wokeAt = Date.now(); scheduleAnimation(); }
  function stopAnimation(){if(animationFrame!==null){cancelAnimationFrame(animationFrame);animationFrame=null;}}
  function highlight(id: string | null, force = false) {
    if (!force && selected === id) return;
    selected = id; const building = id ? model.buildings.get(id) : null;
    model.ring.visible = !!building;
    if (building) model.ring.position.set(building.position.x, .4, building.position.z);
    draw();
  }
  frameCamera();
  return {
    draw, wake, start() { active = true; draw(); wake(); }, stop() { active = false; stopAnimation(); },
    // Static lighting and on-demand rendering keep the district idle between interactions.
    setLots(lots: Item[]) {
      const next = appearanceKey(lots); if (next === signature || disposed) return;
      const nextIds = lots.map(lot => lot.id).join('|');
      if (lotIds !== nextIds) { panX = panY = 0; zoom = props.preview ? 1 : .9; }
      lotIds = nextIds;
      signature = next; scene.remove(model.root); model.dispose(); model = makeModel(lots, wide, props.dark, props.preview); scene.add(model.root);
      renderer.shadowMap.needsUpdate = true; frameCamera();
      if (active) highlight(selected, true);
      if (active) wake();
    },
    turn(amount: number) { if (disposed) return; yaw = THREE.MathUtils.clamp(yaw + amount, -.2, .65); frameCamera(); draw(); wake(); },
    pan(dx: number, dy: number) {
      if (disposed || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
      panX = THREE.MathUtils.clamp(panX - dx * (camera.right - camera.left) / props.width, -25, 25);
      panY = THREE.MathUtils.clamp(panY + dy * (camera.top - camera.bottom) / props.height, -25, 25);
      frameCamera(); draw(); wake();
    },
    zoom(amount: number) { if (disposed || !Number.isFinite(amount)) return; zoom = THREE.MathUtils.clamp(zoom + amount, .65, 3.5); frameCamera(); draw(); wake(); },
    reset() { if (disposed) return; yaw = .18; panX = panY = 0; zoom = props.preview ? 1 : .9; frameCamera(); draw(); }, highlight,
    pick(x: number, y: number) {
      if (disposed) return null;
      raycaster.setFromCamera(new THREE.Vector2(x / props.width * 2 - 1, 1 - y / props.height * 2), camera);
      for (const hit of raycaster.intersectObjects([...model.buildings.values()], true)) {
        let object: THREE.Object3D | null = hit.object;
        while (object) { const id = object.userData.sceneItemId ?? object.userData.propertyId; if (id) return id as string; object = object.parent; }
      }
      return null;
    },
    dispose() { if (disposed) return; disposed = true; active = false; stopAnimation(); model.dispose(); sun.shadow.dispose(); renderer.dispose(); },
  };
}
export type PropertyEngine = ReturnType<typeof createPropertyEngine>;
export type DistrictEngine<Item extends { id: string }> = ReturnType<typeof createDistrictEngine<Item>>;
