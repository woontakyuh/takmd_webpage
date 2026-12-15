import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { planters } from './interiorTone';
import { ROOM } from './config';
import { botanicalModel } from './IndoorPlants';
import { bankersLampGeometry, lampPosition } from './BankersLamp';
import { DESKER } from './motionDeskLayout';

test('potted plants stay at the perimeter with clear gaps to the desk, window cabinet and sofa', () => {
  const [x, z, r] = planters.olive;
  const [fx, fz, fr] = planters.fig;
  const [cx, , cz] = ROOM.credenza.position;
  assert.ok(cx - ROOM.credenza.depth / 2 < x);
  assert.ok(cz - ROOM.credenza.width / 2 - (z + r) > .07);
  assert.ok(ROOM.sofa.position[2] - .802 - (fz + fr) > .33);
  assert.ok(ROOM.desk.position[0] - DESKER.width / 2 - (x + r) > 1);
  assert.ok(fx - fr - (ROOM.desk.position[0] + DESKER.width / 2) > 1);
  const plants = botanicalModel();
  const point = new Vector3();
  for (const [key, count] of [['olive', 2016], ['fig', 19]] as const) {
    assert.equal(plants[key].length, count);
    const position = plants.geometry[key].attributes.position;
    for (const leaf of plants[key]) for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(leaf.matrix);
      assert.ok(point.x >= ROOM.architecture.leftX && point.x < ROOM.platform.size[0] / 2);
      if (key === 'fig') assert.ok(point.z < ROOM.sofa.position[2] - .802);
      else assert.ok(point.x > -2.49 || point.z > -1.36 || point.y > 1.84);
    }
  }
  for (const part of Object.values(plants.geometry)) {
    for (const attribute of Object.values(part.attributes)) assert.ok(attribute.array.every(Number.isFinite));
    part.dispose();
  }
});

test('lamp stays on the 1800 desk behind the folio and clear of the monitor', () => {
  const lamp = bankersLampGeometry();
  for (const part of Object.values(lamp)) {
    part.rotateY(.16).translate(...lampPosition);
    part.computeBoundingBox();
    const box = part.boundingBox;
    assert.ok(box);
    assert.ok(box.min.x > -DESKER.width / 2 && box.max.x < -.4);
    assert.ok(box.min.z > DESKER.centerZ - DESKER.depth / 2);
    assert.ok(box.min.y >= lampPosition[1] - 1e-6);
    if (part === lamp.brass) assert.ok(box.max.z < -.21);
    for (const attribute of Object.values(part.attributes)) assert.ok(attribute.array.every(Number.isFinite));
    part.dispose();
  }
});
