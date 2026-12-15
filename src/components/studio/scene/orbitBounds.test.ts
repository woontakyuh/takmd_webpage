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

test('shelf inspection preserves the high left frame axis beyond the credenza', () => {
  for (const x of [-2.25, -2.27]) {
    const target = new Vector3(x, 1.82, 3.147);
    const eye = new Vector3(x, 1.9, 2.65);
    constrainOrbit(eye, target, true);
    assert.equal(eye.x, x);
    assert.equal(target.x, x);
    eye.y = .5;
    constrainOrbit(eye, target, true);
    assert.ok(eye.x >= -2.134);
  }
});

test('extreme orbits stop inside solid walls and floor on the same ray', () => {
  const target = new Vector3(0, 1, 0);
  for (const [eye, stop] of [
    [new Vector3(-100, 51, 0), new Vector3(-2.1335, 2.06675, 0)],
    [new Vector3(50, 1, 100), new Vector3(1.4, 1, 2.80)],
    [new Vector3(0, -99, -50), new Vector3(0, .08, -.46)],
    [new Vector3(100, 1, 0), new Vector3(10, 1, 0)],
    [new Vector3(0, 101, 0), new Vector3(0, 8, 0)],
    [new Vector3(0, 1, -100), new Vector3(0, 1, -11)],
  ]) {
    constrainOrbit(eye, target);
    assert.ok(eye.distanceTo(stop) < 1e-5);
    assert.deepEqual(target.toArray(), [0, 1, 0]);
  }
});

test('TV, both shelf bays and the left credenza remain behind orbit stops', () => {
  for (const x of [-1.875, 0, 1.875]) {
    const eye = new Vector3(x, 1.6, 3.3);
    const target = new Vector3(x, 1.6, 3.22);
    constrainOrbit(eye, target);
    assert.ok(eye.z <= 2.8);
    assert.ok(eye.distanceTo(target) >= .07999);
  }
  const eye = new Vector3(-2.4, 1, 3.1);
  const target = new Vector3(-2.4, 1.5, 3.1);
  constrainOrbit(eye, target);
  assert.ok(eye.x >= -2.134 && eye.z <= 2.8);
  assert.ok(eye.distanceTo(target) === .5);
});

test('extreme pans keep the target inside and preserve a feasible orbit', () => {
  for (const [target, stop] of [
    [new Vector3(-100, -100, 100), new Vector3(-2.56, .18, 3.22)],
    [new Vector3(100, 100, -100), new Vector3(2.8, 3.2, -3.4)],
  ]) {
    const offset = new Vector3(2, 1, -2);
    const eye = target.clone().add(offset);
    constrainOrbit(eye, target);
    assert.ok(target.distanceTo(stop) < 1e-5);
    assert.ok(eye.sub(target).distanceTo(offset) < 1e-5);
  }
});
