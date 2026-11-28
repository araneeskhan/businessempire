import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { createPropertyEngine, type DistrictEngine, type DistrictSceneProps, type PropertySceneHandle } from './propertyEngine';
import type { PropertyLot } from '../../data/propertyDistrict';
import { usePropertyLifecycle } from './usePropertyLifecycle';
import {useTransitionReady} from '../ui3d/ScreenTransition';

export function createDistrictScene<Item extends { id: string }>(makeEngine: (renderer: THREE.WebGLRenderer, props: DistrictSceneProps<Item>, present?: () => void) => DistrictEngine<Item>) {
return forwardRef<PropertySceneHandle, DistrictSceneProps<Item>>(function DistrictScene(props, ref) {
  const ready=useTransitionReady();
  const canvas = useRef<HTMLCanvasElement>(null), engine = useRef<DistrictEngine<Item> | null>(null), callbacks = useRef(props);
  const ownedRenderer=useRef<THREE.WebGLRenderer|null>(null);
  // Keep the context across same-canvas resizes, release it when the canvas leaves the tree.
  useEffect(()=>()=>{const renderer=ownedRenderer.current;queueMicrotask(()=>{if(renderer&&ownedRenderer.current===renderer){ownedRenderer.current=null;renderer.forceContextLoss();}});},[]);
  callbacks.current = props;
  const running = usePropertyLifecycle(engine, props.active);
  useImperativeHandle(ref, () => ({ zoom: amount => engine.current?.zoom(amount), pan: (dx,dy) => engine.current?.pan(dx,dy), turn: amount => engine.current?.turn(amount),
    reset: () => engine.current?.reset(), highlight: id => engine.current?.highlight(id) }), []);
  useEffect(() => engine.current?.setLots(props.lots), [props.lots]);
  useEffect(() => engine.current?.highlight(props.selectedId ?? null), [props.selectedId]);
  useEffect(() => {
    const element = canvas.current; if (!element || props.width < 1 || props.height < 1) return;
    let renderer: THREE.WebGLRenderer | undefined;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: element, antialias: true, alpha: false, powerPreference: 'low-power' });
      ownedRenderer.current=renderer;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); renderer.setSize(props.width, props.height, false);
      engine.current = makeEngine(renderer, { ...callbacks.current, onFailure: () => {callbacks.current.onFailure();ready();}, onMarkers: value => callbacks.current.onMarkers(value) },ready);
      if (running.current && !document.hidden) engine.current.start();
      if (callbacks.current.selectedId) engine.current.highlight(callbacks.current.selectedId);
    } catch { renderer?.dispose(); callbacks.current.onFailure();ready(); return; }
    const pointers = new Map<number, { x: number; y: number }>();
    let down: { x: number; y: number; lastX: number; lastY: number; pointer: number; moved: boolean } | null = null;
    const start = (event: PointerEvent) => {
      if (event.button !== 0) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) down = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, pointer: event.pointerId, moved: false };
      else if (down) down.moved = true;
      element.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (pointers.has(event.pointerId)) {
        const previous = [...pointers.values()];
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const next = [...pointers.values()];
        if (!callbacks.current.locked && next.length === 2) {
          const distance = (points: { x:number; y:number }[]) => Math.hypot(points[0].x-points[1].x, points[0].y-points[1].y);
          engine.current?.zoom((distance(next)-distance(previous))*.008);
          engine.current?.pan((next[0].x+next[1].x-previous[0].x-previous[1].x)/2,(next[0].y+next[1].y-previous[0].y-previous[1].y)/2);
        } else if (down && down.pointer === event.pointerId) {
          if (Math.hypot(event.clientX-down.x,event.clientY-down.y)>6) down.moved = true;
          if (!callbacks.current.locked && down.moved) engine.current?.pan(event.clientX-down.lastX,event.clientY-down.lastY);
        }
        if (down) { down.lastX=event.clientX; down.lastY=event.clientY; }
      }
      else if (!down) { const box = element.getBoundingClientRect(); const id = engine.current?.pick(event.clientX - box.left, event.clientY - box.top); engine.current?.highlight(id ?? callbacks.current.selectedId ?? null); element.style.cursor = id ? 'pointer' : callbacks.current.locked ? 'default' : 'grab'; }
    };
    const end = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (down?.pointer === event.pointerId && !down.moved && pointers.size === 0) { const box = element.getBoundingClientRect(); const id = engine.current?.pick(event.clientX - box.left, event.clientY - box.top); if (id) callbacks.current.onSelect(id); else callbacks.current.onDeselect?.(); }
      if (!pointers.size) down = null;
      else { const [pointer, point]=[...pointers.entries()][0]; down={...point,x:point.x,y:point.y,lastX:point.x,lastY:point.y,pointer,moved:true}; }
    };
    const cancel = () => { down = null; pointers.clear(); };
    const wheel = (event: WheelEvent) => { if (callbacks.current.locked) return; event.preventDefault(); engine.current?.zoom(event.deltaY > 0 ? -.08 : .08); };
    const lost = (event: Event) => { event.preventDefault(); engine.current?.stop(); callbacks.current.onFailure(); };
    const visibility = () => { if (document.hidden) engine.current?.stop(); else if (running.current) engine.current?.start(); };
    element.addEventListener('pointerdown', start); element.addEventListener('pointermove', move); element.addEventListener('pointerup', end);
    element.addEventListener('pointercancel', cancel); element.addEventListener('wheel', wheel, { passive: false }); element.addEventListener('webglcontextlost', lost);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      element.removeEventListener('pointerdown', start); element.removeEventListener('pointermove', move); element.removeEventListener('pointerup', end);
      element.removeEventListener('pointercancel', cancel); element.removeEventListener('wheel', wheel); element.removeEventListener('webglcontextlost', lost);
      document.removeEventListener('visibilitychange', visibility); engine.current?.dispose(); engine.current = null;
    };
  }, [props.width, props.height, props.dark, props.preview, props.topInset, props.bottomInset, props.motionEnabled, props.graphics,ready,running]);
  return React.createElement('canvas', { ref: canvas, 'data-testid': 'property-3d-canvas', 'aria-hidden': true,
    style: { position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%', touchAction: props.locked ? 'pan-y' : 'none', cursor: props.locked ? 'default' : 'grab' } });
});
}
export const PropertyScene = createDistrictScene<PropertyLot>(createPropertyEngine);
