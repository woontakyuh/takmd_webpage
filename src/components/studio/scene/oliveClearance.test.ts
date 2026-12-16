import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { botanicalModel } from './IndoorPlants';
import { lampX } from './officePlan';
import { shelfParts } from './shelfLayout';
import { modularParts } from './modularParts';
import { ROOM } from './config';

for (const low of [false,true]) test('olive crown clears furniture and rear glazing on ' + (low ? 'low' : 'high'), () => {
  const { geometry, olive } = botanicalModel(low, false);
  const crown = new Box3(), v = new Vector3();
  const positions = geometry.olive.attributes.position;
  if (low) { geometry.olive.computeBoundingBox(); crown.copy(geometry.olive.boundingBox!); }
  else for (const item of olive) {
    for (let i = 0; i < positions.count; i++) {
      crown.expandByPoint(v.fromBufferAttribute(positions,i).applyMatrix4(item.matrix));
    }
  }
  for (const parts of [shelfParts(), modularParts()]) {
    const edge = Math.min(...Object.values(parts).flat().map(p => p.position[0]-p.size[0]/2));
    assert.ok(edge - crown.max.z >= .10);
  }
  assert.ok(crown.min.z - (-ROOM.architecture.farZ + .12) >= .10);
  assert.ok(-lampX - .24 - crown.max.x >= .10);
  assert.ok(-ROOM.desk.width/2 - 1.1 - crown.max.x >= .10);
  Object.values(geometry).forEach(g=>g.dispose());
});
