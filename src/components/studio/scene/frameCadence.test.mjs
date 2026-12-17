import { expect, test } from 'bun:test';
import { detailQueue } from './motionIdle';
import { demandFrames, gestureWindow, motionBudget } from './frameCadence';

function frameClock() {
  let id = 0;
  const pending = new Map();
  return {
    requestAnimationFrame(callback) { pending.set(++id, callback); return id; },
    cancelAnimationFrame(token) { pending.delete(token); },
    step(now) {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) callback(now);
    },
    get count() { return pending.size; },
  };
}

test('motion invalidated during draw continues until damping settles without idle callbacks', () => {
  const clock = frameClock();
  let frames = 0;
  const loop = demandFrames(() => { if (++frames < 4) loop.wake(); }, clock);
  loop.wake();
  loop.wake();
  for (let tick = 0; tick < 10; tick++) clock.step(tick * 16);
  expect(frames).toBe(4);
  expect(clock.count).toBe(0);
});

test('late texture attachment wakes after sleep without advancing by the idle time', () => {
  const clock = frameClock();
  const deltas = [];
  const loop = demandFrames(delta => deltas.push(delta), clock);
  loop.wake();
  clock.step(100);
  loop.wake();
  clock.step(90_000);
  expect(deltas).toHaveLength(2);
  expect(deltas[1]).toBeLessThan(.05);
  expect(clock.count).toBe(0);
});

test('a stage gets multiple frames and unmount cancels any outstanding animation', () => {
  const clock = frameClock();
  let frames = 0;
  const loop = demandFrames(() => frames++, clock);
  loop.wake(.5);
  clock.step(0);
  clock.step(16);
  loop.stop();
  clock.step(32);
  expect(frames).toBe(2);
  expect(clock.count).toBe(0);
});

test.each([false, true])('sustained pressure respects the physical floor (phone=%s)', phone => {
  const budget = motionBudget(phone);
  for (const cap of [1, 1.15, 1.25, 1.5, 2]) {
    for (let frame = 0; frame < 60; ++frame) {
      const ratio = budget(.09, 3840 * 2160, cap);
      expect(ratio).toBeGreaterThanOrEqual(Math.min(cap, 1.25));
      expect(ratio).toBeLessThanOrEqual(cap);
    }
  }
});

test('camera input cancels idle delivery until refinement ends, one task per frame', () => {
  const clock = frameClock();
  const queue = detailQueue(clock);
  const completed = [];
  queue.enqueue(() => completed.push(1));
  queue.motion(true);
  const cancel = queue.enqueue(() => completed.push(2));
  queue.enqueue(() => completed.push(3));
  clock.step(0);
  expect(completed).toEqual([]);
  queue.motion(false);
  clock.step(16);
  expect(completed).toEqual([1]);
  cancel();
  clock.step(32);
  expect(completed).toEqual([1, 3]);
  expect(clock.count).toBe(0);
});

test('a captured dial defers uploads across camera stops and resumes once on release', () => {
  const clock = frameClock();
  const queue = detailQueue(clock);
  const completed = [];
  queue.enqueue(() => completed.push('clock'));
  const release = queue.hold();
  queue.motion(true);
  queue.motion(false);
  queue.enqueue(() => completed.push('map'));
  clock.step(16);
  expect(clock.count).toBe(0);
  expect(completed).toEqual([]);
  release();
  release();
  expect(clock.count).toBe(1);
  clock.step(32);
  expect(completed).toEqual(['clock']);
  const cancel = queue.hold();
  queue.motion(true);
  cancel();
  expect(clock.count).toBe(0);
  queue.motion(false);
  clock.step(48);
  expect(completed).toEqual(['clock', 'map']);
});

test('focus, damping and wheel use elapsed time, independent of the animation delta clamp', () => {
  let now = 0;
  const input = gestureWindow(() => now);
  input.input('wheel', -1, true);
  expect(input.moving).toBe(true);
  now = 170;
  expect(input.moving).toBe(true);
  now = 190;
  expect(input.moving).toBe(false);
  input.input('office:motion', -1, true);
  expect(input.moving).toBe(true);
  for (let i = 0; i < 20; i++) {
    now += 100;
    input.advance(true);
    expect(input.moving).toBe(true);
  }
  now += 270;
  expect(input.busy).toBe(false);
  expect(input.moving).toBe(false);
});

test('a late fence confirms a held camera is still before restoring full detail', () => {
  let now = 0;
  const input = gestureWindow(() => now);
  input.input('pointerdown', 1, true);
  input.advance(false);
  now += 250;
  expect(input.movedWhileHeld).toBe(false);
  input.input('pointermove', 1, true);
  input.advance(true);
  now += 350;
  expect(input.moving).toBe(false);
  expect(input.movedWhileHeld).toBe(true);
  input.advance(false);
  expect(input.movedWhileHeld).toBe(false);
  input.advance(true);
  input.input('pointerup', 1, false);
  expect(input.movedWhileHeld).toBe(false);
});

test('release damping waits for the last scene pointer and clears on blur', () => {
  const input = gestureWindow(() => 0);
  input.input('pointerdown', 1, false);
  expect(input.held).toBe(false);
  input.input('pointerdown', 2, true);
  input.input('pointerdown', 3, true);
  input.input('pointerup', 2, false);
  expect(input.held).toBe(true);
  input.input('pointercancel', 3, false);
  expect(input.held).toBe(false);
  expect(input.moving).toBe(true);
  input.input('pointerdown', 4, true);
  input.input('blur', -1, false);
  expect(input.held).toBe(false);
});

test('resolution budget recovers after four fast windows without exceeding its cap', () => {
  const budget = motionBudget(false);
  const frame = delta => budget(delta, 815 * 440, 1.5);
  for (let i = 0; i < 12; i++) frame(.04);
  for (let i = 0; i < 47; i++) expect(frame(.016)).toBeLessThan(1.5);
  expect(frame(.016)).toBe(1.5);
});
