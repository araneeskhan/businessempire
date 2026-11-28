import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { PanResponder, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import * as THREE from 'three';
import { createTownEngine, type TownEngine, type TownSceneHandle, type TownSceneProps } from './townEngine';
import { useTownLifecycle } from './useTownLifecycle';
import {useTransitionReady} from '../ui3d/ScreenTransition';
import { createNativeRenderer, reportGraphicsFailure } from '../../lib/graphics';

let GLView: any;
try { GLView=require('expo-gl').GLView; } catch { /* Older native binaries retain the accessible destination menu. */ }

function touchFrame(event: GestureResponderEvent) {
  const touches = event.nativeEvent.touches;
  if (!touches.length) return null;
  const count = Math.min(touches.length, 2);
  const first = touches[0], last = touches[count - 1];
  return {
    count,
    x: (first.pageX + last.pageX) / 2,
    y: (first.pageY + last.pageY) / 2,
    distance: Math.hypot(first.pageX - last.pageX, first.pageY - last.pageY),
  };
}

export const TownScene=forwardRef<TownSceneHandle,TownSceneProps>(function TownScene(props,ref){
  const ready=useTransitionReady();
  const engine=useRef<TownEngine|null>(null),callbacks=useRef(props);callbacks.current=props;
  const previousX=useRef(0), previousTouch=useRef<ReturnType<typeof touchFrame>>(null), dragged=useRef(false);
  const mounted=useRef(true);
  const running = useTownLifecycle(engine, props.active !== false);
  const insetKey = props.dashboard ? 'dashboard' : `${props.topInset}:${props.bottomInset}`;
  const layoutKey = `${props.width}:${props.height}:${insetKey}:${props.district}:${props.dark}:${props.reduced}:${props.graphics ?? ''}`;
  const currentLayout = useRef(layoutKey);
  currentLayout.current = layoutKey;
  useEffect(() => {
    if (props.dashboard) engine.current?.setInsets(props.topInset ?? 0, props.bottomInset ?? 0);
  }, [props.dashboard, props.topInset, props.bottomInset]);
  useEffect(() => {
    if (props.dashboard) engine.current?.setWork(!!props.construction, props.preferred ?? null);
  }, [props.dashboard, props.construction, props.preferred]);
  useImperativeHandle(ref,()=>({zoom:amount=>engine.current?.zoom(amount),turn:amount=>engine.current?.turn(amount),pan:(dx,dy)=>engine.current?.pan(dx,dy),reset:()=>engine.current?.reset(),highlight:destination=>engine.current?.highlight(destination)}),[]);
  useEffect(()=>{mounted.current=true;if(!GLView){callbacks.current.onFailure();ready();}return()=>{mounted.current=false;engine.current?.dispose();engine.current=null;};},[ready]);
  const pan=useRef(PanResponder.create({
    onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,
    onPanResponderGrant:event=>{
      engine.current?.wake();
      previousX.current=0;
      previousTouch.current=touchFrame(event);
      dragged.current=(previousTouch.current?.count ?? 0)>1;
    },
    onPanResponderMove:(event,gesture)=>{
      if(!callbacks.current.dashboard){
        engine.current?.turn((gesture.dx-previousX.current)*.004);
        previousX.current=gesture.dx;
        return;
      }
      const next=touchFrame(event), last=previousTouch.current;
      if(!next || !last || next.count!==last.count){
        previousTouch.current=next;
        if(next && next.count>1) dragged.current=true;
        return;
      }
      if(!dragged.current && Math.hypot(next.x-last.x,next.y-last.y)<5) return;
      dragged.current=true;
      previousTouch.current=next;
      if(next.count>1) engine.current?.zoom((next.distance-last.distance)*.008);
      engine.current?.pan(next.x-last.x,next.y-last.y);
    },
    onPanResponderRelease:(event,gesture)=>{
      if(!dragged.current && Math.hypot(gesture.dx,gesture.dy)<8){
        const destination=engine.current?.pick(event.nativeEvent.locationX,event.nativeEvent.locationY);
        if(destination)callbacks.current.onSelect(destination);
      }
      previousTouch.current=null;
    },
  })).current;
  if(!GLView)return null;
  return <View style={StyleSheet.absoluteFill} {...pan.panHandlers}><GLView key={layoutKey} style={StyleSheet.absoluteFill}
    onContextCreate={(gl:any)=>{
      if(!mounted.current||currentLayout.current!==layoutKey)return;
      engine.current?.dispose();
      let renderer:THREE.WebGLRenderer|undefined;
      try {
        renderer=createNativeRenderer(gl);
        engine.current=createTownEngine(renderer,{...callbacks.current,onMarkers:value=>callbacks.current.onMarkers(value)},()=>{gl.endFrameEXP();ready();});if(running.current)engine.current.start();
      }catch(error){reportGraphicsFailure(error,'town-native-init');try{renderer?.dispose();}catch{/* Context may already be lost. */}if(mounted.current){callbacks.current.onFailure();ready();}}
    }} /></View>;
});
