/**
 * Builds the 3D town ONCE and reuses it.
 *
 * `createTownModel` assembles ~260 meshes (~54k triangles). Measured in Node on a
 * desktop CPU: 105–250 ms per build — on a budget Android phone running Hermes that
 * is one to two seconds, and it was paid every time the player came back to the
 * town, because the scene is unmounted on blur and rebuilt on focus.
 *
 * The model's geometry, materials and textures are plain CPU objects that any
 * WebGLRenderer can upload, so a released model is kept and handed to the next
 * engine instead of being thrown away. Only one engine may hold a model at a time
 * (a THREE object has one parent): a second concurrent request builds its own.
 *
 * GPU safety: when an engine releases a model its renderer and GL context are
 * about to be destroyed. three registers 'dispose' listeners from that renderer on
 * every geometry, material and texture it uploaded; if they survived, a later
 * dispose() would call into a dead context. `forgetRenderer` removes them, so the
 * next renderer re-uploads from scratch and the old context frees its own memory
 * when it is destroyed.
 */
import type * as THREE from 'three';
import { createTownModel } from './townModel';

export type TownModel = ReturnType<typeof createTownModel>;

/** Kept per (wide, dark, dashboard) variant; anything over this is disposed. */
export const POOL_LIMIT = 1;
const pool = new Map<string, TownModel[]>();
const keyOf = (wide: boolean, dark: boolean, dashboard: boolean) => `${wide ? 'w' : 'n'}${dark ? 'd' : 'l'}${dashboard ? 'D' : 'h'}`;

type Disposable = { _listeners?: Record<string, unknown[]> };
function forget(target: unknown) {
  const listeners = (target as Disposable)._listeners;
  if (listeners && listeners.dispose) delete listeners.dispose;
}
/** Drops renderer-owned 'dispose' listeners from everything the model holds. */
export function forgetRenderer(root: THREE.Object3D) {
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) forget(mesh.geometry);
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      forget(material);
      for (const value of Object.values(material)) if (value && (value as THREE.Texture).isTexture) forget(value);
    }
  });
}

export function acquireTownModel(wide: boolean, dark: boolean, dashboard: boolean, build: typeof createTownModel = createTownModel): TownModel {
  const list = pool.get(keyOf(wide, dark, dashboard));
  return list?.pop() ?? build(wide, dark, dashboard);
}

/**
 * Hands a model back when its engine is disposed. Its renderer's listeners are
 * stripped here, so the order relative to renderer.dispose() does not matter.
 */
export function releaseTownModel(model: TownModel, wide: boolean, dark: boolean, dashboard: boolean) {
  model.root.removeFromParent();
  model.ring.visible = false;
  // A district view hides every other building; the next holder expects a whole town.
  for (const building of model.buildings.values()) building.visible = true;
  forgetRenderer(model.root);
  const key = keyOf(wide, dark, dashboard);
  const list = pool.get(key) ?? [];
  if (list.length >= POOL_LIMIT) { model.dispose(); return; }
  list.push(model);
  pool.set(key, list);
}

/** Test hook: empty and dispose the pool. */
export function clearTownModelPool() {
  for (const list of pool.values()) for (const model of list) model.dispose();
  pool.clear();
}
