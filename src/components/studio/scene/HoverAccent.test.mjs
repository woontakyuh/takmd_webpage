import { expect, test } from 'bun:test';
import { Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial } from 'three';
import { createAccentPass } from './HoverAccent.ts';

test('hover only changes target uniforms and restores the latest frame values', () => {
  const scene = new Group(), target = new Group();
  const shared = new MeshStandardMaterial();
  const screen = new MeshStandardMaterial({ emissive: '#cafeba', emissiveIntensity: .25 });
  const body = new MeshLambertMaterial({ color: '#ababab' });
  const glass = new MeshBasicMaterial({ transparent: true, opacity: .075 });
  const hit = new MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false });
  const finishes = [shared, screen, body, glass, hit];
  const mesh = new Mesh(undefined, finishes);
  scene.add(target, new Mesh(undefined, shared));
  target.add(mesh, new Mesh(undefined, screen));
  const accent = createAccentPass();
  const snapshot = () => finishes.map(m => [m.id, m.version, m.visible, m.opacity, ...m.color.toArray(),
    ...('emissive' in m ? [...m.emissive.toArray(), m.emissiveIntensity] : [])]);
  for (const intensity of [.25, .67, 0]) {
    screen.emissiveIntensity = intensity;
    const before = snapshot();
    accent.apply(target);
    const during = snapshot();
    expect(mesh.material).toBe(finishes);
    expect(shared.emissive.getHex()).toBe(0);
    expect(during[0]).toEqual(before[0]);
    expect(during[4]).toEqual(before[4]);
    for (const i of [1,2,3]) expect(during[i]).not.toEqual(before[i]);
    accent.restore();
    expect(snapshot()).toEqual(before);
  }
});

test('reading and hover unwind independently without changing a material or hidden surface', () => {
  const target = new Group(), paper = new MeshStandardMaterial(), hidden = new Mesh();
  hidden.visible = false;
  target.add(new Mesh(undefined, paper), hidden);
  const pass = createAccentPass();
  pass.apply(target, true);
  const reading = paper.emissive.clone();
  pass.apply(target);
  expect(paper.emissive.r).toBeGreaterThan(reading.r);
  expect(hidden.material.color.getHex()).toBe(0xffffff);
  pass.restore();
  expect(paper.emissive.getHex()).toBe(0);
});
