import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { clampPose } from '../arrangement';
import { ROOM } from './config';
import { officeChairGeometry } from './OfficeChair';
import { ampPosition, guitarPosition, plan, tableCenter, speakerHalfSpan, sofaCenter, speakerZ } from './officePlan';
test('the swivel envelope clears the coffee table, sofa and wall', () => {
  const { main, guest } = plan;
  const [gx] = guest.center;
  const radius = .571;
  assert.equal(guest.yaw, -Math.PI / 2);
  assert.ok(gx - .63 > radius && gx - main.width / 2 > radius);
  assert.ok(2.76 - gx > radius);
  assert.ok(Math.abs(tableCenter - .45 - sofaCenter - main.depth / 2 - .425) < 1e-6);
  assert.ok(Math.abs(Math.hypot(speakerHalfSpan, speakerZ - sofaCenter) - 2 * speakerHalfSpan) < 1e-6);
});

test('rack prints and individual close-ups stay within their lazy transfer budgets', () => {
  const read = (name: string) => {
    const bytes = readFileSync(new URL('../../../../public/studio/lounge/'+name+'.webp', import.meta.url));
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    return bytes.length;
  };
  const sizes = ['spirits','wine'].map(read);
  assert.ok(sizes.every(n=>n<=200000) && sizes[0]+sizes[1]<=350000);
  for(let id=0;id<36;id++)assert.ok(read('labels/'+id)<=40000);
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
  assert.ok(guitarPosition[0] - .21 - (speakerHalfSpan + .220) >= .20);
  assert.ok(3.32 - (guitarPosition[2] + .19) >= .15);
  assert.ok(guitarPosition[2] - .19 - (ampPosition[2] + .311) >= .15);
  assert.ok(ampPosition[0] - .189 - (plan.guest.center[0] + .571) >= .15);
  assert.ok(-ROOM.architecture.leftX - ampPosition[0] - .121 >= .15);
});
