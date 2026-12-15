import { Box3, Vector3 } from 'three';
import type { DirectionalLight, SpotLight } from 'three';
import { ROOM } from './config';

export const SHADOW_SIZE = 2048;

const [width, thickness, depth] = ROOM.platform.size;
const [, floorY, centerZ] = ROOM.platform.position;
const enclosure = new Box3(
  new Vector3(-width / 2 - .08, floorY - thickness / 2, centerZ - depth / 2 - .08),
  new Vector3(width / 2 + .08, ROOM.architecture.height + .1, centerZ + depth / 2 + .08),
);

export function fitRoomShadow(light: DirectionalLight) {
  light.updateWorldMatrix(true, false);
  light.target.updateWorldMatrix(true, false);
  const { shadow } = light;
  const { camera } = shadow;
  shadow.updateMatrices(light);
  const bounds = enclosure.clone().applyMatrix4(camera.matrixWorldInverse).expandByScalar(.04);
  camera.left = bounds.min.x;
  camera.right = bounds.max.x;
  camera.bottom = bounds.min.y;
  camera.top = bounds.max.y;
  camera.near = Math.max(.01, -bounds.max.z);
  camera.far = -bounds.min.z;
  camera.updateProjectionMatrix();
  const texel = Math.max(camera.right - camera.left, camera.top - camera.bottom) / SHADOW_SIZE;
  shadow.normalBias = texel * 1.35;
  shadow.bias = -.12 * texel / (camera.far - camera.near);
  shadow.radius = 2.15;
}

export function updateSpotShadow(light: SpotLight) {
  const shadow = light.shadow;
  const active = light.intensity > 0 || !shadow.map;
  const needsRefresh = active && !shadow.autoUpdate;
  shadow.autoUpdate = active;
  return needsRefresh;
}
