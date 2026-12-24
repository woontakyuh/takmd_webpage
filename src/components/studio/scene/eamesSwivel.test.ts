import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { createSwivel, eyeSetback, riverYaw, seatedView } from './eamesSwivel';
import { plan } from './officePlan';

test('the pause starts at arrival, with a smooth 1.4 second turn and a separate return', () => {
  const chair = createSwivel();
  chair.advance(6000, false);
  assert.equal(chair.arrived, false);
  chair.arrive(6100);
  chair.advance(6700, false);
  assert.equal(Math.abs(chair.yaw), 0);
  chair.advance(7400, false);
  assert.equal(chair.yaw, riverYaw / 2);
  chair.advance(8100, false);
  assert.equal(chair.facing(), 'river');
  assert.equal(chair.yaw, riverYaw);
  assert.equal(chair.moving, false);
  chair.stand(8200);
  chair.advance(8480, false);
  assert.equal(chair.yaw, riverYaw / 2);
  chair.advance(8760, false);
  assert.equal(chair.yaw, 0);
});

test('drag cancels the automatic turn and changes only the head angle', () => {
  const chair = createSwivel();
  chair.arrive(0);
  chair.advance(1150, false);
  const yaw = chair.yaw;
  chair.drag(.35, .1);
  chair.advance(9000, false);
  assert.equal(chair.yaw, yaw);
  assert.equal(chair.look, .35);
  assert.equal(chair.tilt, .1);
  chair.request('room', 9000);
  chair.advance(10400, false);
  assert.equal(chair.yaw, 0);
  assert.equal(chair.look, 0);
  assert.equal(chair.tilt, 0);
});

test('manual commands before arrival or mid-swing supersede automatic motion', () => {
  const chair = createSwivel();
  chair.request('room', 10);
  chair.arrive(200);
  chair.advance(2500, false);
  assert.equal(chair.facing(), 'room');
  chair.request('river', 2600);
  chair.advance(3300, false);
  const yaw = chair.yaw;
  chair.request('room', 3300);
  chair.advance(3300, false);
  assert.equal(chair.yaw, yaw);
  chair.advance(5000, false);
  assert.equal(chair.facing(), 'room');
});

test('reduced motion skips both pause and easing', () => {
  const chair = createSwivel();
  chair.arrive(200);
  chair.advance(200, true);
  assert.equal(chair.yaw, riverYaw);
  chair.request('room', 220);
  chair.advance(220, true);
  assert.equal(chair.yaw, 0);
  assert.equal(chair.moving, false);
});

test('the seat carries the eye around the column, independently of head yaw', () => {
  const eye = new Vector3(), target = new Vector3();
  const [x,y,z] = plan.guest.center;
  for (let i = 0; i <= 140; ++i) {
    seatedView(eye, target, -i * Math.PI / 180, 0);
    assert.ok(Math.abs(Math.hypot(eye.x - x, eye.z - z) - eyeSetback) < 1e-6);
    assert.equal(eye.y, y + 1);
    const position = eye.clone(), aim = target.clone();
    seatedView(eye, target, -i * Math.PI / 180, .8);
    assert.ok(position.equals(eye));
    assert.ok(aim.distanceTo(target) > .7);
  }
});
