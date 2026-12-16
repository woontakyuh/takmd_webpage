import { Box3, MathUtils, Vector3 } from 'three';
import type { Object3D } from 'three';
import { outsideSample } from './officeFinishes';
import { ROOM, WALL_TV } from './config';
import { AR3A, AR3A_PAIR } from './AR3aLayout';
import { ampPosition, guitarPosition, lampX, lampZ, library } from './officePlan';
import { divisions } from './shelfLayout';

const { leftX, farZ, height } = ROOM.architecture;
const guard = .08;
const soffit = height - .19;
const interiorTop = soffit - .28;
const rearLimit = -farZ + .26;
const rightLimit = -leftX - 3 * guard;
const tvLimit = ROOM.gallery.position[2] - WALL_TV.depth / 2 - guard;
const shelfFront = library.position[0] - (3.08 - .404 / 2);
const wall = leftX + 2 * guard;
const shelf = shelfFront + guard + .03;
const [width, , depth] = ROOM.platform.size;
const targetMin = new Vector3(leftX + guard, .18, -depth / 2);
const targetMax = new Vector3(width / 2, height, farZ - .14);
export const orbitLimits = {
  minDistance: .08, maxDistance: 15, minPolarAngle: .000001, maxPolarAngle: Math.PI * .65,
} as const;

function box([x, y, z]: readonly number[], w: number, h: number, d: number) {
  return new Box3(new Vector3(x - w/2, y, z - d/2), new Vector3(x + w/2, y + h, z + d/2));
}

// The plan gives a safe initial volume while the meshes are loading.
function volumes() {
  return new Map([
    ['Florence Knoll Relaxed two-seater', box(ROOM.sofa.position, 1.6, .724, .889)],
    ['Eames lounge chair', box(ROOM.lounge.position, .94, .86, .98)],
    ['Eames ottoman', box(ROOM.ottoman.position, .7, .46, .61)],
    ['Noguchi coffee table', box(ROOM.table.position, 1.26, .37, .89)],
    ['Desk chair', box([ROOM.chair.position[0], 0, ROOM.chair.position[2] - .26], .58, 1.12, .13)],
    ['28 mm continuous laminate', box([ROOM.desk.position[0], 0, ROOM.desk.position[2] - ROOM.desk.centerZ], ROOM.desk.width, ROOM.desk.height, ROOM.desk.depth)],
    ['Folded monitor arm', box([ROOM.monitor.position[0] + .2, ROOM.monitor.position[1], ROOM.monitor.position[2] + .12], .5, .35, .2)],
    ['Monitor display and ScreenBar', box(ROOM.monitor.position, .718, .49, .15)],
    ['Approach Fender Stratocaster', box(guitarPosition, .51, 1.12, .43)],
    ['Fender 65 Deluxe Reverb amplifier', box(ampPosition, .63, .45, .59)],
    ['Vintage stereo', box([0,0,ROOM.stereo.position[2]], 2.02, .86, .56)],
    ...AR3A_PAIR.map(s => ['AR-3a ' + s.channel, box(s.position, AR3A.width, AR3A.stand + AR3A.height, AR3A.depth)] as const),
  ] as [string, Box3][]);
}
const fallback = volumes();
export function measureOrbitVolumes(scene: Object3D) {
  const result = volumes();
  scene.updateWorldMatrix(true, true);
  for (const [name, bounds] of result) {
    const object = scene.getObjectByName(name);
    if (!object) continue;
    const measured = new Box3().setFromObject(object);
    if (measured.isEmpty()) continue;
    bounds.copy(measured);
    // Only the backrest reaches eye level above the seat.
    if (name === 'Desk chair') bounds.max.z = ROOM.chair.position[2] - .14;
  }
  return result;
}

const direction = new Vector3();
const unclipped = new Vector3();
const blend = (d: number, margin: number) => 1 - MathUtils.smoothstep(d, guard, guard + margin);
const clamp = MathUtils.clamp;

