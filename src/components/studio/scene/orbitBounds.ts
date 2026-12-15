import { MathUtils, Vector3 } from 'three';
import { ROOM } from './config';
import { AR3A } from './AR3aLayout';
import { ampPosition, speakerHalfSpan } from './officePlan';

const { leftX, farZ, height } = ROOM.architecture;
const [width, , depth] = ROOM.platform.size;
const front = ROOM.platform.position[2] - depth / 2;

const cameraMin = new Vector3(leftX + .16, .08, -11);
const cameraMax = new Vector3(2.52, 8, farZ - .56);
const targetMin = new Vector3(leftX + .08, .18, front);
const targetMax = new Vector3(width / 2, height, farZ - .14);

export const orbitLimits = {
  minDistance: .08, maxDistance: 15, minPolarAngle: .000001, maxPolarAngle: Math.PI * .65,
} as const;

function rayScale(origin: number, delta: number, min: number, max: number) {
  if (delta === 0) return Infinity;
  return ((delta < 0 ? min : max) - origin) / delta;
}

const [musicX, musicY, musicZ] = ROOM.music.position;
const clearance = .08;
const musicStop = musicZ - .25 - clearance;
const stereoStop = ROOM.stereo.position[2] - .28 - clearance;
const stereoBlend = .05;
const musicBlend = .08;
function avoidAudioWall(position: Vector3, target: Vector3) {
  if (position.z <= musicStop) return;
  const { x, y } = position;
  const stereoEdge = Math.min(Math.max(Math.abs(x) - .76, y - .89),
    Math.max(Math.abs(Math.abs(x) - speakerHalfSpan) - .23, y - .0185 - AR3A.stand - AR3A.height));
  const ampEdge = Math.max(Math.abs(x - ampPosition[0]) - .38, y - ampPosition[1] - 1.04);
  const guitarEdge = Math.max(Math.abs(x - musicX) - .27, y - musicY - 1.112);
  const stop = Math.min(
    ampPosition[2] - .4 - clearance + Math.max(0, ampEdge - clearance) * 3,
    stereoStop + (cameraMax.z - stereoStop) * Math.max(0, stereoEdge - clearance) / stereoBlend,
    musicStop + (cameraMax.z - musicStop) * Math.max(0, guitarEdge - clearance) / musicBlend,
  );
  if (position.z <= stop) return;
  // Keep a front-facing inspection target pinned. When looking back into
  // the room, translate the pair so the eye never crosses its target.
  if (position.z >= target.z) {
    target.z -= position.z - stop;
    position.z = stop;
  } else position.z = Math.min(stop, target.z - orbitLimits.minDistance);
}

const seats = [
  [ROOM.sofa.position, .801, .446, .82],
  [ROOM.lounge.position, .54, .55, .86],
  [ROOM.ottoman.position, .42, .41, .46],
  [ROOM.table.position, .63, .45, .39],
] as const;

function avoidSeats(eye: Vector3, target: Vector3) {
  for (const [[x, , z], halfX, halfZ, top] of seats) {
    const edge = Math.max(Math.abs(x - eye.x) - halfX, Math.abs(z - eye.z) - halfZ);
    if (edge > .2 || eye.y >= top + clearance) continue;
    const lift = Math.max(0, (top + clearance) * (1 - MathUtils.smoothstep(edge, clearance, .2)) - eye.y);
    if (eye.y <= target.y && eye.y + lift >= target.y - .08) target.y += lift;
    eye.y += lift;
  }
}

export function constrainOrbit(position: Vector3, target: Vector3, inspecting = false): void {
  const inside = position.z > -farZ + .12;
  if (inside && position.y > 2.65) position.y = 2.65;
  if (position.z < -farZ + .26 && target.z < position.z) {
    const correction = -farZ + .26 - position.z;
    position.z += correction;
    target.z += correction;
  }
  const shelfLimit = inspecting && target.x < -2.28 && position.y > .79 ? -2.46 : -2.19;
  const limit = position.z > 2.26 || position.z < -3.26 || position.y > 3.13 ? cameraMin.x : shelfLimit;
  const x = position.x - target.x;
  const y = position.y - target.y;
  const z = position.z - target.z;
  target.clamp(targetMin, targetMax);
  const radius = Math.sqrt(x * x + y * y + z * z);
  if (!radius) {
    position.copy(target).clamp(cameraMin, cameraMax);
    position.x = Math.max(position.x, limit);
    target.copy(position);
    position.z -= orbitLimits.minDistance;
    avoidAudioWall(position, target);
    avoidSeats(position, target);
    return;
  }
  if (x < 0) target.x = Math.max(target.x, limit - x / radius * orbitLimits.minDistance);
  if (x > 0) target.x = Math.min(target.x, cameraMax.x - x / radius * orbitLimits.minDistance);
  if (z > 0) target.z = Math.min(target.z, cameraMax.z - z / radius * orbitLimits.minDistance);
  // Translate a panned pair together, then shorten only along the viewing ray.
  const scale = Math.min(
    MathUtils.clamp(radius, orbitLimits.minDistance, orbitLimits.maxDistance) / radius,
    rayScale(target.x, x, limit, cameraMax.x),
    rayScale(target.y, y, cameraMin.y, cameraMax.y),
    rayScale(target.z, z, cameraMin.z, cameraMax.z),
  );
  position.set(target.x + x * scale, target.y + y * scale, target.z + z * scale);
  const stopX = position.z > 2.26 || position.z < -3.26 || position.y > 3.13 ? cameraMin.x : shelfLimit;
  if (position.x < stopX) {
    if (target.x >= position.x) target.x -= position.x - stopX;
    position.x = stopX;
  }
  if (position.z > cameraMax.z) {
    target.z -= position.z - cameraMax.z;
    position.z = cameraMax.z;
  }
  avoidAudioWall(position, target);
  avoidSeats(position, target);
}
