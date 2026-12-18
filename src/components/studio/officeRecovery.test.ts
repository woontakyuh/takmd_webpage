import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openingOffice, recoverOffice } from './officeRecovery';

const ready = recoverOffice(openingOffice, 0, 'drawn');
const lost = recoverOffice(ready, 0, 'lost');

test('context loss covers the room immediately and the restored canvas needs a new completed frame', () => {
  assert.equal(lost.phase, 'lost');
  assert.equal(recoverOffice(lost, 0, 'lost'), lost);
  assert.equal(recoverOffice(lost, 0, 'drawn'), lost);
  const rebuilding = recoverOffice(lost, 0, 'restored');
  assert.equal(rebuilding.phase, 'opening');
  assert.equal(rebuilding.canvas, ready.canvas);
  assert.equal(rebuilding.scene, 1);
  for (const event of ['timeout', 'lost', 'drawn', 'error', 'restored'] as const) {
    assert.equal(recoverOffice(rebuilding, 0, event), rebuilding);
  }
  const complete = recoverOffice(rebuilding, 1, 'drawn');
  assert.equal(complete.phase, 'ready');
  assert.equal(complete.attempts, 0);
  assert.equal(recoverOffice(complete, 1, 'timeout'), complete);
  assert.equal(recoverOffice(complete, 1, 'restored'), complete);
});

test('a missing restore replaces the canvas silently and ignores the old renderer', () => {
  const retry = recoverOffice(lost, 0, 'timeout');
  assert.equal(retry.canvas, 1);
  assert.equal(retry.phase, 'opening');
  assert.equal(recoverOffice(retry, 0, 'restored'), retry);
  assert.equal(recoverOffice(retry, 0, 'error'), retry);
  assert.equal(recoverOffice(retry, 1, 'drawn').phase, 'ready');
});

test('a loss while opening or rebuilding cannot create a retry loop', () => {
  let state = recoverOffice(openingOffice, 0, 'lost');
  state = recoverOffice(state, 0, 'restored');
  state = recoverOffice(state, 1, 'lost');
  state = recoverOffice(state, 1, 'timeout');
  assert.equal(state.attempts, 2);
  const failed = recoverOffice(state, 2, 'error');
  assert.equal(failed.phase, 'failed');
  for (const event of ['lost', 'timeout', 'restored', 'drawn'] as const) {
    assert.equal(recoverOffice(failed, 2, event), failed);
  }
});

test('a renderer error during loss retries immediately without waiting for an orphaned restore', () => {
  const replacement = recoverOffice(lost, 0, 'error');
  assert.equal(replacement.canvas, 1);
  assert.equal(replacement.phase, 'opening');
  assert.equal(recoverOffice(openingOffice, 0, 'error').phase, 'failed');
});
