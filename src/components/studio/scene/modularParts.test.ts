import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modularParts } from './modularParts';
import { niche, artBay, awardBay, awardLevel, printLevel } from './shelfLayout';
import { railHeight, floorHeight, onLibrary, switchZ } from './officePlan';

test('the modular library splits the case and leaves the switch, approach and rail in place', () => {
  const parts = modularParts();
  const all = [...parts.panels, ...parts.timber];
  assert.ok(all.every(p => p.position[0]+p.size[0]/2 < switchZ));
  assert.ok(all.every(p => onLibrary(p.position)[0]+p.size[2]/2 < -2.22));
  assert.equal(railHeight-floorHeight, 1.7);
  assert.ok(parts.timber.some(p => p.tilt === .34));
  const supports = parts.rods.filter(p => !p.axis && p.position[0] === niche.center && p.size[1] > .5);
  assert.equal(supports.length, 2);
  const front = supports.find(p => p.position[2] < niche.depth)!;
  assert.ok(Math.abs(front.position[1] - front.size[1]/2 - niche.base) < 1e-6);
  assert.ok(Math.abs(front.position[1] + front.size[1]/2 - (niche.top - .028)) < 1e-6);
  assert.ok(front.position[2] - front.size[0] > 2.861);
  const lights = parts.strips.filter(p => Math.abs(p.position[1] - (niche.top - .031)) < 1e-6);
  assert.equal(lights.length, 1);
  assert.equal(lights[0].position[0], artBay);
  assert.ok(lights.every(p => Math.abs(p.position[0] - niche.center) - p.size[0]/2 > niche.postRadius));
  // Leave the entire opening under the two artworks available for storage.
  const insideBase = all.filter(({position: [x, y, z], size: [w, h, d]}) =>
    Math.abs(x - artBay) - w / 2 < .58 && y + h / 2 > .262 && y - h / 2 < .79 && z - d / 2 < 3.24);
  assert.deepEqual(insideBase, []);
  const posts = parts.rods.filter(p=>!p.axis && p.size[1]>.5);
  assert.equal(posts.length,6);
  assert.ok(posts.every(p=>p.size[0]===.014));
  assert.ok(Math.abs(Math.max(...all.concat(posts).map(p=>p.position[1]+p.size[1]/2))-floorHeight-2.2)<1e-6);
});

test('upper displays clear the lowest LED and keep room for the award and book cradle', () => {
  const { strips, timber } = modularParts();
  const bottom = (p: typeof strips[number]) => p.position[1] - p.size[1]/2;
  for (const x of [artBay, awardBay]) {
    const led = strips.find(p => p.position[0] === x && p.position[1] > 2.1)!;
    assert.ok(bottom(led) - printLevel - .211 >= .06);
  }
  const lights = strips.filter(p => p.position[0] === awardBay);
  const above = (y: number) => Math.min(...lights.map(bottom).filter(b => b > y));
  assert.ok(above(awardLevel) - awardLevel > .190);
  const cradle = timber.find(p => p.tilt === .34)!;
  const peak = cradle.position[1] + (cradle.size[1]*Math.cos(.34) + cradle.size[2]*Math.sin(.34))/2;
  assert.ok(peak < above(1.302));
});
