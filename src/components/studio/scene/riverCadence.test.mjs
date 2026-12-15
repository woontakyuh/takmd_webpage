import { expect, test } from 'bun:test';
import { Group, Object3D, PerspectiveCamera, Scene } from 'three';
import { ROOM, TOUR } from './config';
import { riverCadence, riverVisibility } from './riverCadence';

function fakeTimer() {
  let now = 0;
  const timers = new Map();
  let sequence = 0;
  return {
    setTimeout(work, delay) { timers.set(++sequence, { work, at: now + delay }); return sequence; },
    clearTimeout(id) { timers.delete(id); },
    performance: { now: () => now },
    advance(ms) {
      now += ms;
      for (const [id, task] of timers) {
        if (task.at > now) continue;
        timers.delete(id);
        task.work();
      }
    },
    get count() { return timers.size; },
  };
}

for (const [tier, phone, fps] of [['high', false, 30], ['high', true, 15], ['mid', false, 15], ['low', false, 15], ['low', true, 15]]) {
  test(`ambient timer on ${tier} (phone=${phone}) follows ${fps} Hz deadlines and never queues two wakes`, () => {
    const time = fakeTimer();
    let wakes = 0;
    const cadence = riverCadence(tier, phone, () => { wakes++; }, time);
    cadence.schedule(true);
    cadence.schedule(true);
    expect(time.count).toBe(1);
    // Emulate a 7ms delay between timeout and the browser's drawing callback.
    for (let ms = 1; ms <= 3001; ms++) {
      const previous = wakes;
      time.advance(1);
      if (wakes !== previous) {
        time.advance(7);
        ms += 7;
        cadence.schedule(true);
      }
    }
    expect(wakes).toBe(fps * 3);
    cadence.schedule(false);
    time.advance(10000);
    expect(time.count).toBe(0);
    expect(wakes).toBe(fps * 3);
    cadence.schedule(true);
    time.advance(9000);
    expect(wakes).toBe(fps * 3 + 1);
    cadence.schedule(true);
    expect(time.count).toBe(1);
    cadence.stop();
    expect(time.count).toBe(0);
  });
}

function room() {
  const scene = new Scene();
  const river = new Group();
  river.name = 'Banpo diorama';
  river.add(new Object3D());
  const visible = riverVisibility(scene);
  const camera = new PerspectiveCamera(42, 16 / 9, .015, 60);
  function look(position, target, fov = 42) {
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  return { scene, river, look, check: (lift = [.82, .82]) => visible(camera, lift) };
}

test('only the mounted, visible diorama at the correct side of the room animates', () => {
  const { scene, river, look, check } = room();
  look(TOUR[1].position, TOUR[1].target);
  expect(check()).toBe(false);
  scene.add(river);
  expect(check()).toBe(true);
  river.visible = false;
  expect(check()).toBe(false);
  river.visible = true;
  look([.38, 1.34, 2.15], [0, .915, 3.06]);
  expect(check()).toBe(false);
  look([-4, 1.6, .55], [0, 1.5, .55]);
  expect(check()).toBe(false);
  look([-.65, 1.6, .55], [-2.76, 1.45, .55]);
  expect(check()).toBe(true);
  scene.remove(river);
  expect(check()).toBe(false);
  scene.add(river.clone());
  expect(check()).toBe(true);
});

test('a close-up must see an uncovered part of the matching left or right pane', () => {
  const { scene, river, look, check } = room();
  scene.add(river);
  const {leftX, window: {centerZ}} = ROOM.architecture;
  for (let i = 0; i < 2; i++) {
    const z = centerZ + (i ? -.8 : .8);
    look([leftX + 1, 2.2, z], [leftX, 2.2, z], 15);
    expect(check([0, 0])).toBe(false);
    expect(check([.4, .4])).toBe(false);
    expect(check(i ? [1, 0] : [0, 1])).toBe(false);
    expect(check(i ? [0, 1] : [1, 0])).toBe(true);
    look([leftX + 1, 1.1, z], [leftX, 1.1, z], 15);
    expect(check([.4, .4])).toBe(true);
  }
});
