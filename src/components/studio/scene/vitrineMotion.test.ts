import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { onLibrary } from './officePlan';
import { cellarX } from './shelfLayout';
import { cellarPose, doorAngle, doorStep, hingeX, leafWidth } from './vitrineMotion';

test('the door can reverse mid-swing and settles exactly, including reduced motion', () => {
  let p = doorStep(0, true, 0.05, false);
  assert.ok(p > 0 && p < 1);
  assert.equal(doorStep(p, false, 0.05, false), 0);
  for (let i = 0; i < 40; i++) p = doorStep(p, true, 1 / 60, false);
  assert.equal(p, 1);
  assert.equal(doorStep(p, false, 0, true), 0);
  assert.equal(doorStep(0, true, 0, true), 1);
});

test('both wine leaves clear the stored necks and meet without crossing', () => {
  for (let step = 0; step <= 108; step++) {
    const a = (doorAngle * step) / 108;
    for (const u of [0, leafWidth]) {
      assert.ok(hingeX - u * Math.cos(a) > 0);
      assert.ok(0.193 + u * Math.sin(a) - 0.009 > -0.152 + 0.315);
    }
  }
});

test('the three ranks of each rack fit their inspection camera', () => {
  for (const [w, h] of [
    [393, 852],
    [375, 812],
    [1440, 900],
    [815, 440],
  ])
    for (const wine of [false, true]) {
      const view = cellarPose(wine, w / h);
      const c = new PerspectiveCamera(w < h ? 60 : 42, w / h);
      c.position.fromArray(view.position);
      c.lookAt(...view.target);
      c.updateMatrixWorld();
      for (const x of [-0.29, 0.29])
        for (const y of wine ? [0.31, 0.75] : [0.82, 2.09]) {
          const v = new Vector3(...onLibrary([cellarX + x, y, 2.96])).project(c);
          assert.ok(Math.abs(v.y) < 1 && Math.abs(v.x) < 1);
        }
    }
});
