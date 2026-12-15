import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { FOCUS, MOBILE_FOCUS, MOBILE_TOUR, TOUR } from './config';
import { constrainOrbit } from './orbitBounds';

test('authored desktop and phone cutaways and Talks keep their framing', () => {
  for (const pose of [...TOUR, ...MOBILE_TOUR, ...Object.values(FOCUS), ...Object.values(MOBILE_FOCUS)]) {
    const position = new Vector3(...pose.position);
    const target = new Vector3(...pose.target);
    constrainOrbit(position, target);
    assert.ok(position.distanceTo(new Vector3(...pose.position)) < 1e-5);
    assert.ok(target.distanceTo(new Vector3(...pose.target)) < 1e-5);
  }
});

test('inspection preserves a high library frame axis but stops at base cabinets', () => {
  for (const z of [-2.05, 1.93]) {
    const target = new Vector3(-2.54, 1.82, z);
    const eye = new Vector3(-2.25, 1.9, z);
    constrainOrbit(eye, target, true);
    assert.equal(eye.x, -2.25);
    assert.equal(target.z, z);
    eye.y = .5;
    constrainOrbit(eye, target, true);
    assert.ok(eye.x >= -2.19);
  }
});

test('the orbit stop leaves the actual certificate and photograph centres intact', () => {
  for (const x of [-2.576, -2.574, -2.563]) {
    const target = new Vector3(x, 1.89, 1.65);
    const eye = new Vector3(-1.96, 1.94, 1.65);
    constrainOrbit(eye, target, true);
    assert.equal(target.x, x);
    assert.equal(eye.x, -1.96);
  }
});

test('extreme orbits stop inside solid walls and floor on the same ray', () => {
  const target = new Vector3(0, 1, 0);
  for (const [eye, stop] of [
    [new Vector3(-100, 1, 0), new Vector3(-2.19, 1, 0)],
    [new Vector3(34, 1.5, 100), new Vector3(.952, 1.014, 2.80)],
    [new Vector3(0, -99, -50), new Vector3(0, .08, -.46)],
    [new Vector3(100, 1, 0), new Vector3(2.52, 1, 0)],
    [new Vector3(0, 101, 0), new Vector3(0, 2.65, 0)],
    [new Vector3(0, 1, -100), new Vector3(0, 1, -11)],
  ]) {
    constrainOrbit(eye, target);
    assert.ok(eye.distanceTo(stop) < 1e-5, eye.toArray() + " expected " + stop.toArray());
    assert.deepEqual(target.toArray(), [0, 1, 0]);
  }
});

test('TV, both speakers and the music corner remain behind orbit stops', () => {
  for (const x of [-1.875, 0, 1.875]) {
    const eye = new Vector3(x, 1.6, 3.3);
    const target = new Vector3(x, 1.6, 3.22);
    constrainOrbit(eye, target);
    assert.ok(eye.z <= 2.8);
    assert.ok(eye.distanceTo(target) >= .07999);
  }
  const eye = new Vector3(2.4, 1, 3.1);
  const target = new Vector3(2.4, 1.5, 3.1);
  constrainOrbit(eye, target);
  assert.ok(eye.x <= 2.52 && eye.z <= 1.97);
  assert.ok(eye.distanceTo(target) >= .5);
});

test('extreme pans keep the target inside and preserve a feasible orbit', () => {
  for (const [target, stop] of [
    [new Vector3(-100, -100, 100), new Vector3(-2.68, .18, 3.22)],
    [new Vector3(100, 100, -100), new Vector3(2.52 - .08 * 2/3, 3.2, -3.4)],
  ]) {
    const offset = new Vector3(2, 1, -2);
    const eye = target.clone().add(offset);
    constrainOrbit(eye, target);
    assert.ok(target.distanceTo(stop) < 1e-5);
    assert.ok(eye.sub(target).distanceTo(stop.x > 0 ? offset.setLength(.08) : offset) < 1e-5);
  }
});

test('low orbits stop before the console, both speakers, amp and guitar neck', () => {
  for (const [x, top, stop] of [
    [0, .87, 2.701], [-1.43, 1.16, 2.701], [1.43, 1.16, 2.701],
    [2.12, .50, 1.97], [2.32, .50, 1.97], [2.315, 1.13, 1.97], [2.49, 1.13, 1.97],
  ]) {
    for (const y of [.18, top]) for (const targetZ of [1, 2.55, 2.72, 3.10]) {
      const eye = new Vector3(x, y, 2.72);
      const target = new Vector3(x, y, targetZ);
      if (x < 1.5) eye.z = 2.79;
      constrainOrbit(eye, target);
      assert.ok(eye.z <= stop + 1e-6, 'eye crossed the front of the furniture at ' + [x, y]);
      assert.ok(eye.distanceTo(target) >= .07999);
      if (targetZ === 3.10) assert.equal(target.z, targetZ);
      const corrected = eye.clone();
      constrainOrbit(eye, target);
      assert.ok(eye.distanceTo(corrected) < 1e-6);
    }
  }
});

test('the relocated table, seats and amp stop a low orbit without crossing the subject', () => {
  for (const [x, z, height] of [[0, .56, .82], [1.65, .41, .86], [1.19, 1.30, .46], [0, 1.74, .39]]) {
    const eye = new Vector3(x, .215, z);
    const subject = new Vector3(x, .215, 3.06);
    constrainOrbit(eye, subject, true);
    assert.ok(eye.y >= height + .079);
  }
  const eye = new Vector3(2.32, .22, 2.77);
  constrainOrbit(eye, new Vector3(2.32, .22, 3.04));
  assert.ok(eye.z <= 1.97);
});

test('clear sightlines above the equipment and approach poses retain their full framing', () => {
  for (const [eye, target] of [
    [new Vector3(-1.84, .92, 2.77), new Vector3(-1.84, .92, 3.11)],
    [new Vector3(-2.225, 1.46, 2.77), new Vector3(-2.225, 1.4, 3.12)],
    [new Vector3(-1.54, 1.46, 2.77), new Vector3(-1.54, 1.4, 3.12)],
    [new Vector3(0, 1.27, 1.921), new Vector3(0, .70, 3.061)],
    [new Vector3(-.512, 1.13, 2.79), new Vector3(-.512, 1.13, 3.061)],
    [new Vector3(0, .85, 1.981), new Vector3(0, .215, 3.061)],
    [new Vector3(0, .48, 1.981), new Vector3(0, .48, 2.541)],
    [new Vector3(1.56, 1.1285, .72), new Vector3(2.06, .5885, 2.72)],
    [new Vector3(2.32, 1.30, 2.66), new Vector3(2.32, 1.30, 2.765)],
  ]) {
    const before = eye.clone(), subject = target.clone();
    constrainOrbit(eye, target, true);
    assert.ok(eye.distanceTo(before) < 1e-6, before.toArray() + " moved to " + eye.toArray());
    assert.ok(target.distanceTo(subject) < 1e-6);
  }
});
