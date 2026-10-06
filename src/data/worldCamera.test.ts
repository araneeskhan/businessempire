import { cameraAtGesture, cameraTransform, constrainCamera, needsCameraRebase } from './worldCamera';
import { WORLD_SIZE, WORLD_TILE, worldBounds } from './world';

const camera = { x: 48, y: 48, zoom: 1 };
const viewport = { width: 360, height: 640 };
const limits = { minimumZoom: 0.65, maximumZoom: 1.7 };
const center = { x: viewport.width / 2, y: viewport.height / 2 };

describe('world camera', () => {
  it('allows uninterrupted drags longer than the old 320-pixel limit', () => {
    const moved = cameraAtGesture(camera, center, { x: center.x + 900, y: center.y - 600 }, 1, viewport, limits);
    expect(moved.x).toBeCloseTo(48 - 900 / WORLD_TILE);
    expect(moved.y).toBeCloseTo(48 + 600 / WORLD_TILE);
  });

  it('anchors pinch and wheel zoom to the point under the gesture', () => {
    const point = { x: 70, y: 120 };
    const zoomed = cameraAtGesture(camera, point, point, 1.5, viewport, limits);
    expect(zoomed.x + (point.x - center.x) / (WORLD_TILE * zoomed.zoom))
      .toBeCloseTo(camera.x + (point.x - center.x) / WORLD_TILE);
    expect(zoomed.y + (point.y - center.y) / (WORLD_TILE * zoomed.zoom))
      .toBeCloseTo(camera.y + (point.y - center.y) / WORLD_TILE);
  });

  it('combines pinch zoom with movement of the pinch midpoint', () => {
    const point = { x: center.x + 60, y: center.y - 30 };
    const moved = cameraAtGesture(camera, center, point, 1.5, viewport, limits);
    expect(moved.x).toBeCloseTo(camera.x - 60 / (WORLD_TILE * 1.5));
    expect(moved.y).toBeCloseTo(camera.y + 30 / (WORLD_TILE * 1.5));
  });

  it('clamps position and zoom at the world edges', () => {
    expect(constrainCamera({ x: -100, y: 200, zoom: 10 }, limits))
      .toEqual({ x: 0, y: WORLD_SIZE - 1, zoom: limits.maximumZoom });
    expect(constrainCamera({ x: NaN, y: Infinity, zoom: NaN }, limits))
      .toEqual({ x: 0, y: 0, zoom: limits.minimumZoom });
  });

  it('resets the transform only when the cached drawing matches the live camera', () => {
    const moved = { x: 46, y: 49, zoom: 1.5 };
    expect(cameraTransform(camera, moved)).toEqual({ x: 216, y: -108, scale: 1.5 });
    expect(cameraTransform(moved, moved)).toEqual({ x: 0, y: 0, scale: 1 });
  });

  it('rebases before the viewport can expose an empty cached edge', () => {
    expect(needsCameraRebase(camera, camera, viewport, 400)).toBe(false);
    expect(needsCameraRebase(camera, { ...camera, x: camera.x - 5 }, viewport, 400)).toBe(true);
    const bounds = worldBounds(camera.x, camera.y, viewport.width, viewport.height, 1, 400);
    expect(bounds.min_x).toBeLessThan(camera.x - viewport.width / (WORLD_TILE * 2));
  });
});
