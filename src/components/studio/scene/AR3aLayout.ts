import { speakerHalfSpan, speakerZ } from './officePlan';
import { ROOM } from './config';

export const AR3A = { width: .356, height: .635, depth: .292, stand: .51 } as const;

const toeIn = Math.atan2(speakerHalfSpan, speakerZ - ROOM.sofa.position[2]);
export const AR3A_PAIR = ([-speakerHalfSpan, speakerHalfSpan] as const).map(x => ({
  channel: x < 0 ? 'left' : 'right',
  position: [x, .0185, speakerZ] as const,
  rotation: Math.sign(x) * (toeIn - Math.PI),
}));
