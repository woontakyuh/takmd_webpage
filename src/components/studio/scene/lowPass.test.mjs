import { expect, test } from 'bun:test';
import { Color, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, Texture } from 'three';
import { diffusePass } from './diffusePass';
import { orbitGeometry } from './orbitGeometry';
import { trackTier } from './renderTier';

test('a full calibration window over 50 ms drops one tier', () => {
  const tick = trackTier('high');
  for (let i = 0; i < 41; ++i) expect(tick(60, false)).toBe('high');
  expect(tick(60, false)).toBe('mid');
});

test('low pass preserves textures, emissive updates and the original material on return', () => {
  const source = new MeshStandardMaterial({ map: new Texture(), transparent: true, opacity: .8 });
  const mesh = new Mesh(new PlaneGeometry(), source);
  const pass = diffusePass();
  pass.apply(mesh);
  expect(mesh.material.map).toBe(source.map);
  expect(mesh.material.opacity).toBe(.8);
  pass.restore();
  expect(mesh.material).toBe(source);
  source.emissive = new Color('red');
  pass.apply(mesh);
  expect(mesh.material.emissive.equals(source.emissive)).toBe(true);
  pass.restore();
  source.dispose();
  pass.dispose();
});

test('motion indices stay in range without mutating the full geometry', () => {
  const sphere = new SphereGeometry(.08, 48, 32);
  const indices = sphere.index.array.slice();
  const motion = orbitGeometry(sphere, 1);
  expect(motion.index.count).toBeLessThan(indices.length);
  expect(Math.max(...motion.index.array)).toBeLessThan(sphere.attributes.position.count);
  expect(sphere.index.array).toEqual(indices);
  sphere.attributes.position.normalized = true;
  expect(orbitGeometry(sphere, 1)).toBe(sphere);
});
