import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { barView, guitarPosition, plan, speakerHalfSpan } from './officePlan';
import { doorAngle, doorStep, hinge } from './vitrineMotion';

test('the door can reverse mid-swing and settles exactly, including reduced motion', () => {
  let p = doorStep(0, true, .05, false);
  assert.ok(p > 0 && p < 1);
  assert.equal(doorStep(p, false, .05, false), 0);
  for (let i = 0; i < 40; i++) p = doorStep(p, true, 1 / 60, false);
  assert.equal(p, 1);
  assert.equal(doorStep(p, false, 0, true), 0);
  assert.equal(doorStep(0, true, 0, true), 1);
});

test('the full glass sweep and handle clear the guitar, speaker and shelf lips', () => {
  const [x, , z] = plan.barCenter;
  for (let i = 0; i <= 102; ++i) {
    const angle = doorAngle * i / 102;
    for (const [u,v] of [[0,-.005],[.366,-.003],[.366,.003],[.345,.017],[.335,.017]]) {
      const localX = hinge[0] + u * Math.cos(angle) + v * Math.sin(angle);
      const localZ = hinge[2] - u * Math.sin(angle) + v * Math.cos(angle);
      assert.ok(x - localX > speakerHalfSpan + .22);
      assert.ok(z - localZ > guitarPosition[2] + .19);
      assert.ok(localZ > .187);
    }
  }
});

test('all shelves remain above the mobile card and clear of the desktop card', () => {
  for (const [w,h] of [[393,852],[375,812],[1440,900],[815,440]]) {
    const phone = w < 760, view = barView(phone);
    const camera = new PerspectiveCamera(phone ? 70 : 49, w / h);
    camera.position.fromArray(view.position);
    camera.lookAt(...view.target);
    camera.updateMatrixWorld();
    for (const x of [-.19,.19]) for (const y of [.098,1.57]) for (const z of [0,.17]) {
      const point = new Vector3(...plan.barCenter).add(new Vector3(x,y,-z)).project(camera);
      assert.ok(point.y < 1 && point.y > (phone ? -.39 : -1));
      assert.ok(point.x > (phone ? -1 : -.22) && point.x < 1);
    }
  }
});
