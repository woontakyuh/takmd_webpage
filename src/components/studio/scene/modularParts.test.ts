import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modularParts, lpShelf } from './modularParts';
import { niche, shelfParts } from './shelfLayout';
import { railHeight, floorHeight, onLibrary, switchZ } from './officePlan';

for (const option of ['A','B'] as const) {
  test(option + ' keeps the niche uninterrupted and leaves the switch, approach and rail in place', () => {
    const parts = modularParts(option);
    const all = [...parts.panels, ...parts.timber];
    assert.ok(all.every(p => p.position[0]+p.size[0]/2 < switchZ));
    assert.ok(all.every(p => onLibrary(p.position)[0]+p.size[2]/2 < -2.22));
    assert.equal(railHeight-floorHeight, 1.7);
    assert.ok(parts.timber.some(p => p.tilt === .34));
    assert.ok(parts.strips.some(s => s.position[0] === niche.center));
    for (const post of parts.rods.filter(p => !p.axis && p.position[0] === niche.center)) {
      assert.ok(post.position[1]+post.size[1]/2 < niche.base || post.position[1]-post.size[1]/2 > 1.4);
    }
    const bottom = lpShelf[1]-.314/2;
    assert.ok(Math.abs(bottom-.261)<1e-6);
    assert.ok(parts.timber.some(p => Math.abs(p.position[1]+p.size[1]/2-bottom)<1e-6));
    if (option === 'B') {
      assert.deepEqual(parts.backs,shelfParts().backs);
      assert.ok(parts.panels.every(p=>p.position[1]<2.219));
    } else assert.ok(parts.panels.every(p=>p.position[1]<2.4));
  });
}
