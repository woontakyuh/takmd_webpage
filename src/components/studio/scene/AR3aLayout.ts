import { speakerHalfSpan, speakerZ } from './officePlan';
import { ROOM } from './config';

export const AR3A = { width: .356, height: .635, depth: .292, stand: .245, tilt: 4 * Math.PI / 180 } as const;

// Retain the plan centre, so the inclined cabinet sits slightly forward at its base.
export const cabinetY = AR3A.stand + AR3A.height / (2 * Math.cos(AR3A.tilt));
export const supportY = (z: number) => AR3A.stand + z * Math.tan(AR3A.tilt);

// At 0.5 m behind the listener, the near cabinet edge still hides all
// but 1% of its side. Keep the equilateral triangle and open the pair
// just enough to show a 10–12% walnut return at the centre seat.
export const crossingBehind = 1.95;
export const toeIn = Math.atan2(speakerHalfSpan, speakerZ - ROOM.sofa.position[2] + crossingBehind);
export const AR3A_PAIR = ([-speakerHalfSpan, speakerHalfSpan] as const).map(x => ({
  channel: x < 0 ? 'left' : 'right',
  position: [x, .0185, speakerZ] as const,
  rotation: Math.sign(x) * (toeIn - Math.PI),
}));
