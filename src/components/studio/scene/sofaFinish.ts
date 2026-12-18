import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import type { BufferGeometry } from 'three';
import type { MeshStandardMaterial } from 'three';

export const saddle = { color: '#806757', roughness: .37, envMapIntensity: 1.35 };
export const chocolate = { color: '#503a31', roughness: .44, emissive: '#875b41' };

export const leatherRim: MeshStandardMaterial['onBeforeCompile'] = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
    float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    totalEmissiveRadiance *= .15 + .85 * edge * edge;
  `);
};

export function projectFabric(geometry: BufferGeometry) {
  const { position, normal, uv } = geometry.attributes;
  const tile = .16;
  for (let i = 0; i < position.count; i += 3) {
    const x = Math.abs(normal.getX(i)), y = Math.abs(normal.getY(i)), z = Math.abs(normal.getZ(i));
    const side = x > y && x > z;
    const top = !side && y > z;
    for (let j = i; j < i + 3; j++) {
      const u = side ? position.getZ(j) : position.getX(j);
      const v = top ? -position.getZ(j) : position.getY(j);
      uv.setXY(j, u / tile, v / tile);
    }
  }
}

export function leatherMaps() {
  const size = 256;
  const height = new Float32Array(size * size);
  const albedo = new Uint8ClampedArray(height.length * 4);
  const normal = new Uint8ClampedArray(height.length * 4);
  let seed = 317;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const at = (x: number, y: number) => ((y + size) % size) * size + (x + size) % size;
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = at(x, y), u = tau * x / size, v = tau * y / size;
    const fleck = random() - .5;
    const fold = Math.sin(7 * u + 3 * v + 1.5 * Math.sin(2 * v - u) + .6 * Math.sin(4 * u + 5 * v));
    const crease = Math.max(0, fold) ** 12 * (.5 + .5 * Math.sin(5 * v + 2 * u));
    height[i] = .038 * fleck - .19 * crease + .018 * Math.sin(31 * v + 4 * fold);
    const shade = 248 + 8 * fleck - 9 * crease;
    albedo.set([shade, shade, shade, 255], i * 4);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = height[at(x - 1, y)] - height[at(x + 1, y)];
    const dy = height[at(x, y - 1)] - height[at(x, y + 1)];
    const scale = 127 / Math.hypot(dx, dy, 1);
    normal.set([128 + dx * scale, 128 + dy * scale, 128 + scale, 255], at(x, y) * 4);
  }
  function texture(data: Uint8ClampedArray) {
    const map = new DataTexture(new Uint8Array(data.buffer), size, size);
    map.wrapS = map.wrapT = RepeatWrapping;
    map.magFilter = LinearFilter;
    map.minFilter = LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  }
  return { map: texture(albedo), normalMap: texture(normal) };
}
