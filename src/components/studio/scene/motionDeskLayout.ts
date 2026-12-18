import { ROOM } from './config';

export const DESKER = {
  width: ROOM.desk.width, depth: ROOM.desk.depth, thickness: .028, floor: .0185,
  minHeight: .63, maxHeight: 1.28,
  centerZ: ROOM.desk.centerZ,
  legX: .785, footDepth: .706, footWidth: .078,
} as const;

export const STANDING_HEIGHT = 1.07;
export const deskTravel = STANDING_HEIGHT - ROOM.desk.height;
const key = 'office.desk.stand';
export function createLift(standing: boolean) {
  const initial = standing ? deskTravel : 0;
  return { offset: initial, from: initial, to: initial, start: 0, moving: false };
}

type Lift = ReturnType<typeof createLift>;
const lifts = new WeakMap<object,Lift>();
export function deskLift(scene: object) {
  let lift = lifts.get(scene);
  if (!lift) {
    let standing = false;
    try { standing = sessionStorage.getItem(key) === '1'; } catch { /* private storage */ }
    lifts.set(scene, lift = createLift(standing));
  }
  return lift;
}
export function toggleLift(lift: Lift, now: number) {
  lift.from = lift.offset;
  lift.to = lift.to ? 0 : deskTravel;
  lift.start = now;
  lift.moving = true;
  try { sessionStorage.setItem(key, lift.to ? '1' : '0'); } catch { /* keep the scene state */ }
}
export function advanceLift(lift: Lift, now: number) {
  const duration = Math.max(1,2800 * Math.abs(lift.to-lift.from)/deskTravel);
  const t = Math.min(1,Math.max(0,(now-lift.start)/duration));
  // A short motor ramp at each end and constant travel in between.
  const ramp = .09;
  const u = t < ramp ? t*t/(2*ramp) : t > 1-ramp ? 1-ramp-(1-t)**2/(2*ramp) : t-ramp/2;
  lift.moving = t < 1;
  lift.offset = lift.moving ? lift.from + (lift.to-lift.from)*u/(1-ramp) : lift.to;
}
