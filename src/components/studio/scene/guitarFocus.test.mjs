import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, MeshLambertMaterial, MeshStandardMaterial, NoBlending, NormalBlending } from 'three';
import { guitarDetailUrl, guitarMix, setDetailOpacity } from './guitarFocus';
import { diffusePass } from './diffusePass';
import { GUITAR_MODEL } from './loungeAssets';

test('a phone or low rendering tier uses the smaller inspection model', () => {
  assert.equal(GUITAR_MODEL, '/studio/lounge/stratocaster-room.glb');
  for (const tier of ['low', 'mid', 'high']) {
    assert.equal(guitarDetailUrl(true, tier), '/studio/lounge/stratocaster-detail-phone.glb');
    assert.equal(guitarDetailUrl(false, tier), tier === 'low'
      ? '/studio/lounge/stratocaster-detail-phone.glb' : '/studio/lounge/stratocaster-detail.glb');
  }
});

test('focus fade reverses from its current frame and clamps slow frames without overshooting', () => {
  const first = guitarMix(0, true, false, .8);
  assert.ok(first > 0 && first < .2);
  const second = guitarMix(first, true, false, .02);
  assert.ok(second > first);
  assert.ok(Math.abs(guitarMix(second, false, false, .02) - first) < 1e-6);
  let value = second;
  for (let i = 0; i < 20; i++) value = guitarMix(value, true, false, .02);
  assert.equal(value, 1);
  for (let i = 0; i < 20; i++) value = guitarMix(value, false, false, .02);
  assert.equal(value, 0);
  assert.equal(guitarMix(0, true, true, 0), 1);
  assert.equal(guitarMix(1, false, true, 0), 0);
});

test('only the fully visible inspection mesh writes depth', () => {
  const material = new MeshStandardMaterial();
  for (const mix of [0, .25, .5, .75, 1, .75, .5, .25, 0]) {
    setDetailOpacity(material, mix);
    assert.equal(material.opacity, mix ** 2 * (3 - 2 * mix));
    assert.equal(material.transparent, mix < 1);
    assert.equal(material.blending, mix < 1 ? NormalBlending : NoBlending);
    assert.equal(material.depthWrite, mix === 1);
  }
  material.dispose();
});

test('low-tier rendering preserves the authored guitar shader while simplifying ordinary materials', () => {
  const pass = diffusePass();
  const geometry = new BoxGeometry();
  const finish = new MeshStandardMaterial();
  finish.userData.keepPhysicalFinish = true;
  const ordinary = new MeshStandardMaterial();
  const mesh = new Mesh(geometry, [finish, ordinary]);
  pass.apply(mesh);
  assert.equal(mesh.material[0], finish);
  assert.ok(mesh.material[1] instanceof MeshLambertMaterial);
  pass.restore();
  assert.equal(mesh.material[1], ordinary);
  pass.dispose();
  finish.dispose();
  ordinary.dispose();
  geometry.dispose();
});
