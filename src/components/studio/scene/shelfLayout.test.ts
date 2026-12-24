import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { ROOM } from './config';
import { AMP_LOCAL, documentCenter, documentWidth, legacySpine, legacyScope, artBay, certificateBay, niche, trainerX, scopeX, specimenX, pigX, canvasX, ceremonyX, divisions, goldX, paintingX, plaqueX, printLevel, SHELF_LEVELS, shelfParts } from './shelfLayout';
import { ampPosition, onLibrary, entry, giX, coatX, wardrobePosts } from './officePlan';
import { BOOK_SHELF_TOP } from '../personalBooks';

const parts = shelfParts();
const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 1e-6, value + ' vs ' + expected);

test('amp stands on the floor, connected to the guitar corner', () => {
  const world = new Vector3(...AMP_LOCAL).applyAxisAngle(new Vector3(0,1,0), ROOM.music.rotation).add(new Vector3(...ROOM.music.position));
  near(world.distanceTo(new Vector3(...ampPosition)), 0);
  near(world.y, .006 + .025 / 2);
  near(world.distanceTo(new Vector3(...ROOM.music.position)), Math.hypot(.780,.015));
});

test('side-hung garments clear both wardrobe posts and one another', () => {
  // Round outwards from the room meshes’ measured rail-axis bounds.
  const gi = [giX - .149, giX + .144];
  const coat = [coatX - .129, coatX + .108];
  const [left, right] = wardrobePosts;
  near(divisions[2], left);
  near(divisions[3], right);
  assert.ok(gi[0] - left - niche.postRadius >= .03);
  assert.ok(coat[0] - gi[1] >= .05);
  assert.ok(right - niche.postRadius - coat[1] >= .03);
});

test('models form centered, evenly spaced pairs and S0 retains its continuous light', () => {
  near(BOOK_SHELF_TOP, SHELF_LEVELS[0]);
  assert.equal(parts.strips.length, 11);
  assert.equal(parts.joints.length, 14);
  assert.ok(onLibrary([divisions[6],0,3])[2] < entry.hinge - entry.width - .2);
  near(divisions[6] - divisions[1], 4.34);
  near(niche.width, 2.519);
  near(ROOM.spine.position[0], specimenX);
  near((specimenX + scopeX) / 2, documentCenter);
  near(specimenX - scopeX, documentWidth*.47);
  const models = [trainerX, pigX, legacySpine, legacyScope];
  const midpoint = (niche.innerEdge + niche.postRadius) / 2;
  near((trainerX + pigX) / 2, niche.center + midpoint);
  near((legacySpine + legacyScope) / 2, niche.center - midpoint);
  near((trainerX + legacyScope) / 2, niche.center);
  for (let i = 1; i < models.length; i++) near(models[i-1] - models[i], niche.pitch);
  for (const x of models) assert.ok(Math.abs(x - niche.center) + .22 < niche.innerEdge - .06);
  for (const p of parts.panels) {
    if (Math.abs(p.position[0]-niche.center) >= niche.width/2) continue;
    assert.ok(p.position[1]+p.size[1]/2 <= niche.base+1e-6 ||
      p.position[1]-p.size[1]/2 >= niche.top-.022-1e-6);
  }
  for (const x of [artBay, certificateBay]) {
    const backs = parts.backs.filter(b => b.position[0] === x);
    assert.equal(backs.length,2);
    backs.forEach(b => near(b.size[0],(niche.width-.026)/2));
  }
  for (const [x,y] of [[artBay,1.968],[certificateBay,printLevel]]) {
    assert.ok(parts.strips.some(p => p.position[0] === x && p.position[1] === y-.026));
  }
  for (const y of [niche.top,2.2185]) {
    const strip = parts.strips.find(p => p.position[0] === niche.center && p.position[1] === y-.026);
    assert.ok(strip);
    near(strip.size[0], niche.width-.046);
    near(strip.position[1]+strip.size[1]/2, y-.022);
  }
});

test('library groups have equal edge margins and clear space between objects', () => {
  function check(bay: number, xs: readonly number[], widths: number[], gap: number) {
    const left = divisions[bay + 1] - .013 - (xs[0] + widths[0] / 2);
    const right = xs.at(-1)! - widths.at(-1)! / 2 - (divisions[bay] + .013);
    near(left, right);
    assert.ok(left > .10);
    for (let i = 1; i < xs.length; i++) near(xs[i-1] - xs[i] - (widths[i-1] + widths[i]) / 2, gap);
  }
  check(1, plaqueX, [.172, .094, .092], .065);
  check(1, [goldX, ceremonyX], [.1365, .294 * .72], .065);
  near(paintingX+.21-artBay, artBay-(canvasX-.21));
  near(paintingX-.21-canvasX-.21,.15);
  near(ROOM.award.position[0], goldX);
});

test('the white library ends at the open 2.20 m crown', () => {
  assert.ok(parts.rods.every(r=>r.position[1]<.8));
  near(Math.max(...parts.panels.map(p=>p.position[1]+p.size[1]/2)),2.2185);
  assert.ok(printLevel + .211 + .06 <= 2.2185 - .022);
});
