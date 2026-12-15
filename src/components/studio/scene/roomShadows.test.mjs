import { test, expect } from 'bun:test';
import { Box3, DirectionalLight, Mesh, SpotLight, Vector3, WebGLRenderTarget } from 'three';
import { ROOM } from './config';
import { fitRoomShadow, inheritBatchShadows, shadowCasterCount, SHADOW_SIZE, updateSpotShadow } from './roomShadows';

test('batching the five lounge cushions preserves the static shadow count', () => {
  const cushions = Array.from({ length: 5 }, () => Object.assign(new Mesh(), { castShadow: true, receiveShadow: true }));
  const batch = new Mesh();
  inheritBatchShadows(batch, cushions);
  expect(batch.receiveShadow).toBe(true);
  expect(shadowCasterCount(batch)).toBe(5);
  expect(shadowCasterCount(cushions[0])).toBe(1);
  batch.castShadow = false;
  expect(shadowCasterCount(batch)).toBe(0);
});

test('room shadow fits window and enclosure at grazing, overhead and oblique sunlight', () => {
  const sun = new DirectionalLight();
  const { camera } = sun.shadow;
  const { leftX, window } = ROOM.architecture;
  const corners = [];
  for (const x of [-2.88, 2.88]) for (const y of [-.085, 3.3]) for (const z of [-3.48, 3.48]) {
    corners.push(new Vector3(x, y, z));
  }
  for (const y of [window.top, window.bottom]) for (const side of [-1, 1]) {
    corners.push(new Vector3(leftX, y, window.centerZ + side * window.width / 2));
  }
  expect(SHADOW_SIZE).toBe(2048);
  for (const dir of [[-1, .01, 0], [-.9, .6, .3], [-.8, .3, -.65], [0, 1, 0], [1, -.1, .5]]) {
    sun.position.set(...dir).normalize().multiplyScalar(10);
    fitRoomShadow(sun);
    sun.shadow.updateMatrices(sun);
    const clip = new Box3().setFromPoints(corners.map(point => point.clone().project(camera)));
    for (const axis of ['x', 'y', 'z']) {
      expect(clip.min[axis]).toBeGreaterThan(-1);
      expect(clip.max[axis]).toBeLessThan(1);
      expect(clip.max[axis] - clip.min[axis]).toBeGreaterThan(1.92);
    }
    expect(camera.near).toBeGreaterThan(4);
    expect(camera.far).toBeLessThan(16);
    expect(sun.shadow.normalBias).toBeLessThan(.007);
    expect(sun.shadow.bias).toBeLessThan(0);
    expect(sun.shadow.radius).toBeGreaterThan(1);
  }
});

test('unlit spots keep a valid PCF map and refresh once when switched back on', () => {
  const light = new SpotLight();
  light.castShadow = true;
  light.intensity = 0;
  updateSpotShadow(light);
  expect(light.shadow.autoUpdate).toBe(true);
  const map = new WebGLRenderTarget(1, 1);
  light.shadow.map = map;
  expect(updateSpotShadow(light)).toBe(false);
  expect(light.shadow.autoUpdate).toBe(false);
  light.intensity = 1;
  expect(updateSpotShadow(light)).toBe(true);
  expect(updateSpotShadow(light)).toBe(false);
  expect(light.shadow.autoUpdate).toBe(true);
  expect(light.shadow.map).toBe(map);
  expect(light.castShadow).toBe(true);
  light.dispose();
});
