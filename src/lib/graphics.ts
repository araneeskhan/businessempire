import * as THREE from 'three';
import { captureException } from './sentry';

const prepared = new WeakSet<object>();

/** Expo GL has no browser colour-conversion or premultiplication stage for raw data. */
export function prepareNativeGL(gl: any) {
  if (prepared.has(gl)) return;
  const pixelStorei = gl.pixelStorei.bind(gl);
  gl.pixelStorei = (parameter: number, value: number | boolean) => {
    if (parameter === 0x9241 && (value === false || value === 0)) return;
    if (parameter === 0x9243 && value === 0) return;
    pixelStorei(parameter, value);
  };
  prepared.add(gl);
}

export function createNativeRenderer(gl: any) {
  prepareNativeGL(gl);
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
  if (!(width > 0 && height > 0)) throw new Error('Native graphics buffer has no size');
  const canvas: any = { width, height, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl };
  gl.canvas = canvas;
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false });
  renderer.setSize(width, height, false);
  return renderer;
}

export function reportGraphicsFailure(error: unknown, stage: string) {
  console.warn(`[Graphics] ${stage}:`, error);
  captureException(error instanceof Error ? error : new Error(String(error)), { stage });
}

/** A shadow framebuffer failure should not make the entire district unusable. */
export function renderSceneFrame(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, present: () => void) {
  try { renderer.render(scene, camera); }
  catch (error) {
    if (!renderer.shadowMap.enabled) { reportGraphicsFailure(error, 'scene-render'); return false; }
    try {
      renderer.shadowMap.enabled = false;
      renderer.setRenderTarget(null);
      renderer.resetState();
      renderer.render(scene, camera);
    } catch (retryError) {
      reportGraphicsFailure(retryError, 'scene-render-without-shadows');
      return false;
    }
    reportGraphicsFailure(error, 'scene-shadow-fallback');
  }
  try { present(); return true; }
  catch (error) { reportGraphicsFailure(error, 'scene-present'); return false; }
}
