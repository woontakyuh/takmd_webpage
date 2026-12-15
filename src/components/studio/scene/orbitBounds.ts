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
}
