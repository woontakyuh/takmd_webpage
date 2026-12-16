import { Box3, BufferGeometry, Frustum, Matrix4, Mesh, Vector3 } from 'three';
import type { Camera, Group } from 'three';
import { riverOrigin, riverHeading, riverScale } from './riverProjection';

type Range = { bounds: Box3; first: number; end: number };
const [east, north, height] = riverOrigin;

// Group whole triangles by bearing, keeping each tile in one GPU buffer.
// All three vertices contribute to the bounds, even across a sector boundary.
export function orderedSectors(xyz: number[], lists: number[][]) {
  const buckets = new Map<number, Range & { indices: number[] }>();
  const point = new Vector3();
  for (const list of lists) for (let i = 0; i < list.length; i += 3) {
    const offset = list[i] * 3;
    const angle = Math.atan2(xyz[offset] - east, xyz[offset + 2] - north);
    const key = Math.floor(angle * 36 / Math.PI);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { indices: [], first: 0, end: 0, bounds: new Box3() };
      buckets.set(key, bucket);
    }
    for (let j = i; j < i + 3; j++) {
      bucket.indices.push(list[j]);
      bucket.bounds.expandByPoint(point.fromArray(xyz, list[j] * 3));
    }
  }
  let next = 0;
  return [...buckets.keys()].sort((a,b) => a-b).map(key => {
    const bucket = buckets.get(key)!;
    bucket.first = next;
    next += bucket.indices.length;
    bucket.end = next;
    return bucket;
  });
}

export function createRiverCuller(windowCrop?: Matrix4) {
  const sin = Math.sin(riverHeading), cos = Math.cos(riverHeading);
  const world = new Matrix4().set(
    sin, 0, cos, -sin * east - cos * north,
    0, 1, 0, -height,
    cos, 0, -sin, -cos * east + sin * north,
    0, 0, 0, 1,
  );
  const clip = new Matrix4(), frustum = new Frustum();
  function update(camera: Camera) {
    // Scale the view translation exactly as riverRay scales cameraPosition.
    const scale = riverScale(camera.position);
    clip.copy(camera.matrixWorldInverse);
    for (let i = 12; i < 15; i++) clip.elements[i] *= scale;
    clip.premultiply(camera.projectionMatrix).multiply(world);
    if (windowCrop) clip.premultiply(windowCrop);
    // The river shader remaps depth beyond the room's far plane. Preserve
    // the four side planes and conservatively keep everything in front.
    for (let i = 2; i < 16; i += 4) clip.elements[i] = 0;
    frustum.setFromProjectionMatrix(clip);
  }
  function select(geometry: BufferGeometry) {
    const ranges: Range[] = geometry.userData.ranges;
    let first = Infinity, end = 0;
    for (const range of ranges) {
      if (!frustum.intersectsBox(range.bounds)) continue;
      first = Math.min(first, range.first);
      end = range.end;
    }
    if (end > first) geometry.setDrawRange(first, end - first);
    else geometry.setDrawRange(0, 0);
    return end > first;
  }
  return (subject: Group | BufferGeometry, camera: Camera) => {
    update(camera);
    if (subject instanceof BufferGeometry) {
      select(subject);
      return;
    }
    for (const layer of subject.children) {
      if (layer instanceof Mesh && layer.geometry.userData.ranges) layer.visible = select(layer.geometry);
    }
  };
}
