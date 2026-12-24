import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modularParts } from './modularParts';
import { shelfParts } from './shelfLayout';
import { floorHeight } from './officePlan';

for (const [name, parts] of [['A', modularParts()], ['S0', shelfParts()]] as const) {
  test(name + ' shelf channels have a continuous front lip and a recessed opal face', () => {
    const boards = 'timber' in parts ? parts.timber : parts.panels;
    assert.ok(parts.strips.length > 0);
    for (const { position:[x,y,z], size:[w,h] } of parts.strips) {
      const lip = parts.trim.find(p => p.position[0] === x && Math.abs(p.position[1]-y)<.01 && p.size[1]>=.015);
      assert.ok(lip);
      const inset = z - (lip.position[2]-lip.size[2]/2);
      assert.ok(inset >= .02 && inset <= .03);
      assert.ok(lip.size[1] <= .02 && lip.size[0] > w);
      assert.ok(lip.position[1]-lip.size[1]/2 <= y-h/2 + 1e-6);
      assert.ok(lip.position[1]+lip.size[1]/2 >= y+h/2 - 1e-6);
      assert.ok(y+h/2 <= floorHeight+2.2);
      // The white crown also has a separate upward-facing cove.
      if (y > floorHeight+2.18) continue;
      const board = boards.find(p => Math.abs(p.position[0]-x)<=p.size[0]/2 &&
        Math.abs(p.position[1]-p.size[1]/2 - (y+h/2)) < 1e-6);
      assert.ok(board);
      assert.ok(Math.abs(z - (board.position[2]-board.size[2]/2) - inset) < 1e-6);
    }
    assert.ok(parts.washes.filter(w => w.tilt === Math.PI/2).length >= parts.strips.length - 1);
    assert.ok(parts.washes.every(w => w.size[0] > 0 && w.size[1] > 0));
  });
}
