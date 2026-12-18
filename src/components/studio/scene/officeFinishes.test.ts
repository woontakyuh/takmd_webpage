import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { conversationGeometry } from './conversationGeometry';
import { ROOM, WALL_TV } from './config';
import { AR3A, AR3A_PAIR, cabinetY, supportY } from './AR3aLayout';
import { tableGeometry } from './NoguchiTable';
import { entry, seatFront, switchZ } from './officePlan';
import { divisions } from './shelfLayout';

test('original tufted sofa stays inside the approved footprint', () => {
  const bounds = new Box3();
  const model = conversationGeometry();
  for (const part of Object.values(model.main)) {
    part.computeBoundingBox();
    bounds.union(part.boundingBox!);
    part.dispose();
  }
  for (const part of Object.values(model.chair)) part.dispose();
  model.pads.dispose();
  const back = bounds.max.y + ROOM.sofa.position[1];
  assert.ok(back <= .75);
  const deskFront = ROOM.desk.position[2] + ROOM.desk.depth / 2 - ROOM.desk.centerZ;
  assert.ok(ROOM.sofa.position[2] + bounds.min.z - deskFront >= .90);
  const table = tableGeometry();
  table.glass.computeBoundingBox();
  const gap = ROOM.table.position[2] + table.glass.boundingBox!.min.z - ROOM.sofa.position[2] - seatFront;
  assert.ok(gap >= .40 && gap <= .45);
  table.glass.dispose();
  table.legs.dispose();
  const span = AR3A_PAIR[1].position[0] - AR3A_PAIR[0].position[0];
  for (const { position: [x,,z], rotation } of AR3A_PAIR) {
    assert.ok(Math.abs(Math.hypot(x, z - ROOM.sofa.position[2]) - span) < 1e-6);
    const toe = 180 - Math.abs(rotation)*180/Math.PI;
    assert.ok(toe >= 17 && toe <= 19);
  }
  assert.ok(Math.min(1.2, ROOM.gallery.position[1] - WALL_TV.screenHeight / 2) - back > .45);
  assert.ok(Math.max(-bounds.min.x, bounds.max.x) < .804);
  assert.ok(Math.max(-bounds.min.z, bounds.max.z) < .448);
});

test('latch-side wall plates clear the bookcase and the entire door swing clears the left speaker', () => {
  const jamb = entry.hinge - entry.width - entry.casing;
  assert.ok(jamb - switchZ >= .10 && jamb - switchZ <= .15);
  assert.ok(switchZ - .043 - divisions.at(-1)! - .024 >= .15);
  const footprint = AR3A.depth * Math.cos(AR3A.tilt) + AR3A.height * Math.sin(AR3A.tilt);
  // Resolve the hinge in the actual toe-in frame, then find its closest point on the footprint.
  const { position: [x,,z], rotation } = AR3A_PAIR[0];
  const hinge = new Vector3(ROOM.architecture.leftX - x, 0, entry.hinge - z)
    .applyAxisAngle(new Vector3(0, 1, 0), -rotation);
  const gap = Math.hypot(Math.max(0, Math.abs(hinge.x) - AR3A.width / 2),
    Math.max(0, Math.abs(hinge.z) - footprint / 2)) - entry.width;
  assert.ok(gap > .14);
});

test('the tilted cabinet sits flush on the steel plate and aims at a seated listener', () => {
  const { tilt, height, depth } = AR3A;
  assert.deepEqual([AR3A.width, height, depth], [.356, .635, .292]);
  assert.equal(AR3A.stand, .245);
  assert.equal(tilt * 180 / Math.PI, 4);
  for (const z of [-depth / 2, depth / 2]) {
    const bottom = new Vector3(0, -height / 2, z).applyAxisAngle(new Vector3(1, 0, 0), -tilt);
    assert.ok(Math.abs(bottom.y + cabinetY - supportY(bottom.z)) < 1e-8);
  }
  // Estimate the tweeter 52 cm above the cabinet bottom, behind the grille.
  const driver = new Vector3(0, .52 - height / 2, .128).applyAxisAngle(new Vector3(1, 0, 0), -tilt);
  const range = AR3A_PAIR[1].position[0] - AR3A_PAIR[0].position[0] - driver.z;
  const ear = cabinetY + driver.y + range * Math.tan(tilt);
  assert.ok(ear >= .95 && ear <= 1);
});
