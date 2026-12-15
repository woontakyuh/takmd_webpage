import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { ROOM } from './config';
import { AMP_BAY, AMP_LOCAL, GUITAR_OFFSET, SHELF_LEVELS, shelfParts } from './shelfLayout';
import { BOOK_SHELF_TOP } from '../personalBooks';

const parts = shelfParts();
const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 1e-6, value + ' vs ' + expected);

test('Deluxe Reverb sits on microcement in an open-back bay below a full-width drawer', () => {
  const [x, y, z] = ROOM.music.position;
  near(x + GUITAR_OFFSET - AMP_LOCAL[0], AMP_BAY.x);
  near(y + AMP_LOCAL[1], .006 + .025 / 2);
  near(z - AMP_LOCAL[2], AMP_BAY.ampZ);
  assert.ok(AMP_BAY.front - (AMP_BAY.ampZ - .144) > .08);
  assert.ok((AMP_BAY.width - .622) / 2 >= .10);
  assert.ok(AMP_BAY.height - .445 >= .15);
  assert.ok(ROOM.architecture.farZ - .04 - (AMP_BAY.ampZ + .121) > .20);
  const door = parts.panels.find(p => p.position[0] === AMP_BAY.x && p.size[2] === .363);
  assert.ok(door);
  near(door.position[1] - door.size[1] / 2, AMP_BAY.floor + AMP_BAY.height);
});

test('opening from floor to upper door has no plinth, feet or protruding hardware', () => {
  const opening = new Box3().setFromCenterAndSize(
    new Vector3(AMP_BAY.x, AMP_BAY.floor + AMP_BAY.height / 2, 3.04), new Vector3(AMP_BAY.width, AMP_BAY.height, .55),
  ).expandByScalar(-1e-6);
  for (const part of [...parts.panels, ...parts.rods]) {
    const [w, h, d] = part.size;
    const size = parts.panels.includes(part) ? new Vector3(w, h, d)
      : part.axis === 'x' ? new Vector3(h, 2*w, 2*d)
      : part.axis === 'z' ? new Vector3(2*w, 2*d, h) : new Vector3(2*w, h, 2*d);
    const bounds = new Box3().setFromCenterAndSize(new Vector3(...part.position), size);
    assert.ok(!bounds.intersectsBox(opening), JSON.stringify(part));
  }
});

test('both display towers retain every shelf level and a strip below each shelf', () => {
  near(BOOK_SHELF_TOP, SHELF_LEVELS[0]);
  assert.equal(parts.joints.length, 40);
  assert.equal(parts.strips.length, 8);
  assert.equal(parts.backs.length, 2);
  for (const x of [-1.875, 1.875]) for (const y of SHELF_LEVELS) {
    const plate = parts.panels.find(p => p.position[0] === x && p.position[1] === y - .0015);
    assert.ok(plate);
    assert.deepEqual(plate.size, [1.05, .003, .3]);
    const strip = parts.strips.find(p => p.position[0] === x && p.position[1] === y - .0075);
    assert.ok(strip);
    near(strip.position[1] + strip.size[1] / 2, y - .003);
  }
});
