import { expect, test } from 'bun:test';
import { detectTier, selectTier, tierDensity, trackTier } from './renderTier';
import { demandFrames } from './frameCadence';

const desktop = { renderer: '', cores: 8, memory: 8, pixels: 1920 * 1080, touch: false };

test('GPU hints and device constraints set initial quality', () => {
  for (const renderer of ['Intel Graphics', 'UHD 630', 'Iris Xe', 'Microsoft Basic Render Driver', 'ANGLE SwiftShader', 'llvmpipe']) {
    expect(selectTier({ ...desktop, renderer })).toBe('low');
  }
  expect(selectTier({ ...desktop, memory: 4 })).toBe('low');
  expect(selectTier({ ...desktop, cores: 4 })).toBe('low');
  expect(selectTier({ ...desktop, touch: true })).toBe('mid');
  expect(selectTier({ ...desktop, pixels: 8e6 })).toBe('mid');
  expect(selectTier({ ...desktop, renderer: 'NVIDIA RTX 3080' })).toBe('high');
  expect(selectTier({ ...desktop, renderer: 'ANGLE Apple M2', pixels: 8e6 })).toBe('high');
});

test('forced quality bypasses WebGL probing', () => {
  const location = Object.getOwnPropertyDescriptor(globalThis, 'location');
  try {
    for (const tier of ['low', 'mid', 'high']) {
      Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '?tier=' + tier } });
      expect(detectTier()).toMatchObject({ tier, forced: true });
    }
  } finally {
    if (location) Object.defineProperty(globalThis, 'location', location);
    else delete globalThis.location;
  }
});

test('downgrades require two slow windows, promotion waits five fast windows', () => {
  const sample = trackTier('high');
  function run(n, ms, moving = true) {
    let tier;
    for (let i = 0; i < n; i++) tier = sample(ms, moving);
    return tier;
  }
  expect(run(50, 50, false)).toBe('high');
  expect(run(250, 100, false)).toBe('high');
  expect(run(25, 50)).toBe('mid');
  expect(run(25, 50)).toBe('mid');
  expect(run(25, 50)).toBe('low');
  expect(run(79 * 4, 16)).toBe('low');
  expect(run(79, 16)).toBe('mid');
});

test('DPR caps apply only to lower tiers and reduce further in motion', () => {
  expect(tierDensity('high', 8e6, 2, true)).toBe(2);
  expect(tierDensity('mid', 360000, 2, false)).toBe(1.15);
  expect(tierDensity('low', 360000, 2, false)).toBe(1);
  for (const tier of ['mid', 'low']) {
    expect(tierDensity(tier, 1280 * 720, 2, true)).toBeLessThan(tierDensity(tier, 1280 * 720, 2, false));
  }
});

test('measurement preserves slow frames while excluding wake from idle', () => {
  let tick;
  const frames = [];
  const loop = demandFrames((delta, ms) => frames.push([delta, ms]), {
    requestAnimationFrame(cb) { tick = cb; return 1; },
    cancelAnimationFrame() {},
  });
  loop.wake(.06);
  tick(10);
  tick(190);
  loop.wake();
  tick(20000);
  expect(frames).toEqual([[1 / 60, 0], [.05, 180], [1 / 60, 0]]);
});
