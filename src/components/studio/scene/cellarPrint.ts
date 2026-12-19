import {
  Box3,
  Frustum,
  Matrix4,
  Mesh,
  Ray,
  type Raycaster,
  type Intersection,
  type Camera,
  BufferGeometry,
  Float32BufferAttribute,
  Color,
} from 'three';
import { dimensions, profile, slot, type Bottle } from './cellarLayout';

export const atlasUrl = (cold: boolean) => '/studio/lounge/' + (cold ? 'wine' : 'spirits') + '.webp';
export const labelUrl = (b: Bottle) => '/studio/lounge/labels/' + profile(b).index + '.webp';
const profiles = new Map<string, number[]>();
export function outline(b: Bottle) {
  const key = profile(b).radii;
  let path = profiles.get(key);
  if (!path) {
    path = Array.from(atob(key), (c) => c.charCodeAt(0) / 255);
    profiles.set(key, path);
  }
  return path;
}

// One indexed draw per cabinet. Crown, neck, shoulder, body and heel share
// one continuous contour. A square body transitions to a circular closure.
export function makeRack(list: Bottle[], cold: boolean, low: boolean, upright = false) {
  const positions: number[] = [],
    uv: number[] = [],
    finish: number[] = [],
    liquid: number[] = [],
    foil: number[] = [],
    triangles: number[] = [];
  const spans = list.map((b, i) => {
    const start = positions.length / 3;
    const firstIndex = triangles.length;
    const spec = profile(b);
    const { section, depth, index, seal, print } = spec;
    const tint = new Color(spec.liquid),
      cap = new Color(spec.foil);
    const path = outline(b);
    const [r, h] = dimensions(b);
    const [cx, cy, cz] = upright ? [0, 0, 0] : slot(i, cold);
    const facets = section === 'facets';
    const square = section === 'chamfer' || section === 'flask';
    const segments = facets ? 32 : low ? 32 : 48;
    let previous = -1;
    function ring(y: number, radius: number, t: number, top = false) {
      const offset = positions.length / 3;
      const shoulder = Math.max(0, Math.min(1, (radius - 0.49) * 3.4));
      for (let j = 0; j <= segments; j++) {
        const angle = (2 * Math.PI * j) / segments - Math.PI;
        let x = Math.sin(angle),
          z = Math.cos(angle);
        if (square) {
          const bevel = 1 / Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) / 1.82);
          x *= 1 + (bevel - 1) * shoulder;
          z *= 1 + (bevel - 1) * shoulder;
        }
        const a = x * radius;
        const d = z * radius * (1 + (depth - 1) * shoulder);
        // Local +Y is the neck, +Z the label. Stored wine points exactly
        // along the cabinet's +Z axis with its front print facing +Y.
        if (cold && !upright) positions.push(cx - r * a, cy + r * d, cz + y);
        else positions.push(cx + r * a, cy + y, cz + r * d);
        // Front half of the measure-matched cylinder, or the flat face of a flask.
        const u = square && t > seal && z >= 0 ? x : (angle * 2) / Math.PI;
        uv.push(top ? a : u, top ? 0 : t);
        finish.push(index, print[0], print[1], print[2]);
        liquid.push(tint.r, tint.g, tint.b, spec.fill);
        foil.push(cap.r, cap.g, cap.b, seal);
        if (j && previous >= 0) {
          const p = previous + j,
            q = offset + j;
          triangles.push(p - 1, p, q - 1, p, q, q - 1);
        }
      }
      previous = offset;
    }
    const punt = b.category === 'Sparkling' ? 0.026 : cold ? 0.011 : 0.003;
    ring(punt, 0, 1);
    ring(0, path.at(-1)! * 0.84, 1);
    for (let j = path.length - 1; j >= 0; j--) {
      const t = j / (path.length - 1);
      if (j && t >= seal && (j - 1) / (path.length - 1) < seal) {
        ring(h * (1 - t), path[j], t);
        ring(h * (1 - seal), path[j] * 1.04, seal);
        ring(h * (1 - seal) + 0.001, path[j] * 1.04, seal - 0.004);
      } else ring(h * (1 - t), path[j], t);
    }
    ring(h + 0.0004, path[0] * 0.85, 0, true);
    ring(h + 0.0005, 0, 0, true);
    return {
      start,
      end: positions.length / 3,
      firstIndex,
      count: triangles.length - firstIndex,
      travel: cold ? 0.132 : cz > 0 ? 0.06 : 0.008,
    };
  });
  const geometry = new BufferGeometry();
  const position = new Float32BufferAttribute(positions, 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('finishData', new Float32BufferAttribute(finish, 4));
  geometry.setAttribute('drinkData', new Float32BufferAttribute(liquid, 4));
  geometry.setAttribute('foilData', new Float32BufferAttribute(foil, 4));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 0.14;
  // The previous bottle can still be returning when another is selected.
  const pulls = spans.map(() => 0);
  function select(index: number, step = 1) {
    let moving = false;
    for (let i = 0; i < spans.length; i++) {
      const target = Number(i === index);
      if (pulls[i] === target) continue;
      const span = spans[i];
      const t = (pulls[i] = target ? Math.min(1, pulls[i] + step) : Math.max(0, pulls[i] - step));
      moving ||= t !== target;
      const distance = span.travel * t * t * (3 - 2 * t);
      for (let j = span.start; j < span.end; j++) position.setZ(j, positions[3 * j + 2] + distance);
      position.addUpdateRange(span.start * 3, (span.end - span.start) * 3);
      position.needsUpdate = true;
    }
    return moving;
  }
  // Keep one draw. Only intersect triangles of bottles on the ray, including
  // their entire pull path so the moving neck remains selectable.
  const bounds = spans.map(({ start, end, travel }) => {
    const box = new Box3().setFromArray(position.array.subarray(start * 3, end * 3));
    box.max.z += travel;
    return box;
  });
  // A tall rack's bounding sphere reaches behind the Front camera even
  // when all bottles are outside the view. Test the swept box in rack space.
  const rackBounds = bounds.reduce((box, bottle) => box.union(bottle), new Box3());
  const projection = new Matrix4(), frustum = new Frustum();
  function inView(camera: Camera, world: Matrix4) {
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(world);
    return frustum.setFromProjectionMatrix(projection).intersectsBox(rackBounds);
  }
  const inverse = new Matrix4(),
    local = new Ray();
  function raycast(this: Mesh, raycaster: Raycaster, hits: Intersection[]) {
    local.copy(raycaster.ray).applyMatrix4(inverse.copy(this.matrixWorld).invert());
    const { start, count } = geometry.drawRange;
    try {
      for (const [i, box] of bounds.entries()) {
        if (!local.intersectsBox(box)) continue;
        geometry.setDrawRange(spans[i].firstIndex, spans[i].count);
        Mesh.prototype.raycast.call(this, raycaster, hits);
      }
    } finally {
      geometry.setDrawRange(start, count);
    }
  }
  return { geometry, spans, select, raycast, inView };
}
