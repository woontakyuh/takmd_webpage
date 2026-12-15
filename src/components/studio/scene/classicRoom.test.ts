import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { planters } from './interiorTone';
import { ROOM } from './config';
import { botanicalModel } from './IndoorPlants';
import { DESKER } from './motionDeskLayout';

test('potted plants stay at the perimeter with clear gaps to the desk, window cabinet and sofa', () => {
  const [x, z, r] = planters.olive;
  const [fx, fz, fr] = planters.fig;
  const wallGap = z - r + ROOM.platform.size[2] / 2;
  assert.ok(wallGap >= .15 && wallGap <= .20);
  assert.ok(z + r < ROOM.architecture.window.centerZ - ROOM.architecture.window.width / 2);
  assert.ok(fx - fr > ROOM.sofa.position[0] + .8);
  assert.ok(fz - fr > ROOM.desk.position[2] - DESKER.centerZ + DESKER.depth / 2 + .9);
  assert.ok(x + r < ROOM.desk.position[0] - DESKER.width / 2);
  const plants = botanicalModel();
  const point = new Vector3();
  for (const [key, count] of [['olive', 2016], ['fig', 19]] as const) {
    assert.equal(plants[key].length, count);
    const position = plants.geometry[key].attributes.position;
    for (const leaf of plants[key]) for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(leaf.matrix);
      assert.ok(point.x >= ROOM.architecture.leftX && point.x < ROOM.platform.size[0] / 2);
      assert.ok(point.z > -ROOM.platform.size[2] / 2);
      if (key === 'fig') assert.ok(point.x > ROOM.sofa.position[0] + .8 || point.y > .84);
      else assert.ok(point.z < ROOM.architecture.window.centerZ - ROOM.architecture.window.width / 2);
    }
  }
  for (const part of Object.values(plants.geometry)) {
    for (const attribute of Object.values(part.attributes)) assert.ok(attribute.array.every(Number.isFinite));
    part.dispose();
  }
});

test('low foliage batches the same leaves in world space with their individual colors', () => {
  const full = botanicalModel();
  const low = botanicalModel(true);
  const point = new Vector3();
  for (const key of ['olive', 'fig'] as const) {
    const leaves = full[key];
    const { position, color, normal } = low.geometry[key].attributes;
    const stride = position.count / leaves.length;
    assert.ok(Number.isInteger(stride) && stride < full.geometry[key].attributes.position.count);
    assert.ok(normal.array.every(Number.isFinite));
    leaves.forEach(({ matrix, color: tint }, index) => {
      const start = index * stride;
      point.fromBufferAttribute(position, start);
      assert.ok(point.distanceTo(new Vector3().setFromMatrixPosition(matrix)) < 1e-6);
      assert.ok(Math.abs(color.getX(start) - full.geometry[key].attributes.color.getX(0) * tint.r) < 1e-6);
    });
  }
  for (const model of [full, low]) for (const part of Object.values(model.geometry)) part.dispose();
});
