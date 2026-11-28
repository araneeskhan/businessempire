/** Static, tileable ground detail. Reuses the existing texture and draw calls. */
export function terrainGrain(seed: number, finish: 'grass' | 'gravel' = 'grass'): Uint8Array<ArrayBuffer> {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  const hash = (x: number, y: number) => {
    let value = Math.imul(x + seed, 374761393) ^ Math.imul(y + seed, 668265263);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (x: number, y: number, period: number) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(ix % period, iy % period), b = hash((ix + 1) % period, iy % period);
    const c = hash(ix % period, (iy + 1) % period), d = hash((ix + 1) % period, (iy + 1) % period);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const broad = noise(x / size * 4, y / size * 4, 4);
    const detail = noise(x / size * 8, y / size * 8, 8);
    const grain = (hash(x, y) - .5) * (finish === 'gravel' ? 10 : 4);
    const shade = Math.round(225 + broad * 12 + detail * 5 + grain), index = (y * size + x) * 4;
    pixels[index] = shade; pixels[index + 1] = shade; pixels[index + 2] = shade; pixels[index + 3] = 255;
  }
  return pixels;
}
