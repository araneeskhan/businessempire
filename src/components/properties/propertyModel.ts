import * as THREE from 'three';
import { lotAppearance, propertyPosition, PROPERTY_NEIGHBORHOOD, type PropertyLot } from '../../data/propertyDistrict';

export function createPropertyModel(lots: PropertyLot[], wide: boolean, dark: boolean, preview = false) {
  const root = new THREE.Group(), anchors = new Map<string, THREE.Vector3>(), buildings = new Map<string, THREE.Group>();
  const terrain = new THREE.PlaneGeometry(240, 240, 64, 80); terrain.rotateX(-Math.PI / 2);
  const ground = terrain.attributes.position;
  for (let index = 0; index < ground.count; index++) {
    const x = ground.getX(index), z = ground.getZ(index), edge = Math.max(Math.abs(x) - 38, Math.abs(z) - 40, 0);
    ground.setY(index, -.12 + Math.min(1.2, edge * .04) * (1 + .25 * Math.sin(x * .21) * Math.cos(z * .19)));
  }
  terrain.computeVertexNormals();
  const geometries = {
    terrain,
    box: new THREE.BoxGeometry(1, 1, 1), cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
    cone: new THREE.ConeGeometry(1, 1, 8), leaf: new THREE.IcosahedronGeometry(1, 1),
    dome: new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    ring: new THREE.TorusGeometry(1, .045, 5, 32),
  };
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const pixels = new Uint8Array(128 * 128 * 4);
  let seed = 87123;
  for (let index = 0; index < 128 * 128; index++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grain = 224 + (seed >>> 27);
    pixels.set([grain, grain, grain, 255], index * 4);
  }
  const grassTexture = new THREE.DataTexture(pixels, 128, 128);
  grassTexture.wrapS = grassTexture.wrapT = THREE.RepeatWrapping; grassTexture.repeat.set(35, 42);
  grassTexture.magFilter = THREE.LinearFilter; grassTexture.minFilter = THREE.LinearMipmapLinearFilter;
  grassTexture.generateMipmaps = true; grassTexture.colorSpace = THREE.SRGBColorSpace; grassTexture.needsUpdate = true;
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion();
  type Shape = keyof typeof geometries;
  function material(color: string, ghost: boolean) {
    const key = `${color}:${ghost}`;
    if (!materials.has(key)) {
      const tint = new THREE.Color(color);
      if (ghost) tint.lerp(new THREE.Color(dark ? '#677F7D' : '#B5C6BB'), .1);
      materials.set(key, new THREE.MeshStandardMaterial({ color: tint, roughness: .78,
        ...(color === '#F5D48A' && dark && !ghost ? { emissive: '#F6BD68', emissiveIntensity: .7 } : {}) }));
    }
    return materials.get(key)!;
  }
  function builder(group: THREE.Group, ghost = false) {
    const batches = new Map<string, { shape: Shape; color: string; matrices: THREE.Matrix4[] }>();
    const part = (shape: Shape, color: string, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rz = 0) => {
      const key = `${shape}:${color}`, batch = batches.get(key) ?? { shape, color, matrices: [] };
      rotation.setFromEuler(new THREE.Euler(0, ry, rz));
      matrix.compose(new THREE.Vector3(x, y, z), rotation, new THREE.Vector3(w, h, d));
      batch.matrices.push(matrix.clone()); batches.set(key, batch);
    };
    return { part, finish(scaleY = 1) {
      for (const batch of batches.values()) {
        const mesh = new THREE.InstancedMesh(geometries[batch.shape], material(batch.color, ghost), batch.matrices.length);
        if (batch.shape === 'terrain') mesh.material.map = grassTexture;
        batch.matrices.forEach((value, index) => mesh.setMatrixAt(index, value));
        mesh.scale.y = scaleY;
        mesh.castShadow = true; mesh.receiveShadow = true; mesh.instanceMatrix.needsUpdate = true; group.add(mesh);
      }
      batches.clear();
    } };
  }
  const scenery = builder(root), p = scenery.part;
  if (preview) p('box', dark ? '#385950' : '#B1C4A8', 0, -.25, 0, 32, .5, 32);
  else {
  p('terrain', dark ? '#345449' : '#789378', 0, 0, 0, 1, 1, 1);
  const curve = (points: number[][], closed: boolean) => new THREE.CatmullRomCurve3(points.map(([x,z]) => new THREE.Vector3(x, 0, z)), closed, 'centripetal');
  const avenue = curve([[-22,-22],[0,-29],[24,-25],[30,-4],[29,22],[8,31],[-16,29],[-27,5],[-27,-15]], true).getPoints(100);
  const lane = curve([[0,-29],[0,-16],[-4,-5],[-1,4],[4,10],[5,20],[8,31]], false).getPoints(44);
  function segment(a: THREE.Vector3, b: THREE.Vector3, width: number, color: string, y: number) {
    p('box', color, (a.x+b.x)/2, y, (a.z+b.z)/2, width, .06, a.distanceTo(b) + .12, Math.atan2(b.x-a.x,b.z-a.z));
  }
  // Curved streets are continuous; short driveways join each scattered plot to a street.
  for (const street of [avenue, lane]) for (let i = 1; i < street.length; i++) {
    segment(street[i-1], street[i], 3.2, '#C6C8B2', .01);
    segment(street[i-1], street[i], 2.3, '#56686A', .06);
    if (i % 3 === 0) segment(street[i-1].clone().lerp(street[i], .25), street[i-1].clone().lerp(street[i], .6), .07, '#DED7AF', .105);
  }
  for (const tier of PROPERTY_NEIGHBORHOOD) {
    const [x,z] = propertyPosition(tier), entry = new THREE.Vector3(x, 0, z + 3.2);
    const nearest = [...avenue, ...lane].reduce((best, point) => point.distanceToSquared(entry) < best.distanceToSquared(entry) ? point : best);
    segment(entry, nearest, 1.1, '#C6C8B2', .02);
    p('cylinder', '#334F4C', x + 3.4, 1.3, z + 3.1, .05, 2.5, .05);
    p('box', '#F5D48A', x + 3.4, 2.6, z + 3.1, .27, .16, .27);
  }
  for (const [x,z] of [[-19,7],[-7,-9],[17,-1],[17,23],[-7,25],[25,-17],[-19,-24]]) for (let i = 0; i < 3; i++) {
    p('cylinder', '#75664F', x + i * 1.1, .6, z + i % 2, .13, 1.2, .13);
    p('leaf', i % 2 ? '#4B775A' : '#658B64', x + i * 1.1, 1.6, z + i % 2, .8, 1, .8);
  }
  }
  scenery.finish();
  for (const [index, lot] of lots.entries()) {
    const group = new THREE.Group(), position = preview ? [0, 0] : propertyPosition(lot.tier), visual = lotAppearance(lot);
    group.position.set(position[0], .18, position[1]); group.userData.propertyId = lot.id; root.add(group); buildings.set(lot.id, group);
    const b = builder(group, !preview && !visual.owned && visual.work === 'none'), part = b.part;
    const box = (color: string, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rz = 0) => part('box', color, x, y, z, w, h, d, ry, rz);
    const wall = visual.condition < 60 ? '#A6AAA0' : lot.tier === 'skyscraper' ? '#689DA9'
      : lot.tier === 'office' ? '#A3C2C0' : lot.tier === 'tech_megacorp' ? '#8AB3A8' : '#E1E3D4';
    const glass = dark ? '#F5D48A' : '#5FA8B4', trim = '#386B74';
    box('#AEB9A7', 0, .08, 0, 6.6, .2, 6.2);
    box('#D8DDCC', 0, .2, 0, 6.3, .08, 5.9);
    box('#8AA675', -2.6, .28, 1.7, .7, .1, 1.8);
    for (const x of [-2.5, 2.5]) part('leaf', '#52835C', x, .65, 2, .48, .48, .48);
    const windows = (height: number, width: number, depth: number, floors: number) => {
      for (let floor = 0; floor < floors; floor++) for (let column = -1; column <= 1; column++) {
        box(glass, column * width * .28, .9 + floor * (height - .7) / floors, depth / 2 + .035, width * .17, .4, .07);
        box(glass, width / 2 + .035, .9 + floor * (height - .7) / floors, column * depth * .28, .07, .4, depth * .17);
      }
    };
    let height = 2.5;
    if (lot.tier === 'skyscraper') {
      height = 10.5 + visual.floors * .45;
      box('#7A9396', 0, 1, 0, 4.4, 1.6, 3.4);
      box('#467A91', 0, height / 2 + .4, 0, 3.1, height, 2.5);
      box('#699EAD', -.45, height * .43, .06, 2.5, height * .84, 2.6);
      box('#42667E', .45, height + .65, -.15, 2.2, 1.5, 1.8);
      for (let floor = 0; floor < 17 + visual.floors; floor++) {
        const y = .65 + floor * (height - .7) / (17 + visual.floors);
        box('#A6C6CC', 0, y, 1.29, 3.15, .045, .06);
        box('#91B7C5', 1.59, y, 0, .05, .045, 2.5);
      }
      for (const x of [-1.38, -.65, .1, .85, 1.43]) box('#D1DBD7', x, height / 2 + .3, 1.34, .045, height, .055);
      box('#D2E1DC', -.8, height / 2 + .4, 1.38, .15, height - .2, .03);
      box('#A5C7D0', -.3, height / 2 + .4, 1.38, .33, height - .3, .03);
      box('#BCC9C6', .5, height + 2, -.2, .08, 1.8, .08);
      box('#4A9397', 0, 1, 1.76, 2.8, 1.5, .08);
      for (const x of [-1.6, 1.6]) box('#B3C7C0', x, 1, 1.7, .18, 1.6, .3);
    } else if (['apartment', 'office', 'tech_megacorp'].includes(lot.tier)) {
      const tall = lot.tier === 'tech_megacorp';
      height = (tall ? 3.4 : 2.1) + visual.floors * .45;
      box(wall, 0, height / 2 + .3, 0, 3.4, height, 2.6);
      box(trim, 0, height + .4, 0, 3.7, .22, 2.9);
      windows(height, 3.4, 2.6, visual.floors);
      for (const x of [-1.65, 1.65]) box('#9EBDB6', x, height / 2 + .4, 1.38, .12, height, .16);
      box('#567D82', -.5, height + .8, -.3, 1.1, .65, 1.2);
      box('#CFD8C7', .85, height + .62, -.4, .8, .24, .9);
      if (lot.tier === 'apartment') for (let floor = 0; floor < visual.floors; floor++) {
        const y = .65 + floor * (height - .6) / visual.floors;
        box('#DADDC9', 0, y, 1.65, 3.1, .12, .6);
        box('#6A8583', 0, y + .28, 1.95, 3, .045, .045);
        for (const x of [-1.45, -.5, .5, 1.45]) box('#6A8583', x, y + .17, 1.95, .04, .3, .045);
      }
      if (lot.tier === 'office') {
        box('#4C8394', -1.55, 2, .1, .8, 3.4, 2.9);
        box('#C4D8CB', 0, .75, 1.7, 2, .12, .9);
        for (const x of [-.85, .85]) box('#A5B9AD', x, .5, 2, .08, .7, .08);
      }
      if (tall) box('#ABBFB9', .8, height + 1.2, -.4, .08, 1.1, .08);
    } else if (lot.tier === 'casino' || lot.tier === 'hotel') {
      height = 2.3 + visual.floors * .24;
      box(wall, 0, height / 2 + .35, -.3, 4.3, height, 2.6);
      box(lot.tier === 'casino' ? '#79506B' : '#BD7960', 0, height + .45, -.3, 4.6, .3, 3);
      windows(height, 4.3, 2, visual.floors);
      box('#C69D58', 0, 1.5, 1.7, 3.7, .18, 1.4);
      for (const x of [-1.5, 1.5]) part('cylinder', '#D7C79C', x, .9, 2, .13, 1.35, .13);
      if (lot.tier === 'casino') {
        part('dome', '#D6B46F', 0, height + .6, -.3, 1.35, .85, 1.1);
        box('#F2E9D0', -.4, height + 1.45, .9, .65, 1, .09, 0, .2);
        box('#F2E9D0', .3, height + 1.45, 1, .65, 1, .09, 0, -.2);
        part('leaf', '#C65E63', -.4, height + 1.45, .98, .15, .23, .03);
        part('leaf', '#355C62', .3, height + 1.45, 1.08, .15, .23, .03);
        part('ring', '#F5D48A', 0, height + 1.2, -.3, .65, .65, .65);
        part('leaf', '#CD6C71', 0, height + 1.2, -.3, .32, .4, .16);
        for (let i = -3; i <= 3; i++) part('leaf', '#F5D48A', i * .5, 1.35, 2.42, .07, .07, .07);
      } else box('#438F9E', -1.5, .3, 1.9, 1.2, .05, 1.4);
    } else if (lot.tier === 'mall') {
      box('#D0D9CF', 0, 1.25, -.5, 5.7, 2.1, 3.2);
      box('#6C8790', 0, 2.4, -.5, 5.95, .24, 3.4);
      for (const x of [-2.3, 2.3]) box('#D9C7A9', x, 1.6, 1.1, 1.15, 2.8, .8);
      for (let i = -2; i <= 2; i++) {
        box(glass, i * .95, 1.05, 1.15, .78, 1.3, .1);
        box(i % 2 ? '#3B9F8D' : '#C97C68', i * .95, 1.85, 1.4, .93, .18, .8);
      }
      box('#A9D0D1', 0, 1.5, 1.55, 1.1, 2.4, .1);
      part('dome', '#87B9C5', 0, 2.5, -.4, 1.35, .7, 1.1);
      box('#E4E1C5', 0, 2.1, 1.7, 1.7, .12, .6);
      box('#667A79', 0, .27, 2.4, 5.7, .04, .85);
      for (const x of [-2.1, -1, 1, 2.1]) {
        box('#E3DBC2', x, .3, 2.4, .035, .02, .72);
        box(x < 0 ? '#478698' : '#BA6F60', x + .25, .47, 2.4, .65, .3, .42);
        box('#B7D3CC', x + .25, .65, 2.4, .28, .12, .37);
      }
    } else if (lot.tier === 'airport') {
      box(wall, -.8, 1, -.6, 3.6, 1.4, 1.6); windows(1.4, 3.6, .4, 2);
      box('#526B71', 0, .3, 1.7, 5.7, .08, 1.4);
      for (let i = -2; i <= 2; i++) box('#F1E8C5', i, .35, 1.7, .4, .02, .08);
      box('#CBD7CE', 1.8, 1.5, -.6, .55, 2.5, .55); box(glass, 1.8, 2.85, -.6, 1.1, .55, .9);
      box('#EBE7D5', -.2, .65, 1.6, 2.4, .2, .25); box('#DCE5DA', -.2, .7, 1.6, .5, .1, 1.5);
    } else if (lot.tier === 'space_station') {
      box('#DCE5D9', 0, 1.3, 0, 2.1, .8, 1.5);
      part('leaf', '#B5D7DB', 0, 2.1, 0, .9, .9, .9);
      for (const side of [-1, 1]) {
        box('#355D7F', side * 2, 1.4, 0, 1.3, .12, 2.6);
        for (let i = -1; i <= 1; i++) box('#8AB6C5', side * 2, 1.47, i * .7, 1.2, .02, .035);
      }
      part('cylinder', '#9BACB1', 0, .65, 0, .3, .7, .3);
      part('ring', '#D7C087', 0, 2.1, 0, 1.35, 1.35, 1.35);
    } else if (lot.tier === 'megayacht' || lot.tier === 'private_island') {
      box('#3E95A7', 0, .3, 0, 6, .1, 5.5);
      if (lot.tier === 'megayacht') {
        part('leaf', '#E8E8D7', 0, .9, 0, 2.4, .55, .85);
        box('#F0F0DE', -.2, 1.4, 0, 2.6, .65, 1.15); box(glass, -.2, 1.55, .61, 2, .25, .05);
        box('#EAE5D1', -.6, 1.85, 0, 1.1, .3, .8);
      } else {
        part('leaf', '#C8C894', 0, .3, 0, 2.5, .4, 2.2);
        box('#E1DFCA', 0, 1, 0, 2.3, 1.2, 1.6);
        part('cone', '#A9775C', 0, 1.95, 0, 1.9, .9, 1.3);
        for (const x of [-1.9, 1.9]) { part('cylinder', '#897554', x, 1.2, -.9, .12, 1.8, .12); part('leaf', '#48865C', x, 2.1, -.9, .8, .3, .8); }
      }
    } else {
      box('#A8B9B3', 0, 1.1, 0, 3.2, 1.7, 2.1);
      for (const x of [-1.9, 1.9]) { part('cylinder', '#CCD1BE', x, 1.3, -.7, .6, 2, .6); part('cone', '#648087', x, 2.5, -.7, .7, .5, .7); }
      box('#657F85', -.5, 2.3, 0, .2, 3.3, .2); box('#D1B87B', 0, 3.6, 0, 3.1, .2, .25, 0, -.2);
    }
    if (visual.owned) {
      box('#456169', 0, .85, 1.35, .65, 1.1, .12);
      box('#E5D3A6', 0, .3, 2, 1.25, .13, .8);
    } else for (const x of [-2.8, 2.8]) box('#82958A', x, .55, 2.7, .12, .7, .12);
    if (visual.condition < 60 && visual.owned) for (let i = 0; i < 4; i++) box('#889384', -.9 + i * .7, .7 + i % 2 * .6, 1.38, .3, .14, .05, 0, .3);
    b.finish(visual.work === 'purchase' && !visual.owned ? .4 : 1);
    if (visual.work !== 'none') {
      group.userData.construction = visual.work;
      const scaffoldHeight = Math.max(3, height + .8);
      for (const x of [-2.65, 2.65]) for (const z of [-2, 2]) box('#C5AE78', x, scaffoldHeight / 2, z, .09, scaffoldHeight, .09);
      for (let y = 1; y < scaffoldHeight; y += 1.2) {
        box('#A7B6AB', 0, y, 2.1, 5.5, .12, .55);
        box('#B4C8BB', 0, y + .45, 2.35, 5.5, .055, .055);
        box('#809791', -2.65, y, 0, .35, .12, 4.4);
      }
      // Tower crane and hazard barriers make an active job legible from the map.
      box('#DDA449', 2.8, scaffoldHeight / 2 + 1, -1.8, .18, scaffoldHeight + 2, .18);
      box('#E7B555', .7, scaffoldHeight + 2, -1.8, 6, .2, .23);
      box('#3F5758', -1.4, scaffoldHeight + 1, -1.8, .04, 2, .04);
      box('#DDA449', -1.4, scaffoldHeight, -1.8, .4, .2, .25);
      for (let i = -3; i <= 3; i++) box(i % 2 ? '#3D4C49' : '#F0C76A', i * .7, .65, 2.8, .68, .55, .15);
      box('#AFA789', -2.2, .5, -2.5, 1.4, .5, .8);
    }
    b.finish(); anchors.set(lot.id, new THREE.Vector3(position[0], .25, position[1] + 2.9));
  }
  const ring = new THREE.Mesh(geometries.ring, material('#F4CF76', false));
  ring.rotation.x = -Math.PI / 2; ring.scale.set(3.2, 3, 1); ring.visible = false; root.add(ring);
  let disposed = false;
  return { root, anchors, buildings, ring, dispose() {
    if (disposed) return; disposed = true;
    root.traverse(object => { if (object instanceof THREE.InstancedMesh) object.dispose(); });
    Object.values(geometries).forEach(geometry => geometry.dispose()); materials.forEach(value => value.dispose()); grassTexture.dispose();
  } };
}
