import * as THREE from 'three';
import { acquireTownModel, clearTownModelPool, forgetRenderer, releaseTownModel, type TownModel } from './townModelPool';

jest.mock('./townModel', () => ({ createTownModel: jest.fn() }));

function fakeModel(): TownModel {
  const root = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ map: new THREE.Texture() });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
  root.add(mesh);
  const ring = new THREE.Object3D(); ring.visible = true;
  const hq = new THREE.Object3D(); hq.visible = false;
  return { root, ring, buildings: new Map([['HQ', hq]]), dispose: jest.fn() } as unknown as TownModel;
}

afterEach(() => clearTownModelPool());

describe('town model pool', () => {
  it('builds once and hands the same model to the next visit', () => {
    const build = jest.fn(fakeModel);
    const first = acquireTownModel(false, false, true, build as never);
    releaseTownModel(first, false, false, true);
    const second = acquireTownModel(false, false, true, build as never);
    expect(second).toBe(first);
    expect(build).toHaveBeenCalledTimes(1);
  });
  it('never shares one model between two engines at once', () => {
    const build = jest.fn(fakeModel);
    const a = acquireTownModel(false, false, true, build as never);
    const b = acquireTownModel(false, false, true, build as never);
    expect(a).not.toBe(b);
    expect(build).toHaveBeenCalledTimes(2);
  });
  it('keys by variant, so a dark town is never handed to a light screen', () => {
    const build = jest.fn(fakeModel);
    const light = acquireTownModel(false, false, true, build as never);
    releaseTownModel(light, false, false, true);
    expect(acquireTownModel(false, true, true, build as never)).not.toBe(light);
  });
  it('disposes anything over the limit instead of hoarding it', () => {
    const build = jest.fn(fakeModel);
    const a = acquireTownModel(false, false, true, build as never), b = acquireTownModel(false, false, true, build as never);
    releaseTownModel(a, false, false, true);
    releaseTownModel(b, false, false, true);
    expect(b.dispose).toHaveBeenCalledTimes(1);
    expect(a.dispose).not.toHaveBeenCalled();
  });
  it('resets what an engine changed and detaches from the old scene', () => {
    const model = fakeModel(); const scene = new THREE.Scene(); scene.add(model.root);
    releaseTownModel(model, false, false, false);
    expect(model.root.parent).toBeNull();
    expect(model.ring.visible).toBe(false);
    expect(model.buildings.get('HQ' as never)!.visible).toBe(true);
  });
  it('strips the old renderer\'s dispose listeners so a dead GL context is never called', () => {
    const model = fakeModel();
    const mesh = model.root.children[0] as THREE.Mesh;
    const calls: string[] = [];
    mesh.geometry.addEventListener('dispose', () => calls.push('geometry'));
    (mesh.material as THREE.MeshBasicMaterial).addEventListener('dispose', () => calls.push('material'));
    (mesh.material as THREE.MeshBasicMaterial).map!.addEventListener('dispose', () => calls.push('texture'));
    forgetRenderer(model.root);
    mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); (mesh.material as THREE.MeshBasicMaterial).map!.dispose();
    expect(calls).toEqual([]);
  });
});
