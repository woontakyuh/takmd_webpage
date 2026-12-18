import { BufferGeometry, Color, DataTexture, Float32BufferAttribute, LinearFilter, PlaneGeometry } from 'three';
import type { Part } from './shelfLayout';

// Bake the static transforms and tint into one set of front-facing quads.
// This shares the desk's additive light program and keeps the wash in one draw.
export function shelfWash(items: Part[]) {
  const colors = [...new Set(items.map((item) => item.color))];
  const width = 96,
    height = 96;
  const data = new Uint8Array(width * height * colors.length * 4);
  colors.forEach((tint, i) => {
    const rgb = new Color(tint).toArray().map((v) => Math.round(v * 255));
    for (let row = 0; row < height; row++) {
      const drop = 1 - (row + 0.5) / height;
      const spread = 0.58 + drop * 0.42;
      const falloff = (1 - Math.exp(-drop * 28)) * Math.exp(-drop * 3.8) * (1 - drop ** 4);
      for (let col = 0; col < width; col++) {
        const x = Math.abs((2 * (col + 0.5)) / width - 1);
        const edge = (1 - x ** 6) * Math.exp(-((x / spread) ** 4) * 0.43);
        data.set([...rgb, Math.round(255 * falloff * edge)], 4 * ((row + i * height) * width + col));
      }
    }
  });
  const map = new DataTexture(data, width, height * colors.length);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const plane = new PlaneGeometry();
  for (const { position, size, color, tilt, roll } of items) {
    const offset = positions.length / 3;
    const quad = plane
      .clone()
      .scale(...size)
      .rotateZ(roll ?? 0)
      .rotateX(tilt ?? 0)
      .translate(...position);
    positions.push(...quad.attributes.position.array);
    const lane = colors.indexOf(color);
    for (let j = 0; j < 4; j++)
      uvs.push(
        quad.attributes.uv.getX(j),
        (lane + (0.5 + (height - 1) * quad.attributes.uv.getY(j)) / height) / colors.length,
      );
    indices.push(offset, offset + 1, offset + 2, offset + 2, offset + 1, offset + 3);
    quad.dispose();
  }
  plane.dispose();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return {
    map,
    geometry,
    dispose() {
      map.dispose();
      geometry.dispose();
    },
  };
}
