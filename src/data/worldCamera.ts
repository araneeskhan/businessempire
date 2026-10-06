import { WORLD_SIZE, WORLD_TILE } from './world';

export interface WorldCamera { x: number; y: number; zoom: number; }
export interface MapPoint { x: number; y: number; }
export interface MapViewport { width: number; height: number; }
export interface CameraLimits { minimumZoom: number; maximumZoom: number; }

export const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));

export function constrainCamera(camera: WorldCamera, limits: CameraLimits): WorldCamera {
  return {
    x: clamp(Number.isFinite(camera.x) ? camera.x : 0, 0, WORLD_SIZE - 1),
    y: clamp(Number.isFinite(camera.y) ? camera.y : 0, 0, WORLD_SIZE - 1),
    zoom: clamp(Number.isFinite(camera.zoom) ? camera.zoom : limits.minimumZoom, limits.minimumZoom, limits.maximumZoom),
  };
}

/** Keep the same world point under a moving finger/pinch midpoint. */
export function cameraAtGesture(start: WorldCamera, anchor: MapPoint, point: MapPoint,
  zoom: number, viewport: MapViewport, limits: CameraLimits): WorldCamera {
  const nextZoom = clamp(zoom, limits.minimumZoom, limits.maximumZoom);
  const worldX = start.x + (anchor.x - viewport.width / 2) / (WORLD_TILE * start.zoom);
  const worldY = start.y + (anchor.y - viewport.height / 2) / (WORLD_TILE * start.zoom);
  return constrainCamera({
    x: worldX - (point.x - viewport.width / 2) / (WORLD_TILE * nextZoom),
    y: worldY - (point.y - viewport.height / 2) / (WORLD_TILE * nextZoom),
    zoom: nextZoom,
  }, limits);
}

/** Transform the cached drawing without rebuilding its SVG on every move. */
export function cameraTransform(rendered: WorldCamera, current: WorldCamera) {
  return {
    x: (rendered.x - current.x) * WORLD_TILE * current.zoom,
    y: (rendered.y - current.y) * WORLD_TILE * current.zoom,
    scale: current.zoom / rendered.zoom,
  };
}

export function needsCameraRebase(rendered: WorldCamera, current: WorldCamera, viewport: MapViewport, padding: number): boolean {
  const transform = cameraTransform(rendered, current);
  const horizontal = ((viewport.width + padding * 2) * transform.scale - viewport.width) / 2 - Math.abs(transform.x);
  const vertical = ((viewport.height + padding * 2) * transform.scale - viewport.height) / 2 - Math.abs(transform.y);
  return Math.min(horizontal, vertical) < padding * 0.35;
}
