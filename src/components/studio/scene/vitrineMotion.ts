import { MathUtils } from 'three';
import { cellarWidth, clearWidth } from './cellarWidth';
import { onLibrary } from './officePlan';
import { cellarX } from './shelfLayout';

export const hingeX = clearWidth / 2 - 0.007;
export const leafWidth = hingeX - 0.002;
export const doorAngle = 1.86;
export const doorDuration = 0.55;
export function doorStep(progress: number, opening: boolean, dt: number, reducedMotion: boolean) {
  if (reducedMotion) return Number(opening);
  return MathUtils.clamp(progress + (opening ? dt : -dt) / doorDuration, 0, 1);
}

export function cellarPose(wine: boolean, aspect: number) {
  const distance = Math.max(
    1.02,
    (cellarWidth / 2 + 0.105) / (aspect * Math.tan(((aspect < 1 ? 30 : 21) * Math.PI) / 180)),
  );
  const spiritsDistance = Math.max(aspect < 1 ? 1.87 : 2.13, distance);
  return wine
    ? {
        position: onLibrary([cellarX, 0.967, 2.88 - distance]),
        target: onLibrary([cellarX, 0.522, 3.001]),
      }
    : {
        position: onLibrary([cellarX, 1.57, 2.94 - spiritsDistance]),
        target: onLibrary([cellarX, 1.462, 3.04]),
      };
}
