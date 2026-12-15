import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { sofaVariant } from './LoungeSofa';
import { ROOM } from './config';

for (const id of ['A', 'B', 'C'] as const) {
  test('low sofa ' + id + ' stays inside the approved footprint', () => {
    const bounds = new Box3();
    for (const part of Object.values(sofaVariant(id))) {
      part.computeBoundingBox();
      bounds.union(part.boundingBox!);
      part.dispose();
    }
    assert.ok(bounds.max.y * .91 + ROOM.sofa.position[1] <= .75);
    assert.ok(Math.max(-bounds.min.x, bounds.max.x) < .804);
    assert.ok(Math.max(-bounds.min.z, bounds.max.z) < .448);
  });
}
