import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { sofaVariant } from './LoungeSofa';
import { ROOM, WALL_TV } from './config';
import { AR3A, AR3A_PAIR } from './AR3aLayout';
import { entry, switchZ } from './officePlan';
import { divisions } from './shelfLayout';

for (const id of ['A', 'B', 'C'] as const) {
  test('low sofa ' + id + ' stays inside the approved footprint', () => {
    const bounds = new Box3();
    for (const part of Object.values(sofaVariant(id))) {
      part.computeBoundingBox();
      bounds.union(part.boundingBox!);
      part.dispose();
    }
    const back = bounds.max.y * .91 + ROOM.sofa.position[1];
    assert.ok(back <= .75);
    const deskFront = ROOM.desk.position[2] + ROOM.desk.depth / 2 - ROOM.desk.centerZ;
    assert.ok(ROOM.sofa.position[2] + bounds.min.z - deskFront >= 1.39);
    assert.ok(Math.min(1.2, ROOM.gallery.position[1] - WALL_TV.screenHeight / 2) - back > .45);
    assert.ok(Math.max(-bounds.min.x, bounds.max.x) < .804);
    assert.ok(Math.max(-bounds.min.z, bounds.max.z) < .448);
  });
}

test('latch-side wall plates clear the bookcase and the entire door swing clears the left speaker', () => {
  const jamb = entry.hinge - entry.width - entry.casing;
  assert.ok(jamb - switchZ >= .10 && jamb - switchZ <= .15);
  assert.ok(switchZ - .043 > divisions.at(-1)! + .013);
  const radius = Math.hypot(AR3A.width, AR3A.depth) / 2;
  assert.ok(ROOM.architecture.leftX + entry.width + .14 < AR3A_PAIR[0].position[0] - radius);
});
