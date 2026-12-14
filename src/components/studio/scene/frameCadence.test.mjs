import { expect, test } from 'bun:test';
import { demandFrames, motionBudget } from './frameCadence';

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

test.each([false, true])('motion caps pixels and reduces density only for sustained slow frames (phone=%s)', phone => {
  const budget = motionBudget(phone);
  const sample = delta => budget(delta, 2_000_000, 2);
  const full = sample(.05);
  expect(full * full * 2_000_000).toBeLessThanOrEqual(phone ? 400_001 : 1_600_001);
  for (let i = 0; i < 11; i++) expect(sample(.016)).toBe(full);
  for (let i = 0; i < 12; i++) sample(.04);
  const reduced = sample(.016);
  expect(reduced).toBeLessThan(full);
  for (let i = 0; i < 24; i++) expect(sample(.016)).toBe(reduced);
});
