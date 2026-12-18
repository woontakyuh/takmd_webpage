import { MathUtils } from 'three';

// The pull is on the right when facing the cabinet. The hinge sits just
// ahead of the left upright so the glass clears all four shelf lips.
export const hinge = [-.183, 0, .200] as const;
export const doorAngle = -MathUtils.degToRad(102);
export const doorDuration = .55;
export function doorStep(progress: number, opening: boolean, dt: number, reducedMotion: boolean) {
  if (reducedMotion) return Number(opening);
  return MathUtils.clamp(progress + (opening ? dt : -dt) / doorDuration, 0, 1);
}
