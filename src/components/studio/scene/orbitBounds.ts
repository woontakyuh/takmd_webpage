import { MathUtils, Vector3 } from 'three';
import { ROOM } from './config';

const { leftX, farZ, height } = ROOM.architecture;
const [width, , depth] = ROOM.platform.size;
const front = ROOM.platform.position[2] - depth / 2;

// Allow for the Royal System cabinet fronts (z=2.877), projecting doors and
// the credenza (x=-2.2335). Targets can still point at the wall behind them.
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

// Keep the eye clear of the console, angled grilles, amp and guitar. Blend
// back to the shelf stop at each edge to avoid jumps when panning.
const [musicX, musicY, musicZ] = ROOM.music.position;
const clearance = .08;
const musicStop = musicZ - .17 - clearance;
const stereoStop = ROOM.stereo.position[2] - .24 - clearance;
const stereoBlend = .05;
const musicBlend = .12;
function avoidAudioWall(position: Vector3, target: Vector3) {
  if (position.z <= musicStop) return;
  const { x, y } = position;
  const stereoEdge = Math.max(Math.abs(x) - 1.26, y - .89);
  const rackEdge = Math.max(Math.abs(x + .512) - .18, y - 1.19);
  const ampEdge = Math.max(Math.abs(x - musicX) - .576, y - musicY - .53);
  const guitarEdge = Math.max(Math.abs(x - musicX - .386) - .19, y - musicY - 1.112);
  const stop = Math.min(
    stereoStop + (cameraMax.z - stereoStop) * Math.max(0, Math.min(stereoEdge, rackEdge) - clearance) / stereoBlend,
    musicStop + (cameraMax.z - musicStop) * Math.max(0, Math.min(ampEdge, guitarEdge) - clearance) / musicBlend,
  );
  if (position.z <= stop) return;
  // Keep a front-facing inspection target pinned. When looking back into
  // the room, translate the pair so the eye never crosses its target.
  if (position.z >= target.z) target.z -= position.z - stop;
  position.z = stop;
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
}
