import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { plan, tableCenter, speakerHalfSpan, sofaCenter, speakerZ } from './officePlan';
import { WHISKY_BOTTLES } from './WhiskyBottleSpecs';
import bottles from './loungeBottles.json';

test('the guest chair and side cabinet leave the listening triangle and window access clear', () => {
  const { main, guest, size: [width, height, depth], barCenter: [x, , z] } = plan;
  const [gx, , gz] = guest.center;
  assert.equal(guest.yaw, -Math.PI / 2);
  assert.ok(height <= .65 && x - width / 2 > main.width / 2);
  assert.ok(gz - guest.width / 2 - z - depth / 2 >= .099);
  assert.ok(gx - guest.depth / 2 > (gz + guest.width / 2 - sofaCenter) / Math.sqrt(3));
  assert.ok(2.76 - gx - guest.depth / 2 > .10);
  for (const gap of [gx - guest.depth / 2 - .63, tableCenter - .45 - sofaCenter - main.depth / 2]) {
    assert.ok(gap >= .40 && gap <= .45);
  }
  assert.ok(Math.abs(Math.hypot(speakerHalfSpan, speakerZ - sofaCenter) - 2 * speakerHalfSpan) < 1e-6);
});

test('every measured profile corresponds to a real slot with a small thumbnail and bounded detail', () => {
  assert.equal(bottles.length, WHISKY_BOTTLES.length);
  for (const [i, b] of bottles.entries()) {
    assert.equal(b.height, WHISKY_BOTTLES[i].height);
    assert.equal(b.radius, WHISKY_BOTTLES[i].radius);
    assert.equal(atob(b.profile).length, 41);
    for (const suffix of ['-small', '']) {
      const bytes = readFileSync(
        new URL('../../../../public/studio/lounge/bar/' + i + suffix + '.webp', import.meta.url),
      );
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
      assert.ok(bytes.length <= (suffix ? 6200 : 48000));
    }
  }
});
