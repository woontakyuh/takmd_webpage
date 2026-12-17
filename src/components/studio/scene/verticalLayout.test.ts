import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { MOBILE_TOUR, ROOM, TOUR } from './config';
import { bladeWidth, bottom, head, placement, runs, shadeStops, travel } from './verticalLayout';

test('closed vanes overlap, and the carriers finish spreading before they turn shut', () => {
  assert.equal(bladeWidth, .089);
  assert.deepEqual(travel(shadeStops.closed), { degrees: 0, pack: 1 });
  assert.deepEqual(travel(shadeStops.open), { degrees: 75, pack: 1 });
  assert.equal(travel(shadeStops.stacked).degrees, 90);
  for (const row of runs) {
    const first = placement(row, 0, 1);
    const second = placement(row, 1, 1);
    const pitch = Math.hypot(first.x - second.x, first.z - second.z);
    assert.ok(pitch < bladeWidth && pitch > bladeWidth * Math.cos(75 * Math.PI / 180));
    const stacked = row.count * pitch * travel(shadeStops.stacked).pack;
    assert.ok(stacked >= .08 * row.span && stacked <= .12 * row.span);
    const last = placement(row, row.count - 1, travel(shadeStops.stacked).pack);
    assert.ok(row.rear ? last.x < ROOM.architecture.leftX + .15 * row.span
      : last.z > ROOM.architecture.farZ - .15 * row.span);
  }
});

test('the stacked fabric sits outside both entry frames, including the sheer and lower hem', () => {
  for (const [pose, aspect, fov] of [[TOUR[1], 1440 / 900, 60], [MOBILE_TOUR[1], 393 / 852, 68]] as const) {
    const camera = new PerspectiveCamera(fov, aspect, .015, 60);
    camera.position.set(...pose.position);
    // The level camera shifts the projection vertically, keeping horizontal bounds unchanged.
    camera.lookAt(pose.target[0], camera.position.y, pose.target[2]);
    camera.updateMatrixWorld();
    for (const row of runs) for (let i = 0; i < row.count; i++) {
      const { x, z } = placement(row, i, travel(shadeStops.stacked).pack);
      // Include half a packed cell, the rolled edge, sheer and the deflection behind the amp.
      for (const along of [-.006, .006]) for (const depth of [-.054, .104]) for (const y of [head, bottom]) {
        const point = row.rear ? new Vector3(x + along, y, z + depth) : new Vector3(x + depth, y, z + along);
        point.project(camera);
        assert.ok(row.rear ? point.x < -1 : point.x > 1);
      }
    }
  }
});
