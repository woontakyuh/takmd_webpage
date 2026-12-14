import { MathUtils, Vector3 } from 'three';
import { ROOM } from './config';

const { leftX, farZ, height } = ROOM.architecture;
const [width, , depth] = ROOM.platform.size;
const front = ROOM.platform.position[2] - depth / 2;

// The solid walls are 8 cm thick. Leave room for the near plane and a minimum
// orbit between the target and the camera. Front, right and roof are open.
const cameraMin = new Vector3(leftX + .10, .08, -11);
const cameraMax = new Vector3(10, 8, farZ - .06);
const targetMin = new Vector3(leftX + .20, .18, front);
const targetMax = new Vector3(width / 2, height, farZ - .14);

export const orbitLimits = {
  minDistance: .08, maxDistance: 15, minPolarAngle: .000001, maxPolarAngle: Math.PI * .65,
} as const;

function rayScale(origin: number, delta: number, min: number, max: number) {
  if (delta === 0) return Infinity;
  return ((delta < 0 ? min : max) - origin) / delta;
}

export function constrainOrbit(position: Vector3, target: Vector3): void {
  const x = position.x - target.x;
  const y = position.y - target.y;
  const z = position.z - target.z;
  target.clamp(targetMin, targetMax);
  const radius = Math.sqrt(x * x + y * y + z * z);
  if (!radius) {
    position.copy(target);
    position.z -= orbitLimits.minDistance;
    return;
  }
  // Translate a panned pair together, then shorten only along the viewing ray.
  const scale = Math.min(
    MathUtils.clamp(radius, orbitLimits.minDistance, orbitLimits.maxDistance) / radius,
    rayScale(target.x, x, cameraMin.x, cameraMax.x),
    rayScale(target.y, y, cameraMin.y, cameraMax.y),
    rayScale(target.z, z, cameraMin.z, cameraMax.z),
  );
  position.set(target.x + x * scale, target.y + y * scale, target.z + z * scale);
}
