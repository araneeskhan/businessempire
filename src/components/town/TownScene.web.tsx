import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { createTownEngine, type TownEngine, type TownSceneHandle, type TownSceneProps } from './townEngine';
import { useTownLifecycle } from './useTownLifecycle';
import {useTransitionReady} from '../ui3d/ScreenTransition';

export const TownScene = forwardRef<TownSceneHandle,TownSceneProps>(function TownScene(props,ref) {
  const ready=useTransitionReady();
  const canvas=useRef<HTMLCanvasElement>(null),engine=useRef<TownEngine|null>(null);
  const ownedRenderer=useRef<THREE.WebGLRenderer|null>(null);
  // dispose() frees Three resources, but an unmounted canvas still occupies a browser GL slot.
  useEffect(()=>()=>{const renderer=ownedRenderer.current;queueMicrotask(()=>{if(renderer&&ownedRenderer.current===renderer){ownedRenderer.current=null;renderer.forceContextLoss();}});},[]);
  const callbacks=useRef(props);callbacks.current=props;
  const running = useTownLifecycle(engine, props.active !== false);
  const sceneTop = props.dashboard ? undefined : props.topInset;
  const sceneBottom = props.dashboard ? undefined : props.bottomInset;
  useEffect(() => {
    if (props.dashboard) engine.current?.setInsets(props.topInset ?? 0, props.bottomInset ?? 0);
  }, [props.dashboard, props.topInset, props.bottomInset]);
  useEffect(() => {
    if (props.dashboard) engine.current?.setWork(!!props.construction, props.preferred ?? null);
  }, [props.dashboard, props.construction, props.preferred]);
  useImperativeHandle(ref,()=>({zoom:amount=>engine.current?.zoom(amount),turn:amount=>engine.current?.turn(amount),pan:(dx,dy)=>engine.current?.pan(dx,dy),reset:()=>engine.current?.reset(),highlight:destination=>engine.current?.highlight(destination)}),[]);
  useEffect(()=>{
    const element=canvas.current;if(!element||props.width<1||props.height<1)return;
    let renderer: THREE.WebGLRenderer | undefined;
    try {
      renderer=new THREE.WebGLRenderer({canvas:element,antialias:true,alpha:false,powerPreference:'low-power'});
      ownedRenderer.current=renderer;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.setSize(props.width,props.height,false);
      engine.current=createTownEngine(renderer,{...callbacks.current,onMarkers:value=>callbacks.current.onMarkers(value)},ready);if(running.current&&!document.hidden)engine.current.start();
    }catch{renderer?.dispose();callbacks.current.onFailure();ready();return;}
    const pointers = new Map<number, { x: number; y: number }>();
    let dragged = false;
    const pinch = () => {
      const [a, b] = pointers.values();
      return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const start = (event: PointerEvent) => {
      if (event.button !== 0) return;
      engine.current?.wake();
      dragged = pointers.size > 0;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      element.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (previous) {
        const dx = event.clientX - previous.x, dy = event.clientY - previous.y;
        if (!dragged && Math.hypot(dx, dy) < 5) return;
        dragged = true;
        const before = pinch();
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (callbacks.current.dashboard) {
          if (before) engine.current?.zoom((pinch() - before) * .008);
          engine.current?.pan(dx / pointers.size, dy / pointers.size);
        } else {
          engine.current?.turn(dx * .004);
        }
      } else if (!pointers.size && event.pointerType === 'mouse') {
        const rect = element.getBoundingClientRect();
        const target = engine.current?.pick(event.clientX - rect.left, event.clientY - rect.top);
        engine.current?.highlight(target ?? null);
        element.style.cursor = target ? 'pointer' : 'grab';
      }
    };
    const end = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (previous && !dragged && Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 8) {
        const rect = element.getBoundingClientRect();
        const destination = engine.current?.pick(event.clientX - rect.left, event.clientY - rect.top);
        if (destination) callbacks.current.onSelect(destination);
      }
      pointers.delete(event.pointerId);
    };
    const cancel = (event: PointerEvent) => { pointers.delete(event.pointerId); };
    const leave = () => { engine.current?.highlight(null); };
    const wheel=(event:WheelEvent)=>{event.preventDefault();engine.current?.zoom(event.deltaY>0?-.08:.08);};
    const visibility=()=>{if(document.hidden||!running.current)engine.current?.stop();else engine.current?.start();};
    const lost=(event:Event)=>{event.preventDefault();engine.current?.stop();callbacks.current.onFailure();};
    element.addEventListener('pointerdown',start);element.addEventListener('pointermove',move);element.addEventListener('pointerup',end);
    element.addEventListener('pointercancel',cancel);element.addEventListener('pointerleave',leave);element.addEventListener('wheel',wheel,{passive:false});element.addEventListener('webglcontextlost',lost);
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      element.removeEventListener('pointerdown',start);element.removeEventListener('pointermove',move);element.removeEventListener('pointerup',end);
      element.removeEventListener('pointercancel',cancel);element.removeEventListener('pointerleave',leave);element.removeEventListener('wheel',wheel);element.removeEventListener('webglcontextlost',lost);document.removeEventListener('visibilitychange',visibility);
      engine.current?.dispose();engine.current=null;
    };
  },[props.width,props.height,props.dashboard,sceneTop,sceneBottom,props.district,props.dark,props.reduced,props.graphics,ready,running]);
  return React.createElement('canvas',{ref:canvas,'data-testid':'town-3d-canvas','aria-hidden':true,
    style:{position:'absolute',inset:0,width:'100%',height:'100%',display:'block',touchAction:'none',cursor:'grab'}});
});
