import type { Matrix4, Vector2 } from 'three';

export const wooferY = -.13;

// The cloth also stretches tangentially. A normal-only displacement would
// disappear head-on. Work in CSS pixels so a Retina display gets the same
// response, and use the live projection to include FOV and view offsets.
export function grilleStroke(view: Matrix4, focalPixels: number, result: Vector2) {
  const e = view.elements;
  const depth = -(e[14] + e[6] * wooferY);
  if (depth <= 0 || focalPixels <= 0) return result.set(0, 0);
  const metre = depth / focalPixels;
  const y = (e[13] + e[5] * wooferY) / depth;
  const up = Math.max(.5, e[5] + y * e[6]);
  const outward = Math.min(.0018, metre * 1.1);
  // Within 1 m the vector length is at most hypot(1.8, 2.4) = 3 mm.
  // Farther away, ease toward 2.35 px, with a hard cloth-stretch limit.
  const t = Math.max(0, Math.min(1, (depth - 1) / 1.7));
  const limit = .0024 + .0176 * t * t * (3 - 2 * t);
  const lift = (2.35 * metre - (e[9] + y * e[10]) * outward) / up;
  return result.set(outward, Math.min(limit, Math.max(0, lift)));
}
