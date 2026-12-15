import { MathUtils, Vector3 } from 'three';
import { ROOM } from './config';
import { AR3A } from './AR3aLayout';
import { AMP_BAY, GUITAR_OFFSET } from './shelfLayout';

const { leftX, farZ, height } = ROOM.architecture;
const [width, , depth] = ROOM.platform.size;
const front = ROOM.platform.position[2] - depth / 2;

const freeCameraMin = new Vector3(ROOM.credenza.position[0] + ROOM.credenza.depth / 2 + .10, .08, -11);
const shelfCameraMin = freeCameraMin.clone().setX(leftX + .20);
const cameraMax = new Vector3(10, 8, farZ - .56);
const targetMin = new Vector3(leftX + .20, .18, front);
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
const musicStop = musicZ - .17 - clearance;
const stereoStop = ROOM.stereo.position[2] - .24 - clearance;
const stereoBlend = .05;
const musicBlend = .12;
function avoidAudioWall(position: Vector3, target: Vector3) {
  if (position.z <= musicStop) return;
  const { x, y } = position;
  const stereoEdge = Math.min(Math.max(Math.abs(x) - .76, y - .89),
    Math.max(Math.abs(Math.abs(x) - 1.035) - .23, y - .0185 - AR3A.stand - AR3A.height));
  const ampEdge = Math.max(Math.abs(x - AMP_BAY.x) - .311, y - AMP_BAY.floor - .445);
  const guitarEdge = Math.max(Math.abs(x - musicX - GUITAR_OFFSET) - .19, y - musicY - 1.112);
  const stop = Math.min(
    AMP_BAY.ampZ - .161 - clearance + Math.max(0, ampEdge - clearance),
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
  const aboveCabinet = position.y > ROOM.credenza.position[1] + ROOM.credenza.height + .1;
  const cameraMin = inspecting && aboveCabinet && target.z > cameraMax.z ? shelfCameraMin : freeCameraMin;
  const x = position.x - target.x;
  const y = position.y - target.y;
  const z = position.z - target.z;
  target.clamp(targetMin, targetMax);
  const radius = Math.sqrt(x * x + y * y + z * z);
  if (!radius) {
    position.copy(target).clamp(cameraMin, cameraMax);
    target.copy(position);
    position.z -= orbitLimits.minDistance;
    avoidAudioWall(position, target);
    avoidSeats(position, target);
    return;
  }
  if (x < 0) target.x = Math.max(target.x, cameraMin.x - x / radius * orbitLimits.minDistance);
  if (z > 0) target.z = Math.min(target.z, cameraMax.z - z / radius * orbitLimits.minDistance);
  // Translate a panned pair together, then shorten only along the viewing ray.
  const scale = Math.min(
    MathUtils.clamp(radius, orbitLimits.minDistance, orbitLimits.maxDistance) / radius,
    rayScale(target.x, x, cameraMin.x, cameraMax.x),
    rayScale(target.y, y, cameraMin.y, cameraMax.y),
    rayScale(target.z, z, cameraMin.z, cameraMax.z),
  );
  position.set(target.x + x * scale, target.y + y * scale, target.z + z * scale);
  if (position.x < cameraMin.x) {
    target.x += cameraMin.x - position.x;
    position.x = cameraMin.x;
  }
  if (position.z > cameraMax.z) {
    target.z -= position.z - cameraMax.z;
    position.z = cameraMax.z;
  }
  avoidAudioWall(position, target);
  avoidSeats(position, target);
}
