export const AR3A = { width: .356, height: .635, depth: .292, stand: .23 } as const;

// Cross the listening axis just in front of the sofa and lounge chair.
const toeIn = 25 * Math.PI / 180;
export const AR3A_PAIR = ([-1.035, 1.035] as const).map(x => ({
  channel: x < 0 ? 'left' : 'right',
  position: [x, .0185, 3.04] as const,
  rotation: Math.sign(x) * (toeIn - Math.PI),
}));
