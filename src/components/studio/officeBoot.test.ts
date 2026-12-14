import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claimOfficeRetry, clearOfficeRetry, officeGesture } from './officeBoot';

test('a repeated office failure stays manual until a complete frame resets the tab', () => {
  const data = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  };
  assert.equal(claimOfficeRetry({ sessionStorage }), true);
  assert.equal(claimOfficeRetry({ sessionStorage }), false);
  assert.equal(claimOfficeRetry({ sessionStorage }), false);
  clearOfficeRetry({ sessionStorage });
  assert.equal(claimOfficeRetry({ sessionStorage }), true);
});

test('blocked storage cannot start a reload loop or prevent a successful reveal', () => {
  const tab = {
    get sessionStorage(): Storage { throw new DOMException('Storage disabled', 'SecurityError'); },
  };
  assert.equal(claimOfficeRetry(tab), false);
  assert.doesNotThrow(() => clearOfficeRetry(tab));
});

test('a tap or small pointer jitter stays quiet while horizontal and diagonal drags signal intent', () => {
  const start = { clientX: 100, clientY: 200 };
  assert.equal(officeGesture(start, start), false);
  assert.equal(officeGesture(start, { clientX: 103, clientY: 196 }), false);
  assert.equal(officeGesture(start, { clientX: 94, clientY: 200 }), true);
  assert.equal(officeGesture(start, { clientX: 105, clientY: 205 }), true);
});
