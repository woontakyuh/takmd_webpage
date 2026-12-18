import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterOfficeFrame } from './firstOfficeFrame';

function render(...results) {
  const events = [];
  let tick = null;
  const frames = {
    requestAnimationFrame(fn) { tick = fn; return 1; },
    cancelAnimationFrame() { tick = null; },
  };
  const gpu = {
    TIMEOUT_EXPIRED: 1, WAIT_FAILED: 2, SYNC_GPU_COMMANDS_COMPLETE: 3,
    fenceSync: (condition, flags) => {
      assert.equal(condition, 3);
      assert.equal(flags, 0);
      return {};
    },
    flush() { events.push('flush'); },
    finish() { events.push('finish'); },
    isContextLost: () => false,
    clientWaitSync: (_sync, flags, timeout) => {
      assert.equal(flags, 0);
      assert.equal(timeout, 0);
      return results.shift();
    },
    deleteSync() { events.push('release'); },
  };
  const stop = afterOfficeFrame(gpu, () => events.push('ready'), frames);
  return { gpu, stop, events, step() { const fn = tick; tick = null; fn?.(); } };
}

test('a submitted frame stays covered until the GPU fence completes, even with no additional scene renders', () => {
  const frame = render(1, 1, 4);
  frame.step();
  frame.step();
  assert.deepEqual(frame.events, ['flush']);
  frame.step();
  frame.stop();
  assert.deepEqual(frame.events, ['flush', 'release', 'ready']);
});

test('a failed fence waits for the graphics queue synchronously before revealing', () => {
  const frame = render(2);
  frame.step();
  assert.deepEqual(frame.events, ['flush', 'release', 'finish', 'ready']);
});

test('unmount and context loss release pending fences without revealing', () => {
  const lost = render(4);
  lost.gpu.isContextLost = () => true;
  lost.step();
  assert.deepEqual(lost.events, ['flush', 'release']);
  const pending = render(1);
  pending.step();
  pending.stop();
  pending.step();
  assert.deepEqual(pending.events, ['flush', 'release']);
});
