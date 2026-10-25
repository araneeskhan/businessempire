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
  const running = useTownLifecycle(engine);
  useImperativeHandle(ref,()=>({zoom:amount=>engine.current?.zoom(amount),turn:amount=>engine.current?.turn(amount),reset:()=>engine.current?.reset(),highlight:destination=>engine.current?.highlight(destination)}),[]);
  useEffect(()=>{
    const element=canvas.current;if(!element||props.width<1||props.height<1)return;
    let renderer: THREE.WebGLRenderer | undefined;
    try {
      renderer=new THREE.WebGLRenderer({canvas:element,antialias:true,alpha:false,powerPreference:'low-power'});
      ownedRenderer.current=renderer;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.setSize(props.width,props.height,false);
      engine.current=createTownEngine(renderer,{...callbacks.current,onMarkers:value=>callbacks.current.onMarkers(value)},ready);if(running.current&&!document.hidden)engine.current.start();
    }catch{renderer?.dispose();callbacks.current.onFailure();ready();return;}
    let down:{x:number;y:number;lastX:number}|null=null;
    const start=(event:PointerEvent)=>{down={x:event.clientX,y:event.clientY,lastX:event.clientX};element.setPointerCapture(event.pointerId);};
    const move=(event:PointerEvent)=>{
      if(down){engine.current?.turn((event.clientX-down.lastX)*.004);down.lastX=event.clientX;}
      else {const rect=element.getBoundingClientRect();const target=engine.current?.pick(event.clientX-rect.left,event.clientY-rect.top);engine.current?.highlight(target??null);element.style.cursor=target?'pointer':'grab';}
    };
    const end=(event:PointerEvent)=>{
      if(down&&Math.hypot(event.clientX-down.x,event.clientY-down.y)<8){const rect=element.getBoundingClientRect();const destination=engine.current?.pick(event.clientX-rect.left,event.clientY-rect.top);if(destination)callbacks.current.onSelect(destination);}
      down=null;
    };
    const cancel=()=>{down=null;};
    const wheel=(event:WheelEvent)=>{event.preventDefault();engine.current?.zoom(event.deltaY>0?-.08:.08);};
    const visibility=()=>{if(document.hidden||!running.current)engine.current?.stop();else engine.current?.start();};
    const lost=(event:Event)=>{event.preventDefault();engine.current?.stop();callbacks.current.onFailure();};
    element.addEventListener('pointerdown',start);element.addEventListener('pointermove',move);element.addEventListener('pointerup',end);
    element.addEventListener('pointercancel',cancel);element.addEventListener('wheel',wheel,{passive:false});element.addEventListener('webglcontextlost',lost);
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      element.removeEventListener('pointerdown',start);element.removeEventListener('pointermove',move);element.removeEventListener('pointerup',end);
      element.removeEventListener('pointercancel',cancel);element.removeEventListener('wheel',wheel);element.removeEventListener('webglcontextlost',lost);document.removeEventListener('visibilitychange',visibility);
      engine.current?.dispose();engine.current=null;
    };
  },[props.width,props.height,props.topInset,props.district,props.dark,props.reduced,ready,running]);
  return React.createElement('canvas',{ref:canvas,'data-testid':'town-3d-canvas','aria-hidden':true,
    style:{position:'absolute',inset:0,width:'100%',height:'100%',display:'block',touchAction:'none',cursor:'grab'}});
});
