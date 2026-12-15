import { expect, test } from 'bun:test';
import { detectTier, selectTier, tierDensity, trackTier } from './renderTier';
import { demandFrames, gestureWindow } from './frameCadence';

const desktop = { renderer: '', cores: 8, memory: 8, pixels: 1920 * 1080, touch: false };

test.each([true, false])('renderer probe is cached without explicit context loss (offscreen=%s)', async offscreen => {
  const { detectTier } = await import('./renderTier.ts?probe=' + offscreen);
  const calls = [];
  const gl = {
    getExtension(name) { calls.push(name); return { UNMASKED_RENDERER_WEBGL: 1 }; },
    getParameter() { return 'Intel UHD'; },
  };
  const mocks = {
    location: { search: '' }, screen: { width: 800, height: 600 }, devicePixelRatio: 1,
    OffscreenCanvas: class { getContext() { calls.push('offscreen'); return offscreen ? gl : null; } },
    document: { createElement() { calls.push('html'); return { getContext: () => gl }; } },
  };
  const saved = Object.getOwnPropertyDescriptors(globalThis);
  try {
    for (const [key, value] of Object.entries(mocks)) Object.defineProperty(globalThis, key, { value, configurable: true });
    expect(detectTier().tier).toBe('low');
    expect(detectTier().tier).toBe('low');
    expect(calls).toEqual(['offscreen', ...offscreen ? [] : ['html'], 'WEBGL_debug_renderer_info']);
  } finally {
    for (const key of Object.keys(mocks)) {
      if (saved[key]) Object.defineProperty(globalThis, key, saved[key]);
      else delete globalThis[key];
    }
  }
});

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
  for (const pixels of [815 * 440, 1280 * 720, 8e6]) {
    expect(tierDensity('low', pixels, 1, true)).toBe(.75);
    expect(tierDensity('mid', pixels, 1, true)).toBeGreaterThanOrEqual(.75);
  }
  expect(tierDensity('high', 8e6, 2, true)).toBe(2);
  expect(tierDensity('mid', 360000, 2, false)).toBe(1.15);
  expect(tierDensity('low', 360000, 2, false)).toBe(1);
  for (const tier of ['mid', 'low']) {
    expect(tierDensity(tier, 1280 * 720, 2, true)).toBeLessThan(tierDensity(tier, 1280 * 720, 2, false));
  }
});

test('drag and pinch retain the same density until the final pointer settles', () => {
  const gesture = gestureWindow();
  gesture.input('pointerdown', 1, true);
  expect(gesture.lock(1.1)).toBe(1.1);
  gesture.input('pointerdown', 2, true);
  gesture.input('pointerup', 1, true);
  gesture.advance(2, false);
  expect(gesture.moving).toBe(true);
  expect(gesture.lock(.8)).toBe(1.1);
  gesture.input('pointercancel', 2, true);
  gesture.advance(.2, false);
  expect(gesture.busy).toBe(true);
  gesture.advance(.2, false);
  expect(gesture.busy).toBe(false);
  expect(gesture.lock(.3)).toBe(.75);
});

test('tier change waits through wheel, camera damping and open menu', () => {
  const sample = trackTier('high');
  const gesture = gestureWindow();
  for (let i = 0; i < 50; i++) {
    gesture.input('wheel', -1, true);
    gesture.advance(.05, false);
    expect(sample(60, true, gesture.busy)).toBe('high');
  }
  gesture.advance(.4, true);
  expect(sample(60, true, gesture.busy)).toBe('high');
  gesture.advance(.4, false);
  expect(gesture.busy).toBe(false);
  const menuOpen = true;
  expect(sample(60, false, gesture.busy || menuOpen)).toBe('high');
  expect(sample(0, false, false)).toBe('mid');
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