export function constrainOrbit(eye: Vector3, target: Vector3, inspecting = false, outside = false, bounds = fallback, translated = false, inside = outsideSample === 'inside') {
  if (inside) outside = false;
  direction.subVectors(eye, target);
  if (!direction.lengthSq()) direction.set(0, 0, -1);
  direction.setLength(clamp(eye.distanceTo(target), orbitLimits.minDistance, orbitLimits.maxDistance));
  if (!translated) target.clamp(targetMin, targetMax);
  eye.copy(target).add(direction);
  unclipped.copy(eye);
  // The open-roof overview can pass above the walls. The cutaway only opens
  // behind the desk while looking into the room, never towards the river.
  const above = outside ? MathUtils.smoothstep(eye.y, height, height + 1.1) : 0;
  const rear = inside ? 0 : MathUtils.smoothstep(-direction.z / direction.length(), 0, .55);
  eye.z = clamp(eye.z, MathUtils.lerp(rearLimit, -depth * 1.6, rear), tvLimit + above * depth);
  const end = Math.max(divisions[0] - eye.z, eye.z - divisions[divisions.length-1]);
  const inset = inspecting ? MathUtils.smoothstep(eye.y, .79, .94) : 0;
  const front = MathUtils.lerp(shelf, shelfFront - .16, inset);
  const limit = MathUtils.lerp(wall, front, blend(end, .22));
  eye.x = clamp(eye.x, limit - above * width, rightLimit + above * width);
  eye.y = clamp(eye.y, guard, outside ? height * 3 : interiorTop);
  for (const [name, b] of bounds) {
    const dx = Math.max(b.min.x-eye.x, eye.x-b.max.x);
    const dz = Math.max(b.min.z-eye.z, eye.z-b.max.z);
    if (name.startsWith('AR-3a') || name.includes('Fender') || name === 'Vintage stereo') {
      const weight = blend(dx, .24) * blend(eye.y-b.max.y, .21);
      eye.z = Math.min(eye.z, MathUtils.lerp(tvLimit + above*depth,b.min.z-guard,weight));
    } else {
      const clearance = b.max.y + guard;
      eye.y = Math.max(eye.y, guard + (clearance - guard) * blend(Math.max(dx,dz), .34));
    }
  }
  // Move the pivot with the eye, so contact never rolls or pitches the view.
  target.add(unclipped.subVectors(eye, unclipped));
}

// Free translations can move the orbit pivot beyond the room. Only the eye
// collides. Substeps keep a large pointer delta from skipping a lamp or wall.
const next = new Vector3();
const pivot = new Vector3();
const lamps = [-lampX,lampX].map(x => box([x,0,lampZ],.45,1.86,.45).expandByScalar(guard));
export function translateView(eye: Vector3, target: Vector3, delta: Vector3, bounds = fallback,
  outside = false, inspecting = false) {
  const steps = Math.max(1, Math.ceil(delta.length() / .08));
  for (let i=0; i<steps; i++) {
    next.copy(eye).addScaledVector(delta, 1/steps);
    // Permit a return from an authored cutaway, never a walk through glass.
    if (!outside || eye.y < height) next.z = Math.max(next.z, Math.min(eye.z, rearLimit));
    pivot.copy(target).sub(eye).add(next);
    constrainOrbit(next,pivot,inspecting,outside,bounds,true);
    for (const lamp of lamps) {
      if (!lamp.containsPoint(next) || lamp.containsPoint(eye)) continue;
      for (const axis of ['x','y','z'] as const) {
        if (eye[axis] < lamp.min[axis]) next[axis] = lamp.min[axis] - 1e-6;
        if (eye[axis] > lamp.max[axis]) next[axis] = lamp.max[axis] + 1e-6;
      }
    }
    target.add(next.sub(eye));
    eye.add(next);
  }
}
