import { expect, test } from 'bun:test';
import { Color, Mesh, MeshStandardMaterial, PlaneGeometry, Texture } from 'three';
import { diffusePass } from './diffusePass';
import { refineDensity } from './frameCadence';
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

test('one refinement step per frame reaches even fractional resting DPR without overshooting', () => {
  for (const [resting, steps] of [[1, [.75, 1]], [1.15, [.75, 1, 1.15]], [2, [.75, 1, 1.5, 2]]]) {
    let density = .5;
    for (const expected of steps) {
      density = refineDensity(density, resting);
      expect(density).toBe(expected);
    }
    expect(refineDensity(density, resting)).toBe(resting);
  }
});
