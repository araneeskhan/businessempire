import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import { createTownEngine, type TownEngine, type TownSceneHandle, type TownSceneProps } from './townEngine';
import { useTownLifecycle } from './useTownLifecycle';
import {useTransitionReady} from '../ui3d/ScreenTransition';
import { createNativeRenderer, reportGraphicsFailure } from '../../lib/graphics';

let GLView: any;
try { GLView=require('expo-gl').GLView; } catch { /* Older native binaries retain the accessible destination menu. */ }

export const TownScene=forwardRef<TownSceneHandle,TownSceneProps>(function TownScene(props,ref){
  const ready=useTransitionReady();
  const engine=useRef<TownEngine|null>(null),callbacks=useRef(props);callbacks.current=props;
  const previousX=useRef(0);
  const mounted=useRef(true);
  const running = useTownLifecycle(engine);
  useImperativeHandle(ref,()=>({zoom:amount=>engine.current?.zoom(amount),turn:amount=>engine.current?.turn(amount),reset:()=>engine.current?.reset(),highlight:destination=>engine.current?.highlight(destination)}),[]);
  useEffect(()=>{mounted.current=true;if(!GLView){callbacks.current.onFailure();ready();}return()=>{mounted.current=false;engine.current?.dispose();engine.current=null;};},[ready]);
  const pan=useRef(PanResponder.create({
    onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,
    onPanResponderGrant:()=>{previousX.current=0;},
    onPanResponderMove:(_,gesture)=>{engine.current?.turn((gesture.dx-previousX.current)*.004);previousX.current=gesture.dx;},
    onPanResponderRelease:(event,gesture)=>{if(Math.hypot(gesture.dx,gesture.dy)<8){const destination=engine.current?.pick(event.nativeEvent.locationX,event.nativeEvent.locationY);if(destination)callbacks.current.onSelect(destination);}},
  })).current;
  if(!GLView)return null;
  return <View style={StyleSheet.absoluteFill} {...pan.panHandlers}><GLView key={`${props.width}:${props.height}:${props.topInset}:${props.district}:${props.dark}:${props.reduced}`} style={StyleSheet.absoluteFill}
    onContextCreate={(gl:any)=>{
      if(!mounted.current||callbacks.current.width!==props.width||callbacks.current.height!==props.height||callbacks.current.topInset!==props.topInset||callbacks.current.district!==props.district||callbacks.current.dark!==props.dark)return;
      engine.current?.dispose();
      let renderer:THREE.WebGLRenderer|undefined;
      try {
        renderer=createNativeRenderer(gl);
        engine.current=createTownEngine(renderer,{...callbacks.current,onMarkers:value=>callbacks.current.onMarkers(value)},()=>{gl.endFrameEXP();ready();});if(running.current)engine.current.start();
      }catch(error){reportGraphicsFailure(error,'town-native-init');try{renderer?.dispose();}catch{/* Context may already be lost. */}if(mounted.current){callbacks.current.onFailure();ready();}}
    }} /></View>;
});
