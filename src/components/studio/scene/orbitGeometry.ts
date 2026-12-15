import { BufferGeometry, PlaneGeometry, Vector3 } from 'three';

export function orbitGeometry(source: BufferGeometry, scale: number) {
  const { position, paint } = source.attributes;
  const count = source.index?.count ?? position.count;
  if (paint || position.normalized || count < 540 || source.groups.length > 1 || source.morphAttributes.position) return source;
  if (source instanceof PlaneGeometry) {
    const { widthSegments: w, heightSegments: h } = source.parameters;
    const indices: number[] = [];
    for (let y = 0; y < h; y += 6) for (let x = 0; x < w; x += 6) {
      const a = y * (w + 1) + x, b = Math.min(y + 6, h) * (w + 1) + x;
      const step = Math.min(6, w - x);
      indices.push(a, b, a + step, b, b + step, a + step);
    }
    return indexedSurface(source, indices);
  }
  const grid = new Map<number, number>();
  const vertex = new Vector3();
  const remap = new Uint32Array(position.count);
  const steps = scale / .018;
  for (let i = 0; i < remap.length; i++) {
    vertex.fromBufferAttribute(position, i).multiplyScalar(steps).round();
    const cell = vertex.x + 65536 * (vertex.y + 65536 * vertex.z);
    const first = grid.get(cell);
    if (first === undefined) grid.set(cell, i);
    remap[i] = first ?? i;
  }
  const indices: number[] = [];
  const at = (i: number) => remap[source.index ? source.index.getX(i) : i];
  for (let i = 0; i < count; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2);
    if (a !== b && b !== c && a !== c) indices.push(a, b, c);
  }
  if (indices.length < 24 || indices.length >= .85 * count) return source;
  return indexedSurface(source, indices);
}

function indexedSurface(source: BufferGeometry, indices: number[]) {
  const target = new BufferGeometry();
  for (const key in source.attributes) target.setAttribute(key, source.attributes[key]);
  target.setIndex(indices);
  target.boundingSphere = source.boundingSphere;
  return target;
}
