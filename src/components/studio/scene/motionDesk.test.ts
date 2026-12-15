import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { motionDeskGeometry } from './MotionDesk';
import { DESKER } from './motionDeskLayout';
import { FAMILY_PHOTO, ROOM } from './config';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b);

test('the entire 28 mm top moves with two three-stage legs and remains level within the travel range', () => {
  for (const height of [.63, ROOM.desk.height, 1.28]) {
    const model = motionDeskGeometry(height);
    try {
      const bounds = (part: keyof typeof model) => {
        model[part].computeBoundingBox();
        const result = model[part].boundingBox;
        assert.ok(result);
        return result;
      };
      const top = bounds('top'), frame = bounds('frame');
      const size = top.getSize(new Vector3());
      near(size.x, 1.8);
      near(size.y, .028);
      near(size.z, .8);
      near(top.max.y, height);
      near(frame.max.y, top.min.y);
      near(bounds('trim').min.y, 0);
      near(top.min.z + DESKER.centerZ, -.45);
      const p = model.frame.attributes.position;
      for (const sign of [-1, 1]) {
        for (const width of [.078, .069, .060]) {
          let found = false;
          for (let i = 0; i < p.count; i++) {
            if (Math.abs(p.getX(i) - sign * (DESKER.legX + width / 2)) < 1e-6 &&
              Math.abs(p.getZ(i)) < .04 && p.getY(i) > .05 && p.getY(i) < height - .09) found = true;
          }
          assert.ok(found);
        }
      }
    } finally { Object.values(model).forEach(part => part.dispose()); }
  }
  near(ROOM.desk.height + DESKER.floor, ROOM.macMini.position[1]);
  near(ROOM.desk.height + DESKER.floor, FAMILY_PHOTO.position[1]);
  near(ROOM.monitor.position[0], ROOM.desk.position[0]);
  near(ROOM.monitor.position[0], ROOM.chair.position[0]);
  near(ROOM.monitor.position[0], ROOM.gallery.position[0]);
  assert.throws(() => motionDeskGeometry(.62), RangeError);
  assert.throws(() => motionDeskGeometry(1.29), RangeError);
});
