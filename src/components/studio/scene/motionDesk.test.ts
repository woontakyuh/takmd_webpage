import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { motionDeskGeometry } from './MotionDesk';
import { MONITOR_ARM } from './MonitorArm';
import { MONITOR_SCREEN, monitorReadingPose } from './monitorReading';
import { MONITOR } from './config';
import { DESKER, advanceLift, createLift, deskTravel, toggleLift } from './motionDeskLayout';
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
      near(bounds('base').min.y, 0);
      near(top.min.z + DESKER.centerZ, -.45);
      const p = [model.base,model.middle,model.frame].map(g=>g.attributes.position);
      for (const sign of [-1, 1]) {
        for (const width of [.078, .069, .060]) {
          let found = false;
          for (const pos of p) for (let i = 0; i < pos.count; i++) {
            if (Math.abs(pos.getX(i) - sign * (DESKER.legX + width / 2)) < 1e-6 &&
              Math.abs(pos.getZ(i)) < .04 && pos.getY(i) > .05 && pos.getY(i) < height - .09) found = true;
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

test('arm holds the tilted screen clear of the desk and keeps the VESA faces flush', () => {
  const { tilt, mount, surface } = MONITOR_SCREEN;
  const center = mount[1] + surface[1]*Math.cos(tilt) - surface[2]*Math.sin(tilt);
  const half = MONITOR.screenHeight * Math.cos(tilt)/2;
  assert.ok(center - half >= .10 && center-half <= .15);
  assert.ok(ROOM.desk.height+center+half <= 1.21);
  const eye = new Vector3(0, DESKER.floor + 1.20, ROOM.desk.position[2]-.59);
  const distance = eye.distanceTo(new Vector3(...monitorReadingPose().target));
  assert.ok(distance >= .60 && distance <= .75);
  const plate = new Vector3(...MONITOR_ARM.vesaPlate).sub(new Vector3(...mount))
    .applyAxisAngle(new Vector3(1,0,0), -tilt);
  near(plate.y,0);
  near(plate.z + .007, -.0425);
  near(ROOM.monitor.position[1]+MONITOR_ARM.deskEdgeContact[1],DESKER.floor+ROOM.desk.height);
});

test('height changes continuously, including reversal mid-travel', () => {
  const lift = createLift(false);
  toggleLift(lift,0);
  advanceLift(lift,1400);
  near(lift.offset,deskTravel/2);
  toggleLift(lift,1400);
  advanceLift(lift,1400);
  near(lift.offset,deskTravel/2);
  advanceLift(lift,2800);
  near(lift.offset,0);
  toggleLift(lift,2800);
  advanceLift(lift,5600);
  near(lift.offset+ROOM.desk.height,1.07);
  assert.ok(!lift.moving);
});
