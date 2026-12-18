import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { motionDeskGeometry } from './MotionDesk';
import { MONITOR_ARM } from './MonitorArm';
import { MONITOR_SCREEN, monitorReadingPose } from './monitorReading';
import { M4_MAC_MINI } from './MacMini';
import { DESKER, advanceLift, createLift, deskTravel, toggleLift } from './motionDeskLayout';
import { HALO_DIAL, haloDialPosition } from './haloDialLayout';
import { deskPad, FAMILY_PHOTO, FOCUS, MOBILE_FOCUS, MONITOR, ROOM } from './config';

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

test('arm holds the upright screen clear of the desk and keeps the VESA faces flush', () => {
  const { tilt, mount, surface } = MONITOR_SCREEN;
  const center = mount[1] + surface[1]*Math.cos(tilt) - surface[2]*Math.sin(tilt);
  const half = MONITOR.screenHeight * Math.cos(tilt)/2;
  // 운탁씨 요청 “현재 방에 모니터는 더 높이고” supersedes the previous eye-level ceiling.
  assert.ok(center - half >= .15 && center - half <= .18);
  const upper = ROOM.desk.height + center + half;
  assert.ok(upper >= 1.26 && upper <= 1.29);
  assert.ok(upper + deskTravel >= 1.61 && upper + deskTravel <= 1.64);
  near(tilt, 0);
  near(ROOM.monitor.rotation, ROOM.desk.rotation);
  near(ROOM.monitor.rotation, ROOM.chair.rotation);
  near(ROOM.chair.position[2], -2.04);
  const display = new Vector3(...monitorReadingPose().target);
  const rear = ROOM.desk.position[2] - DESKER.centerZ + DESKER.depth / 2;
  const front = rear - DESKER.depth;
  const bottom = display.z + Math.sin(tilt) * MONITOR.screenHeight / 2;
  const bezel = ROOM.monitor.position[2] + Math.sin(tilt)*MONITOR.height/2 - Math.cos(tilt)*.0135;
  const closest = Math.min(bottom, bezel);
  assert.ok(rear - closest <= .12, 'front of the upright panel must stay within 12 cm of the rear edge');
  assert.ok(closest - front >= .55, 'leave at least 55 cm in front of the display');
  const housing = ROOM.monitor.position[2] + .0425*Math.cos(tilt) - .13*Math.sin(tilt);
  assert.ok(rear - housing >= 0 && rear - housing <= .05);
  // Use the fixed working eye, 22 cm forward of the chair axis, even if the desk moves.
  for (const [lift, height] of [[0, 1.20], [deskTravel, 1.58]]) {
    const eye = new Vector3(0, DESKER.floor + height, ROOM.chair.position[2] + .22);
    const distance = eye.distanceTo(display.clone().setY(display.y + lift));
    assert.ok(distance >= .70 && distance <= .80, 'eye-to-screen distance in metres: ' + distance);
  }
  const arm = MONITOR_ARM;
  near(arm.deskEdgeContact[0], arm.basePivot[0]);
  near(arm.deskEdgeContact[2], arm.basePivot[2]);
  near(rear - (ROOM.monitor.position[2] - arm.deskEdgeContact[2]), .011668);
  assert.ok(arm.elbowPivot[2] < arm.basePivot[2] && arm.elbowPivot[2] < arm.vesaPivot[2]);
  const plate = new Vector3(...MONITOR_ARM.vesaPlate).sub(new Vector3(...mount))
    .applyAxisAngle(new Vector3(1,0,0), -tilt);
  const hinge = new Vector3(...arm.vesaPivot).sub(new Vector3(...mount))
    .applyAxisAngle(new Vector3(1,0,0), -tilt);
  near(arm.elbowPivot[1], (arm.basePivot[1] + arm.vesaPivot[1]) / 2);
  near(hinge.y,0);
  near(hinge.z + .029, plate.z - .007 - .018);
  near(plate.y,0);
  near(plate.z + .007, -.0425);
  near(ROOM.monitor.position[1]+MONITOR_ARM.deskEdgeContact[1],DESKER.floor+ROOM.desk.height);
});

test('the Mac mini sits beside the rear clamp on axis and both project cameras approach at 44 degrees', () => {
  const [x,,z] = ROOM.macMini.position;
  near(x, 0);
  const gap = Math.abs(x - MONITOR_ARM.deskEdgeContact[0]) - M4_MAC_MINI.size[0] / 2 - .116 / 2;
  assert.ok(gap >= .02 && gap <= .04);
  const rear = DESKER.centerZ - DESKER.depth / 2;
  assert.ok(z - M4_MAC_MINI.front >= rear && z + M4_MAC_MINI.front <= rear + .17);
  for (const { projects: { position, target } } of [FOCUS, MOBILE_FOCUS]) {
    near(target[0], ROOM.desk.position[0] - x);
    near(target[2], ROOM.desk.position[2] - z);
    near(Math.atan2(position[1]-target[1], target[2]-position[2]) * 180 / Math.PI, 44);
  }
});

test('the Halo dial is to the right of the Mini and clear of the clamp and work area at both heights', () => {
  const [x, y, z] = haloDialPosition;
  const radius = HALO_DIAL.diameter / 2;
  const [mx, my, mz] = ROOM.macMini.position;
  near(x - radius - mx - M4_MAC_MINI.size[0] / 2, .025);
  near(z - mz, .058);
  assert.ok(MONITOR_ARM.deskEdgeContact[0] + .116 / 2 < mx - M4_MAC_MINI.size[0] / 2);
  assert.ok(z - radius > DESKER.centerZ - DESKER.depth / 2);
  assert.ok(DESKER.centerZ + DESKER.depth / 2 - z - radius >= .55);
  assert.ok(z + radius < deskPad.z - deskPad.depth / 2);
  for (const lift of [0, deskTravel]) {
    near(y + lift, DESKER.floor + ROOM.desk.height + lift);
    near(my + lift + M4_MAC_MINI.size[1] - (y + lift + HALO_DIAL.maxHeight), .0105);
  }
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
