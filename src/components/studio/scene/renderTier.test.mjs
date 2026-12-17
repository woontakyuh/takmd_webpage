import { expect, test } from 'bun:test';
import { bufferDensity, detectTier, selectTier, tierDensity, trackTier } from './renderTier';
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
    expect(detectTier().tier).toBe('mid');
    expect(detectTier().tier).toBe('mid');
    expect(calls).toEqual(['offscreen', ...offscreen ? [] : ['html'], 'WEBGL_debug_renderer_info']);
  } finally {
    for (const key of Object.keys(mocks)) {
      if (saved[key]) Object.defineProperty(globalThis, key, saved[key]);
      else delete globalThis[key];
    }
  }
});

test('GPU hints and device constraints set initial quality', () => {
  for (const renderer of ['Microsoft Basic Render Driver', 'ANGLE SwiftShader', 'llvmpipe', 'Mesa softpipe', 'Software Rasterizer']) {
    expect(selectTier({ ...desktop, renderer })).toBe('low');
  }
  for (const renderer of ['Intel Graphics', 'UHD 630', 'Iris Xe']) {
    expect(selectTier({ ...desktop, renderer })).toBe('mid');
  }
  expect(selectTier({ ...desktop, memory: 4 })).toBe('mid');
  expect(selectTier({ ...desktop, cores: 4 })).toBe('mid');
  expect(selectTier({ ...desktop, touch: true })).toBe('mid');
  expect(selectTier({ ...desktop, pixels: 8e6 })).toBe('mid');
  expect(selectTier({ ...desktop, renderer: 'NVIDIA RTX 3080' })).toBe('high');
  expect(selectTier({ ...desktop, renderer: 'ANGLE Apple M2', pixels: 8e6 })).toBe('high');
});

test('integrated graphics on Windows start in the low tier', () => {
  const d3d = name => 'ANGLE (' + name + ' Direct3D11 vs_5_0 ps_5_0, D3D11)';
  for (const name of ['Intel, Intel(R) UHD Graphics 620 (0x00005917)', 'Intel, Intel(R) HD Graphics 530 (0x0000191B)',
    'Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6)', 'AMD, AMD Radeon(TM) Graphics (0x00001638)', 'AMD, AMD Radeon(TM) Vega 8 Graphics (0x000015D8)',
    'AMD, AMD Radeon 780M Graphics', 'AMD, AMD Radeon(TM) 680M Graphics']) {
    expect(selectTier({ ...desktop, renderer: d3d(name) })).toBe('low');
  }
  expect(selectTier({ ...desktop, renderer: 'Intel UHD Graphics 620 OpenGL' })).toBe('mid');
  expect(selectTier({ ...desktop, renderer: d3d('AMD, AMD Radeon RX 6700 XT (0x000073DF)') })).toBe('high');
  expect(selectTier({ ...desktop, renderer: d3d('NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503)') })).toBe('high');
  expect(selectTier({ ...desktop, renderer: d3d('Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0)') })).toBe('mid');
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

test('masked iOS, iPad desktop mode and Apple Silicon start high even with little reported memory', () => {
  for (const hint of [
    { renderer: 'Apple GPU' }, { renderer: 'Apple A17 Pro' }, { renderer: 'ANGLE Metal Renderer: Apple M3 Max' },
    { renderer: 'WebKit WebGL', platform: 'iPhone' }, { userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_2 like Mac OS X)' },
    { platform: 'MacIntel' }, { platform: 'MacARM64', touch: false },
  ]) {
    expect(selectTier({ ...desktop, pixels: 12e6, memory: 2, cores: 4, touch: true, ...hint })).toBe('high');
  }
  expect(selectTier({ ...desktop, platform: 'iPhone', touch: true, renderer: 'SwiftShader' })).toBe('low');
});

test('sustained pressure never takes Apple GPUs below mid, including pending tier changes', () => {
  const sample = trackTier('high', 'mid');
  for (let i = 0; i < 48; ++i) expect(sample(80, true, true)).toBe('high');
  expect(sample(80, true, false)).toBe('mid');
  for (let i = 0; i < 256; ++i) expect(sample(120, true)).toBe('mid');
});

test.each(['low', 'mid', 'high'])('all canvas sizes respect CSS and Retina pixel floors on %s', tier => {
  for (const [width, height] of [[307, 800], [393, 852], [815, 440], [1280, 720], [3840, 2160]]) {
    for (const dpr of [.75, 1, 1.25, 1.5, 1.99, 2, 3]) {
      for (const moving of [false, true]) {
        const density = tierDensity(tier, width * height, dpr, moving);
        const ratio = bufferDensity(width, height, density);
        const floor = dpr < 2 ? 1 : moving ? 1.25 : 2;
        expect(ratio).toBeLessThanOrEqual(2);
        expect(Math.floor(width * ratio) / width).toBeGreaterThanOrEqual(floor);
        expect(Math.floor(height * ratio) / height).toBeGreaterThanOrEqual(floor);
      }
    }
  }
});

test('software rendering preserves 1x at 815×440 and smoothly approaches Retina', () => {
  for (const moving of [false, true]) {
    const sample = dpr => tierDensity('low', 815 * 440, dpr, moving);
    expect(sample(1.25)).toBe(1);
    expect(Math.abs(sample(1.99) - sample(2))).toBeLessThan(.02);
  }
});

test('pinch follows the moving finger and exits even without a final pointerup', () => {
  let now = 0;
  const gesture = gestureWindow(() => now);
  gesture.input('pointerdown', 1, true);
  gesture.input('pointerdown', 2, true);
  gesture.input('pointerup', 1, true);
  now = 150;
  gesture.input('pointermove', 2, true);
  now = 300;
  expect(gesture.moving).toBe(true);
  now = 400;
  expect(gesture.moving).toBe(false);
  expect(gesture.busy).toBe(false);
  gesture.input('pointermove', 2, true);
  expect(gesture.moving).toBe(true);
  gesture.input('pointercancel', 2, true);
  now = 640;
  gesture.input('pointermove', 2, true);
  expect(gesture.moving).toBe(false);
});

test('tier change waits through wheel, camera damping and open menu', () => {
  const sample = trackTier('high');
  let now = 0;
  const gesture = gestureWindow(() => now);
  for (let i = 0; i < 50; i++) {
    gesture.input('wheel', -1, true);
    now += 50;
    expect(sample(60, true, gesture.busy)).toBe('high');
  }
  gesture.advance(true);
  expect(sample(60, true, gesture.busy)).toBe('high');
  now += 400;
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
