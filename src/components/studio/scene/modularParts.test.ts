import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modularParts } from './modularParts';
import { niche, artBay } from './shelfLayout';
import { railHeight, floorHeight, onLibrary, switchZ } from './officePlan';

test('the modular library keeps the niche uninterrupted and leaves the switch, approach and rail in place', () => {
  const parts = modularParts();
  const all = [...parts.panels, ...parts.timber];
  assert.ok(all.every(p => p.position[0]+p.size[0]/2 < switchZ));
  assert.ok(all.every(p => onLibrary(p.position)[0]+p.size[2]/2 < -2.22));
  assert.equal(railHeight-floorHeight, 1.7);
  assert.ok(parts.timber.some(p => p.tilt === .34));
  assert.ok(parts.strips.some(s => s.position[0] === niche.center));
  for (const post of parts.rods.filter(p => !p.axis && p.position[0] === niche.center)) {
    assert.ok(post.position[1]+post.size[1]/2 < niche.base || post.position[1]-post.size[1]/2 > 1.4);
  }
  const bindings = parts.timber.filter(p => p.size[0] === .049 && Math.abs(p.position[0] - artBay) < .6);
  assert.equal(bindings.length, 8);
  assert.ok(bindings.every(p => Math.abs(p.position[1] - p.size[1] / 2 - .261) < 1e-6));
  const posts = parts.rods.filter(p=>!p.axis && p.size[1]>.5);
  assert.equal(posts.length,6);
  assert.ok(posts.every(p=>p.size[0]===.014));
  assert.ok(Math.abs(Math.max(...all.concat(posts).map(p=>p.position[1]+p.size[1]/2))-floorHeight-2.2)<1e-6);
});
