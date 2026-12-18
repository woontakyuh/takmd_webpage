import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3, type Group } from 'three';

// The GLB welds the spider and the seat bracket into one indexed mesh.
// Split it once through the round section of the column, 120 mm above
// the feet. Both halves keep the original metal finish and vertex normals.
export function splitMount(base: Group) {
  const metal = base.children[0] as Mesh;
  const source = metal.geometry;
  const position = source.getAttribute('position'), normal = source.getAttribute('normal');
  const cut = (.12 - base.position.y) / base.scale.y;
  const indices = source.index!;
  function half(upper: boolean) {
    const points: number[] = [], normals: number[] = [], faces: number[] = [];
    const remap = new Map<number, number>();
    const point = new Vector3(), direction = new Vector3(), next = new Vector3();
    function append() {
      points.push(point.x, point.y, point.z);
      normals.push(direction.x, direction.y, direction.z);
      return points.length / 3 - 1;
    }
    const polygon: number[] = [];
    for (let i = 0; i < indices.count; i += 3) {
      polygon.length = 0;
      for (let j = 0; j < 3; j++) {
        const a = indices.getX(i + j), b = indices.getX(i + (j + 1) % 3);
        const ay = position.getY(a), by = position.getY(b);
        if (upper ? ay >= cut : ay <= cut) {
          let index = remap.get(a);
          if (index === undefined) {
            point.fromBufferAttribute(position, a);
            direction.fromBufferAttribute(normal, a);
            index = append();
            remap.set(a, index);
          }
          polygon.push(index);
        }
        if ((ay - cut) * (by - cut) < 0) {
          const t = (cut - ay) / (by - ay);
          point.fromBufferAttribute(position, a).lerp(next.fromBufferAttribute(position, b), t);
          direction.fromBufferAttribute(normal, a).lerp(next.fromBufferAttribute(normal, b), t).normalize();
          polygon.push(append());
        }
      }
      for (let j = 2; j < polygon.length; j++) faces.push(polygon[0], polygon[j - 1], polygon[j]);
    }
    return new BufferGeometry().setIndex(faces)
      .setAttribute('position', new Float32BufferAttribute(points, 3))
      .setAttribute('normal', new Float32BufferAttribute(normals, 3));
  }
  const upper = base.clone(false);
  upper.name = 'Eames seat bracket';
  const bracket = metal.clone(false);
  bracket.geometry = half(true);
  metal.geometry = half(false);
  upper.add(bracket);
  return { upper, dispose() { bracket.geometry.dispose(); metal.geometry.dispose(); } };
}
