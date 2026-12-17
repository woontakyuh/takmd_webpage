import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileShaders, shadersPending } from './compileShaders';

function driver(run) {
  let next, now = 0, lost = false;
  const dataset = {};
  const globals = {
    document: { documentElement: { dataset } },
    window: { setTimeout(fn) { next = fn; return 1; }, clearTimeout() { next = undefined; } },
    performance: { now: () => now },
  };
  const saved = Object.getOwnPropertyDescriptors(globalThis);
  const scene = { userData: {} };
  const events = [];
  const gl = {
    compile() { events.push('submit'); },
    info: { programs: [{ isReady: () => false }] },
    getContext: () => ({ isContextLost: () => lost }),
  };
  try {
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true });
    run({
      gl, events, lose() { lost = true; },
      start: () => compileShaders(gl, scene, {}, () => events.push('draw'), error => events.push(error.message)),
      tick(ms = 30) { now += ms; const task = next; next = undefined; task?.(); },
      pending(expected) {
        assert.equal(shadersPending(scene), expected);
        assert.equal(dataset.officeCompiling, expected ? 'true' : undefined);
      },
    });
  } finally {
    for (const key of Object.keys(globals)) {
      if (saved[key]) Object.defineProperty(globalThis, key, saved[key]);
      else delete globalThis[key];
    }
  }
}

test('initial and replacement programs wait for every live variant before drawing', () => {
  driver(({ gl, events, pending, start, tick }) => {
    const cancelFirst = start();
    tick(61000);
    pending(true);
    assert.deepEqual(events, ['submit']);
    gl.info.programs = [{ isReady: () => true }];
    tick();
    pending(false);
    gl.info.programs.push({ isReady: () => false });
    start();
    cancelFirst();
    tick();
    pending(true);
    assert.deepEqual(events, ['submit', 'draw', 'submit']);
    gl.info.programs.pop(); // A disposed variant must not stall the rest.
    tick();
    pending(false);
    assert.deepEqual(events, ['submit', 'draw', 'submit', 'draw']);
  });
});

test('unmount and context loss cancel polling without drawing or leaving the watchdog paused', () => {
  driver(({ events, pending, start, tick, lose }) => {
    const cancel = start();
    cancel();
    tick();
    pending(false);
    start();
    lose();
    tick();
    pending(false);
    assert.deepEqual(events, ['submit', 'submit']);
  });
});

test('a stuck driver or submission error takes the scene failure path without a blocking draw', () => {
  driver(({ gl, events, pending, start, tick }) => {
    start();
    tick(120000);
    pending(false);
    gl.compile = () => { throw new Error('submission failed'); };
    start();
    pending(false);
    assert.deepEqual(events, ['submit', 'Office shader preparation timed out', 'submission failed']);
  });
});
