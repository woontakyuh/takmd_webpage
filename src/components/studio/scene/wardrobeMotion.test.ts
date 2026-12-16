import { test } from 'node:test';
import assert from 'node:assert/strict';
import { garmentPose, railDepth } from './wardrobeMotion';

test('side-hung clothes clear the back panel and lifted hooks stay below the upper cabinet', () => {
  const rest = garmentPose(0), front = garmentPose(1);
  assert.equal(2.30 - rest.z, railDepth);
  assert.ok(rest.yaw === 0 && front.yaw === -Math.PI/2);
  assert.ok(railDepth + .275 < 3.274);
  for (let f = 0; f <= 100; f++) {
    const { z, y, yaw } = garmentPose(f / 100);
    const reach = Math.abs(Math.cos(yaw)) * .275 + Math.abs(Math.sin(yaw)) * .15;
    assert.ok(2.30 - z + reach < 3.274);
    assert.ok(2.25 + y + .035 < 2.37);
    if (Math.abs(yaw) > .01) assert.ok(2.30 - z + reach < railDepth);
    assert.ok(z >= rest.z && z <= front.z);
  }
});
