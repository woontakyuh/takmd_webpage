import { test } from 'node:test';
import assert from 'node:assert/strict';
import { floorHeight, garmentCenter, garmentFront, railDepth, railHeight, storageShelf } from './officePlan';
import { garmentPose } from './wardrobeMotion';

test('side-hung clothes clear the back panel and lifted hooks stay below the storage shelf', () => {
  const rest = garmentPose(0), front = garmentPose(1);
  assert.equal(garmentFront - rest.z, railDepth);
  assert.equal(railHeight - floorHeight, 1.70);
  assert.ok(garmentCenter - .435 > .15);
  assert.equal(garmentFront - front.z, garmentFront);
  assert.ok(rest.yaw === 0 && front.yaw === -Math.PI/2);
  assert.ok(railDepth + .275 < 3.274);
  for (let f = 0; f <= 100; f++) {
    const { z, y, yaw } = garmentPose(f / 100);
    const reach = Math.abs(Math.cos(yaw)) * .275 + Math.abs(Math.sin(yaw)) * .15;
    assert.ok(garmentFront - z + reach < 3.274);
    assert.ok(railHeight + y + .035 < storageShelf - .030);
    if (z > rest.z && garmentFront - z > railDepth - .05) assert.ok(y > .045);
    if (Math.abs(yaw) > .01) assert.ok(garmentFront - z + reach < railDepth);
    assert.ok(z >= rest.z && z <= front.z);
  }
});
