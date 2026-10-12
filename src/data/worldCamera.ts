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

/** Pixel scrolling pans; trackpad pinch / Ctrl-wheel and line-mode wheels zoom. */
export function cameraAtWheel(start: WorldCamera, point: MapPoint,
  wheel: { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean },
  viewport: MapViewport, limits: CameraLimits): WorldCamera {
  const unit = wheel.deltaMode === 1 ? 16 : wheel.deltaMode === 2 ? viewport.height : 1;
  if (wheel.ctrlKey || wheel.deltaMode === 1) {
    return cameraAtGesture(start, point, point,
      start.zoom * Math.exp(-clamp(wheel.deltaY * unit, -160, 160) * 0.002), viewport, limits);
  }
  return constrainCamera({ ...start,
    x: start.x + wheel.deltaX * unit / (WORLD_TILE * start.zoom),
    y: start.y + wheel.deltaY * unit / (WORLD_TILE * start.zoom),
  }, limits);
}

export function needsCameraRebase(rendered: WorldCamera, current: WorldCamera, viewport: MapViewport, padding: number): boolean {
  const transform = cameraTransform(rendered, current);
  const horizontal = ((viewport.width + padding * 2) * transform.scale - viewport.width) / 2 - Math.abs(transform.x);
  const vertical = ((viewport.height + padding * 2) * transform.scale - viewport.height) / 2 - Math.abs(transform.y);
  return Math.min(horizontal, vertical) < padding * 0.35;
}

export function frameCamera(points: readonly MapPoint[], viewport: MapViewport, limits: CameraLimits, fallback: WorldCamera): WorldCamera {
  const valid = points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!valid.length || viewport.width <= 0 || viewport.height <= 0) return constrainCamera(fallback, limits);
  const xs = valid.map(p => p.x), ys = valid.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  // Reserve room for building labels and the map's edge controls.
  const zoom = Math.min(Math.max(1, viewport.width - 144) / (WORLD_TILE * Math.max(2, maxX - minX)),
    Math.max(1, viewport.height - 200) / (WORLD_TILE * Math.max(2, maxY - minY)));
  return constrainCamera({ x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom }, limits);
}

export function minimapPoint(point: MapPoint, edge = 84): MapPoint {
  return { x: clamp(point.x / edge * WORLD_SIZE - 0.5, 0, WORLD_SIZE - 1),
    y: clamp(point.y / edge * WORLD_SIZE - 0.5, 0, WORLD_SIZE - 1) };
}

export function minimapViewport(camera: WorldCamera, viewport: MapViewport, edge = 84) {
  const halfWidth = viewport.width / (WORLD_TILE * camera.zoom * 2), halfHeight = viewport.height / (WORLD_TILE * camera.zoom * 2);
  const left = clamp(camera.x + 0.5 - halfWidth, 0, WORLD_SIZE), right = clamp(camera.x + 0.5 + halfWidth, 0, WORLD_SIZE);
  const top = clamp(camera.y + 0.5 - halfHeight, 0, WORLD_SIZE), bottom = clamp(camera.y + 0.5 + halfHeight, 0, WORLD_SIZE);
  return { x: left / WORLD_SIZE * edge, y: top / WORLD_SIZE * edge,
    width: (right - left) / WORLD_SIZE * edge, height: (bottom - top) / WORLD_SIZE * edge };
}
