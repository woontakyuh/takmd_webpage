import { FURNITURE } from '../arrangement';

export const AR3A = { width: .356, height: .635, depth: .292, stand: .23 } as const;

// Mirror the cabinet centres about the TV, aiming each grille at the off-axis sofa.
const [seatX, , seatZ] = FURNITURE.sofa.center;
export const AR3A_PAIR = ([-2.28, 2.28] as const).map(x => ({
  channel: x < 0 ? 'left' : 'right',
  position: [x, .0185, 2.55] as const,
  rotation: Math.atan2(seatX - x, seatZ - 2.55),
}));
