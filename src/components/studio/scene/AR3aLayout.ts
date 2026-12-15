import { ROOM } from './config';

export const AR3A = { width: .356, height: .635, depth: .292, stand: .51 } as const;

const speakerZ = 3.04;
const toeIn = Math.atan2(1.035, speakerZ - ROOM.sofa.position[2]);
export const AR3A_PAIR = ([-1.035, 1.035] as const).map(x => ({
  channel: x < 0 ? 'left' : 'right',
  position: [x, .0185, speakerZ] as const,
  rotation: Math.sign(x) * (toeIn - Math.PI),
}));
