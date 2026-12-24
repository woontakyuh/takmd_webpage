import { expect, test } from 'bun:test';
import { Color, Mesh, MeshStandardMaterial, PlaneGeometry, Texture } from 'three';
import { diffusePass } from './diffusePass';
import { demandFrames, gestureWindow } from './frameCadence';
import { tierDensity, trackTier } from './renderTier';

test('a full calibration window over 50 ms drops one tier', () => {
  const tick = trackTier('high');
  for (let i = 0; i < 41; ++i) expect(tick(60, false)).toBe('high');
  expect(tick(60, false)).toBe('mid');
});

test('low pass preserves textures, emissive updates and the original material on return', () => {
  const source = new MeshStandardMaterial({
    map: new Texture(), aoMap: new Texture(), emissiveMap: new Texture(), transparent: true, opacity: .8,
  });
  const mesh = new Mesh(new PlaneGeometry(), source);
  const pass = diffusePass();
  pass.apply(mesh);
  expect(mesh.material.map).toBe(source.map);
  expect(mesh.material.aoMap).toBe(source.aoMap);
  expect(mesh.material.emissiveMap).toBe(source.emissiveMap);
  const shader = { uniforms: {}, fragmentShader: '#include <aomap_fragment>' };
  mesh.material.onBeforeCompile(shader);
  expect(shader.uniforms.displayPanel.value).toBe(false);
  expect(shader.fragmentShader).toBe('#include <aomap_fragment>');
  const tint = mesh.material.color.clone();
  expect(tint.r).toBeGreaterThan(tint.b);
  expect(mesh.material.opacity).toBe(.8);
  pass.restore();
  expect(mesh.material).toBe(source);
  source.emissive = new Color('red');
  // The flip clock replaces both canvases on a tick. Neither can keep
  // pointing to a disposed texture when the clock comes back into view.
  source.map = new Texture();
  source.emissiveMap = new Texture();
  pass.apply(mesh);
  expect(mesh.material.map).toBe(source.map);
  expect(mesh.material.emissiveMap).toBe(source.emissiveMap);
  expect(mesh.material.emissive.equals(source.emissive)).toBe(true);
  expect(mesh.material.color.equals(tint)).toBe(true);
  expect(source.color.getHex()).toBe(0xffffff);
  pass.restore();
  source.dispose();
  pass.dispose();
});

test('slow frames restore full Retina density in one draw with a stuck pointer', () => {
  let now = 0;
  let next;
  const input = gestureWindow(() => now);
  const clock = { requestAnimationFrame(callback) { next = callback; return 1; }, cancelAnimationFrame() {} };
  const frames = [];
  const loop = demandFrames(delta => {
    frames.push([delta, tierDensity('low', 393 * 852, 3, input.moving)]);
    if (input.moving) loop.wake();
  }, clock);
  input.input('pointerdown', 1, true);
  loop.wake();
  next(now);
  now = 246;
  next(now);
  expect(frames).toEqual([[1 / 60, 1.25], [.05, 2]]);
});
