import { type Material, NoBlending, NormalBlending } from 'three';
import type { RenderTier } from './renderTier';

export function guitarDetailUrl(phone: boolean, tier: RenderTier) {
  return phone || tier === 'low'
    ? '/studio/lounge/stratocaster-detail-phone.glb'
    : '/studio/lounge/stratocaster-detail.glb';
}

export function guitarMix(previous: number, focused: boolean, reducedMotion: boolean, delta: number) {
  const step = reducedMotion ? 1 : Math.min(delta, .05) / .28;
  return focused ? Math.min(1, previous + step) : Math.max(0, previous - step);
}

export function setDetailOpacity(material: Material, mix: number) {
  const translucent = mix < 1;
  material.blending = translucent ? NormalBlending : NoBlending;
  if (material.transparent !== translucent) {
    material.transparent = translucent;
    material.depthWrite = !translucent;
    material.needsUpdate = true;
  }
  material.opacity = mix * mix * (3 - 2 * mix);
}
