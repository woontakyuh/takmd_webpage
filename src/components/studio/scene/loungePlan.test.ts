import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { clampPose } from '../arrangement';
import { ROOM } from './config';
import { officeChairGeometry } from './OfficeChair';
import { ampPosition, guitarPosition, plan, tableCenter, speakerHalfSpan, sofaCenter, speakerZ } from './officePlan';
import { WHISKY_BOTTLES } from './WhiskyBottleSpecs';
import bottles from './loungeBottles.json';

test('the swivel envelope clears the coffee table, sofa and drinks storage', () => {
  const { main, guest, size: [width, , depth], barCenter: [x, , z] } = plan;
  const [gx, , gz] = guest.center;
  const radius = .571;
  assert.equal(guest.yaw, -Math.PI / 2);
  assert.ok(Math.hypot(Math.max(0, Math.abs(gx-x)-width/2), Math.max(0, Math.abs(gz-z)-depth/2)) > radius);
  assert.ok(gx - .63 > radius && gx - main.width / 2 > radius);
  assert.ok(2.76 - gx > radius);
  assert.ok(Math.abs(tableCenter - .45 - sofaCenter - main.depth / 2 - .425) < 1e-6);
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

test('a pulled-out chair still leaves a 90 cm rear aisle at every turn', () => {
  const parts = Object.values(officeChairGeometry());
  for (let degrees = 0; degrees < 360; degrees += 5) {
    const angle = degrees * Math.PI / 180;
    const { z } = clampPose('chair', { angle, x: 0, z: -10 });
    const axis = ROOM.chair.position[2] + z;
    assert.ok(z < 0);
    let back = 0;
    for (const part of parts) {
      const p = part.attributes.position;
      for (let i = 0; i < p.count; i++) {
        back = Math.max(back, p.getZ(i) * Math.cos(angle) - p.getX(i) * Math.sin(angle));
      }
    }
    assert.ok(ROOM.architecture.farZ + axis - back >= .90);
  }
  for (const part of parts) part.dispose();
});

test('the music corner clears the right speaker, glazing and full swivel', () => {
  const [x, , z] = plan.barCenter;
  // Measured projections include the AR stand, vitrine feet, jack and handle.
  assert.ok(x - .202 - (speakerHalfSpan + .220) >= .20);
  assert.ok(z - .203 - (guitarPosition[2] + .19) >= .15);
  assert.ok(guitarPosition[2] - .19 - (ampPosition[2] + .311) >= .15);
  assert.ok(ampPosition[0] - .189 - (plan.guest.center[0] + .571) >= .15);
  assert.ok(-ROOM.architecture.leftX - ampPosition[0] - .121 >= .15);
});
