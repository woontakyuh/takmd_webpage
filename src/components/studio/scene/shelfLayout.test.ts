import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { ROOM } from './config';
import { AMP_LOCAL, divisions, SHELF_LEVELS, shelfParts } from './shelfLayout';
import { ampPosition, onLibrary, entry } from './officePlan';
import { BOOK_SHELF_TOP } from '../personalBooks';

const parts = shelfParts();
const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 1e-6, value + ' vs ' + expected);

test('amp stands on the floor, connected to the guitar corner', () => {
  const world = new Vector3(...AMP_LOCAL).applyAxisAngle(new Vector3(0,1,0), ROOM.music.rotation).add(new Vector3(...ROOM.music.position));
  near(world.distanceTo(new Vector3(...ampPosition)), 0);
  near(world.y, .006 + .025 / 2);
  near(world.distanceTo(new Vector3(...ROOM.music.position)), Math.hypot(.6,.005));
});

test('six joined bays run from the window reveal to the door and light each display shelf', () => {
  near(BOOK_SHELF_TOP, SHELF_LEVELS[0]);
  assert.equal(parts.backs.length, 6);
  assert.equal(parts.strips.length, 18);
  assert.equal(parts.joints.length, 36);
  assert.ok(onLibrary([divisions[6],0,3])[2] < entry.hinge - entry.width - .2);
  near(divisions[6] - divisions[0], 5.33);
  for (const [i, back] of parts.backs.entries()) {
    near(back.size[0]+.026, divisions[i+1]-divisions[i]);
    for (const y of (i === 3 ? [1.50,2,2.4] : i === 2 ? [2.4] : i === 0 ? [2,2.4] : SHELF_LEVELS)) {
      const plate = parts.panels.find(p => p.position[0] === back.position[0] && p.position[1] === y-.011);
      assert.ok(plate);
      near(plate.size[0], back.size[0]);
      const strip = parts.strips.find(p => p.position[0] === back.position[0] && p.position[1] === y-.026);
      assert.ok(strip);
      near(strip.position[1] + strip.size[1]/2, y-.022);
    }
  }
});
