import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { FOCUS, MOBILE_FOCUS, MOBILE_TOUR, TOUR } from './config';
import { ampPosition, guitarPosition, lampZ, plan } from './officePlan';
import { constrainOrbit, translateView } from './orbitBounds';
import { surfboardReadingPose } from './surfboardReading';

test('the surfing photo looks across the river from inside the academic room', () => {
  for (const [width, height] of [[815, 440], [1280, 800], [393, 852]]) {
    const pose = surfboardReadingPose(width, height);
    assert.equal(pose, FOCUS.surfing);
    assert.ok(pose.position[2] > -3.36 && pose.target[2] < pose.position[2]);
  }
});

test('the room confines the eye even during an Overview orbit or a rearward pinch', () => {
  for (const x of [-10, 0, 10]) for (const z of [-10, 0, 10]) for (const y of [-2, 1.5, 9]) {
    const eye = new Vector3(x,y,z);
    const target = new Vector3(0,1.2,0);
    const direction = eye.clone().sub(target).normalize();
    constrainOrbit(eye, target);
    assert.ok(eye.z >= (x === 0 ? -3.20 : -3.11) && eye.z < 3.25 && eye.y > 0 && eye.y < 3);
    assert.ok(eye.x > -2.76 && eye.x < 2.76);
    assert.ok(eye.clone().sub(target).normalize().distanceTo(direction) < 1e-6);
  }
});

test('only the space behind the worktop allows a closer approach to the glass', () => {
  for (const [x, expected] of [[0,-3.2],[.9,-3.2],[1.125,-3.15],[1.35,-3.1]]) {
    const eye = new Vector3(x,1.6,-4);
    constrainOrbit(eye, new Vector3(x,1.6,-1));
    assert.ok(Math.abs(eye.z - expected) < 1e-6);
  }
});

test('desktop and phone presets and focus views keep their framing', () => {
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

test('sliding against the ceiling preserves the orbit angle and distance', () => {
  const eye = new Vector3(1, 3.28, -1);
  const target = new Vector3(0, 1.2, 0);
  const ray = eye.clone().sub(target);
  constrainOrbit(eye, target);
  assert.ok(eye.y < 3 && eye.y > 2.5);
  assert.ok(eye.clone().sub(target).distanceTo(ray) < 1e-6);
});

test('turning through a tangent to the TV wall never collapses a 2.2 m orbit', () => {
  let last: Vector3 | undefined;
  for (let i = -40; i <= 40; i++) {
    const target = new Vector3(0, 1.823, 3.22);
    const eye = new Vector3(2.2*Math.cos(i/100), 0, 2.2*Math.sin(i/100)).add(target);
    constrainOrbit(eye, target);
    assert.ok(eye.z < 3.22);
    assert.ok(Math.abs(eye.distanceTo(target)-2.2)<1e-6);
    if (last) assert.ok(last.distanceTo(eye)<.023);
    last = eye;
  }
});

test('the shelf end is a continuous ramp and the door remains reachable', () => {
  let last = -2.19;
  for (let i = 0; i <= 100; i++) {
    const eye = new Vector3(-2.6,1.3,1.92+i/100);
    constrainOrbit(eye,new Vector3(0,1,0));
    assert.ok(Math.abs(eye.x-last)<.032);
    last=eye.x;
  }
  assert.ok(last < -2.5);
});

test('walls, floor and a coincident pivot leave finite poses and a nonzero orbit', () => {
  for (const p of [[-100,1,0],[100,1,0],[0,1,100],[0,-99,-50],[0,0,0]]) {
    const eye = new Vector3(...p), target = new Vector3();
    constrainOrbit(eye,target);
    assert.ok(eye.x >= -2.6 && eye.x <= 2.52 && eye.z <= 3.16 && eye.y >= .08);
    assert.ok(eye.distanceTo(target) >= .079999 && eye.distanceTo(target) <= 15.001);
  }
});

test('low orbits stop outside each furniture envelope', () => {
  for (const [x,z,top] of [[0,.56,.74],[1.42,1.42,.8585],[0,1.74,.388]]) {
    const eye=new Vector3(x,.215,z), target=new Vector3(x,.215,3.06);
    constrainOrbit(eye,target);
    assert.ok(eye.y>=top+.07);
    assert.ok(Math.abs(eye.y-target.y)<1e-6);
  }
  for (const [x, , z] of [ampPosition, guitarPosition]) {
    const eye = new Vector3(x, .35, z);
    constrainOrbit(eye, new Vector3(0, .35, z));
    assert.ok(eye.x <= x - .28);
  }
  const cabinet = new Vector3(...plan.barCenter);
  constrainOrbit(cabinet, new Vector3(0, .8, 0));
  assert.ok(cabinet.y > plan.size[1]);
  const atLibrary = new Vector3(-2.30, .215, 1.304);
  constrainOrbit(atLibrary, new Vector3(0, .215, 1.304));
  assert.ok(atLibrary.x > -2.275 + .08);
  for (const [x,stop] of [[0,2.71],[-1.43,2.82],[1.43,2.82]]) {
    const eye=new Vector3(x,.4,3.1);
    constrainOrbit(eye,new Vector3(x,1,3.2));
    assert.ok(eye.z<=stop);
  }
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
    [new Vector3(2.32, 1.53, 2.66), new Vector3(2.32, 1.53, 2.765)],
  ]) {
    const before = eye.clone(), subject = target.clone();
    constrainOrbit(eye, target, true);
    assert.ok(eye.distanceTo(before) < 1e-6, before.toArray() + " moved to " + eye.toArray());
    assert.ok(target.distanceTo(subject) < 1e-6);
  }
});

test('pan and walk stop at the glass and lamp without storing overshoot', () => {
  const eye = new Vector3(0,1.65,0);
  const pivot = new Vector3(0,1.4,-5);
  const offset = pivot.clone().sub(eye);
  translateView(eye,pivot,new Vector3(0,0,-6));
  assert.ok(Math.abs(eye.z+3.2)<1e-6);
  translateView(eye,pivot,new Vector3(0,0,3.2+lampZ));
  assert.ok(Math.abs(eye.z-lampZ)<1e-6);
  translateView(eye,pivot,new Vector3(3,0,0));
  assert.ok(eye.x<1.5 && eye.x>1.4);
  const contact = eye.clone();
  for(let i=0;i<50;i++)translateView(eye,pivot,new Vector3(.03,0,0));
  assert.ok(eye.distanceTo(contact)<1e-6);
  assert.ok(pivot.sub(eye).distanceTo(offset)<1e-6);
});
