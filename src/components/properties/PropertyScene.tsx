import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import { createPropertyEngine, type DistrictEngine, type DistrictSceneProps, type PropertySceneHandle } from './propertyEngine';
import type { PropertyLot } from '../../data/propertyDistrict';
import { usePropertyLifecycle } from './usePropertyLifecycle';
import {useTransitionReady} from '../ui3d/ScreenTransition';
import { createNativeRenderer, reportGraphicsFailure } from '../../lib/graphics';

let GLView: any;
try { GLView = require('expo-gl').GLView; } catch { /* List view remains available on older native binaries. */ }
export function createDistrictScene<Item extends { id: string }>(makeEngine: (renderer: THREE.WebGLRenderer, props: DistrictSceneProps<Item>, present?: () => void) => DistrictEngine<Item>) {
return forwardRef<PropertySceneHandle, DistrictSceneProps<Item>>(function DistrictScene(props, ref) {
  const ready=useTransitionReady();
  const engine = useRef<DistrictEngine<Item> | null>(null), callbacks = useRef(props), mounted = useRef(true);
  const gestureState = useRef({ x: 0, y: 0, distance: 0, multi: false, moved: false });
  callbacks.current = props;
  const running = usePropertyLifecycle(engine, props.active);
  useImperativeHandle(ref, () => ({ zoom: amount => engine.current?.zoom(amount), pan: (dx,dy) => engine.current?.pan(dx,dy), turn: amount => engine.current?.turn(amount),
    reset: () => engine.current?.reset(), highlight: id => engine.current?.highlight(id) }), []);
  useEffect(() => engine.current?.setLots(props.lots), [props.lots]);
  useEffect(() => engine.current?.highlight(props.selectedId ?? null), [props.selectedId]);
  useEffect(() => { mounted.current = true; if (!GLView){callbacks.current.onFailure();ready();} return () => { mounted.current = false; engine.current?.dispose(); engine.current = null; }; }, [ready]);
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => !callbacks.current.locked, onMoveShouldSetPanResponder: () => !callbacks.current.locked,
    onPanResponderGrant: () => { gestureState.current = { x: 0, y: 0, distance: 0, multi: false, moved: false }; },
    onPanResponderMove: (event, gesture) => {
      const state = gestureState.current, touches = event.nativeEvent.touches;
      if (Math.hypot(gesture.dx,gesture.dy)>6) state.moved = true;
      if (touches.length > 1) {
        const distance = Math.hypot(touches[0].pageX-touches[1].pageX,touches[0].pageY-touches[1].pageY);
        if (state.distance && !callbacks.current.locked) engine.current?.zoom((distance-state.distance)*.008);
        state.distance = distance; state.multi = true;
      } else {
        if (!callbacks.current.locked && !state.distance) engine.current?.pan(gesture.dx-state.x,gesture.dy-state.y);
        state.distance = 0;
      }
      state.x = gesture.dx; state.y = gesture.dy;
    },
    onPanResponderRelease: (event, gesture) => { if (!gestureState.current.multi && !gestureState.current.moved && Math.hypot(gesture.dx, gesture.dy) < 8) { const id = engine.current?.pick(event.nativeEvent.locationX, event.nativeEvent.locationY); if (id) callbacks.current.onSelect(id); else callbacks.current.onDeselect?.(); } },
  })).current;
  if (!GLView) return null;
  const Container = props.locked ? Pressable : View;
  return <Container style={StyleSheet.absoluteFill} {...(props.locked ? { onPress: (event: any) => {
    const id = engine.current?.pick(event.nativeEvent.locationX, event.nativeEvent.locationY); if (id) callbacks.current.onSelect(id);
  }, accessible: false } : pan.panHandlers)}><GLView key={`${props.width}:${props.height}:${props.dark}:${props.preview}:${props.topInset}:${props.bottomInset}:${props.motionEnabled}:${props.graphics ?? ''}`} style={StyleSheet.absoluteFill}
    onContextCreate={(gl: any) => {
      if (!mounted.current || callbacks.current.width !== props.width || callbacks.current.height !== props.height || callbacks.current.dark !== props.dark || callbacks.current.preview !== props.preview || callbacks.current.topInset !== props.topInset || callbacks.current.bottomInset !== props.bottomInset || callbacks.current.motionEnabled !== props.motionEnabled || callbacks.current.graphics !== props.graphics) return;
      engine.current?.dispose(); let renderer: THREE.WebGLRenderer | undefined;
      try {
        renderer = createNativeRenderer(gl);
        engine.current = makeEngine(renderer, { ...callbacks.current, onFailure: () => {callbacks.current.onFailure();ready();}, onMarkers: value => callbacks.current.onMarkers(value) }, () => {gl.endFrameEXP();ready();});
        if (running.current) engine.current.start();
        if (callbacks.current.selectedId) engine.current.highlight(callbacks.current.selectedId);
      } catch (error) { reportGraphicsFailure(error,'district-native-init');try{renderer?.dispose();}catch{/* Context may already be lost. */}if (mounted.current){callbacks.current.onFailure();ready();} }
    }} /></Container>;
});
}
export const PropertyScene = createDistrictScene<PropertyLot>(createPropertyEngine);
